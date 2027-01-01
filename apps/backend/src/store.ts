import { ProfileConsolidator } from './consolidation.ts';
import { CuriosityModeler, effectiveExploration } from './exploration.ts';
import { ActiveFocusAnalyzer, activeContext, inferenceFresh } from './temporal.ts';
import { KnowledgeEvaluator, knowledgeGaps, grade } from './knowledge.ts';
import { applyBehaviour, effectiveBehaviour } from './behaviour.ts';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { LearnerProfile, contractVersion, type Actor, type ContextBuilder, type Evidence, type EventResult, type IntelligenceEvent, type LearnerContext, type Topic, type AssessmentQuestion } from '@baymax/contracts';

export class DomainError extends Error { constructor(public status:number,message:string){super(message);} }
const now=()=>new Date().toISOString();
function canonical(value:unknown):string {
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  const object=value as Record<string,unknown>;
  return '{'+Object.keys(object).sort().map(k=>JSON.stringify(k)+':'+canonical(object[k])).join(',')+'}';
}
const norm=(s:string)=>s.normalize('NFKC').trim().toLocaleLowerCase('en-US').replace(/\s+/g,' ');
const parse=<T>(value:unknown):T=>JSON.parse(String(value)) as T;
const migration=`CREATE TABLE IF NOT EXISTS profile_versions (
  user_id TEXT NOT NULL, version INTEGER NOT NULL, snapshot TEXT NOT NULL, event_id TEXT,
  PRIMARY KEY(user_id,version)
);
CREATE TABLE IF NOT EXISTS topics(id TEXT PRIMARY KEY, definition TEXT NOT NULL, parent_id TEXT REFERENCES topics(id));
CREATE TABLE IF NOT EXISTS topic_names(name TEXT PRIMARY KEY, topic_id TEXT NOT NULL REFERENCES topics(id));
CREATE TABLE IF NOT EXISTS evidence(
  user_id TEXT NOT NULL,id TEXT NOT NULL,actor TEXT NOT NULL,fingerprint TEXT NOT NULL,event TEXT NOT NULL,
  recorded_at TEXT NOT NULL,outcome TEXT NOT NULL,profile_version INTEGER NOT NULL,
  PRIMARY KEY(user_id,id), FOREIGN KEY(user_id,profile_version) REFERENCES profile_versions(user_id,version)
);
CREATE INDEX IF NOT EXISTS evidence_user_recorded ON evidence(user_id,recorded_at,id);
CREATE TABLE IF NOT EXISTS assessment_questions(user_id TEXT NOT NULL,id TEXT NOT NULL,definition TEXT NOT NULL,PRIMARY KEY(user_id,id));`;

export class IntelligenceStore implements ContextBuilder {
  private db:DatabaseSync;
  constructor(path:string){
    if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});
    this.db=new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
    this.db.exec(migration);
  }
  close(){this.db.close();}
  private transaction<T>(fn:()=>T):T {
    this.db.exec('BEGIN IMMEDIATE');
    try {const result=fn();this.db.exec('COMMIT');return result;}
    catch(error){this.db.exec('ROLLBACK');throw error;}
  }
  private saveSnapshot(userId:string,profile:LearnerProfile,event:IntelligenceEvent){
    const fresh=(ids:string[])=>ids.includes(event.id)||inferenceFresh(ids.flatMap(id=>{const e=this.findEvidence(userId,id);return e?[e.recordedAt]:[];}),profile.updatedAt);
    profile.explorationCandidates=new CuriosityModeler().discover(profile,this.topics(),profile.updatedAt,fresh);
    this.db.prepare('INSERT INTO profile_versions(user_id,version,snapshot,event_id) VALUES(?,?,?,?)').run(userId,profile.version,JSON.stringify(profile),event.id);
  }
  private ensureUser(userId:string) {
    const initial:LearnerProfile={userId,version:0,updatedAt:now(),preferences:[],goals:[],sourcePreferences:[],contentPreferences:{},knowledge:[],behaviour:[],behaviourCorrections:[],context:[],exploration:[],explorationLinks:[],explorationBudget:{percent:10,editionSize:10,evidenceIds:[]},explorationCandidates:[]};
    this.db.prepare('INSERT OR IGNORE INTO profile_versions(user_id,version,snapshot) VALUES(?,?,?)').run(userId,0,JSON.stringify(initial));
  }
  profile(userId:string,version?:number):LearnerProfile {
    this.ensureUser(userId);
    const row=version===undefined?this.db.prepare('SELECT snapshot FROM profile_versions WHERE user_id=? ORDER BY version DESC LIMIT 1').get(userId):this.db.prepare('SELECT snapshot FROM profile_versions WHERE user_id=? AND version=?').get(userId,version);
    if(!row)throw new DomainError(404,'Profile version not found');
    return LearnerProfile.parse(parse(row.snapshot));
  }
  versions(userId:string){
    this.ensureUser(userId);
    return this.db.prepare('SELECT version,event_id AS eventId FROM profile_versions WHERE user_id=? ORDER BY version DESC').all(userId);
  }
  topics():Topic[]{return this.db.prepare('SELECT definition FROM topics ORDER BY id').all().map(r=>parse<Topic>(r.definition));}
  resolve(name:string):Topic|undefined {
    const row=this.db.prepare('SELECT definition FROM topics JOIN topic_names ON topics.id=topic_names.topic_id WHERE name=?').get(norm(name));
    return row?parse<Topic>(row.definition):undefined;
  }
  addTopic(topic:Topic):Topic {
    return this.transaction(()=>this.insertTopic(topic));
  }
  private insertTopic(topic:Topic):Topic {
      const existing=this.db.prepare('SELECT definition FROM topics WHERE id=?').get(topic.id);
      if(existing){
        if(canonical(parse(existing.definition))===canonical(topic))return topic;
        throw new DomainError(409,'Canonical topic ID already exists');
      }
      if(topic.parentId&&!this.db.prepare('SELECT id FROM topics WHERE id=?').get(topic.parentId))throw new DomainError(400,'Unknown parent topic');
      const names=[...new Set([topic.id,topic.label,...topic.aliases].map(norm))];
      for(const name of names)if(this.db.prepare('SELECT topic_id FROM topic_names WHERE name=?').get(name))throw new DomainError(409,'Topic name or alias already exists');
      this.db.prepare('INSERT INTO topics(id,definition,parent_id) VALUES(?,?,?)').run(topic.id,JSON.stringify(topic),topic.parentId??null);
      for(const name of names)this.db.prepare('INSERT INTO topic_names(name,topic_id) VALUES(?,?)').run(name,topic.id);
      return topic;
  }
  private reviewTopic(name:string,create:boolean):Topic {
    const existing=this.resolve(name);if(existing)return existing;
    if(!create)throw new DomainError(404,'Unknown topic: '+name);
    const slug=norm(name).normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80).replace(/-$/,'');
    const id=(slug||'topic')+'-'+createHash('sha256').update(norm(name)).digest('hex').slice(0,10);
    return this.insertTopic({id,kind:'topic',label:name,aliases:[]});
  }
  private applyReview(profile:LearnerProfile,event:Extract<IntelligenceEvent,{type:'preferences.reviewed'}>){
    if(profile.version!==event.expectedVersion)throw new DomainError(409,'Profile changed. Review against the latest version before saving.');
    const provenance={evidenceIds:[event.id],updatedAt:now()};
    for(const c of event.changes){
      if(c.kind==='interest'||c.kind==='interest-status'){
        const topic=this.reviewTopic(c.topic,c.kind==='interest');
        const existing=profile.preferences.find(p=>p.topicId===topic.id);
        if(c.kind==='interest-status'){
          if(!existing)throw new DomainError(404,'No interest exists for '+topic.label);
          profile.preferences=profile.preferences.filter(p=>p.topicId!==topic.id);
          profile.preferences.push({...existing,origin:'explicit',confidence:1,status:c.status,...provenance});
          // Paused/removed interests must not stay active through their linked goals.
          if(c.status!=='active')profile.goals=profile.goals.map(g=>g.topicId===topic.id?{...g,status:c.status,...provenance}:g);
        }else{
          profile.preferences=profile.preferences.filter(p=>p.topicId!==topic.id);
          profile.preferences.push({topicId:topic.id,value:c.value,origin:'explicit',confidence:1,status:'active',priority:c.priority,mode:c.mode,...provenance});
        }
      }else if(c.kind==='goal'){
        const topic=this.reviewTopic(c.topic,c.status==='active');
        profile.goals=profile.goals.filter(g=>g.topicId!==topic.id||g.mode!==c.mode);
        profile.goals.push({topicId:topic.id,mode:c.mode,objective:c.objective,status:c.status,...provenance});
      }else if(c.kind==='source'){
        profile.sourcePreferences=profile.sourcePreferences.filter(p=>p.sourceKind!==c.sourceKind||norm(p.source)!==norm(c.source));
        profile.sourcePreferences.push({source:c.source,sourceKind:c.sourceKind,value:c.value,...provenance});
      }else if(c.kind==='depth')profile.contentPreferences.depth={value:c.value,...provenance};
      else if(c.kind==='formats')profile.contentPreferences.formats={value:[...new Set(c.value)],...provenance};
      else if(c.kind==='styles')profile.contentPreferences.styles={value:[...new Set(c.value)],...provenance};
    }
    profile.preferences.sort((a,b)=>a.topicId.localeCompare(b.topicId));
    return profile;
  }
  addQuestion(userId:string,question:AssessmentQuestion){
    return this.transaction(()=>{
      const topic=this.resolve(question.conceptId);
      if(topic?.id!==question.conceptId||topic.kind!=='concept')throw new DomainError(400,'Assessments require a canonical concept');
      const existing=this.db.prepare('SELECT definition FROM assessment_questions WHERE user_id=? AND id=?').get(userId,question.id);
      if(existing){if(canonical(parse(existing.definition))===canonical(question))return question;throw new DomainError(409,'Question ID already exists');}
      this.db.prepare('INSERT INTO assessment_questions(user_id,id,definition) VALUES(?,?,?)').run(userId,question.id,JSON.stringify(question));
      return question;
    });
  }
  question(userId:string,id:string):AssessmentQuestion{
    const row=this.db.prepare('SELECT definition FROM assessment_questions WHERE user_id=? AND id=?').get(userId,id);
    if(!row)throw new DomainError(404,'Assessment question not found');
    return parse<AssessmentQuestion>(row.definition);
  }
  questions(userId:string){
    return this.db.prepare('SELECT definition FROM assessment_questions WHERE user_id=? ORDER BY id').all(userId).map(r=>{const {id,conceptId,prompt,options}=parse<AssessmentQuestion>(r.definition);return {id,conceptId,prompt,options};});
  }
  assessmentFeedback(userId:string,questionId:string,choiceIndex:number){
    const question=this.question(userId,questionId);
    if(choiceIndex>=question.options.length)throw new DomainError(400,'Invalid answer option');
    return grade(question,choiceIndex);
  }
  evidence(userId:string,limit=100):Evidence[]{
    return this.db.prepare('SELECT * FROM evidence WHERE user_id=? ORDER BY recorded_at DESC,rowid DESC LIMIT ?').all(userId,limit).map(r=>this.mapEvidence(r));
  }
  private mapEvidence(r:Record<string,unknown>):Evidence {
    return {id:String(r.id),userId:String(r.user_id),actor:r.actor as Actor,event:parse<IntelligenceEvent>(r.event),recordedAt:String(r.recorded_at),outcome:r.outcome as EventResult['outcome'],profileVersion:Number(r.profile_version)};
  }
  findEvidence(userId:string,id:string):Evidence|undefined{
    const row=this.db.prepare('SELECT * FROM evidence WHERE user_id=? AND id=?').get(userId,id);
    return row?this.mapEvidence(row):undefined;
  }
  record(userId:string,actor:Actor,event:IntelligenceEvent):EventResult {
    // Policy is enforced here as well as at the transport boundary.
    if((event.type==='preference.inferred')!==(actor==='agent')||(actor==='system'&&event.type!=='profile.consolidate')||(event.type==='profile.consolidate'&&((actor==='system')!==(event.mode==='scheduled'))))throw new DomainError(403,'Actor cannot submit this event type');
    const fingerprint=createHash('sha256').update(canonical({actor,event})).digest('hex');
    return this.transaction(()=>{
      const existing=this.db.prepare('SELECT fingerprint,outcome,profile_version FROM evidence WHERE user_id=? AND id=?').get(userId,event.id);
      if(existing){
        if(existing.fingerprint!==fingerprint)throw new DomainError(409,'Event ID already used with different content');
        return {eventId:event.id,outcome:existing.outcome as EventResult['outcome'],profileVersion:Number(existing.profile_version),duplicate:true};
      }
      if('topicId' in event&&!this.db.prepare('SELECT id FROM topics WHERE id=?').get(event.topicId))throw new DomainError(400,'Unknown canonical topic');
      const profile=this.profile(userId);
      let outcome:EventResult['outcome']='recorded';
      let nextVersion=profile.version;
      if(event.type==='preference.inferred'){
        const items=event.evidenceIds.map(id=>this.findEvidence(userId,id));
        if(items.some(e=>!e||!('topicId' in e.event)||e.event.topicId!==event.topicId||!['reading.recorded','feedback.recorded','assessment.recorded'].includes(e.event.type)))throw new DomainError(400,'Inferred preference requires existing same-topic interaction evidence');
      }
      if(event.type==='preference.declared'||event.type==='preference.inferred'){
        const existingPreference=profile.preferences.find(p=>p.topicId===event.topicId);
        if(event.type==='preference.inferred'&&(existingPreference?.origin==='explicit'||profile.behaviourCorrections.some(c=>c.dimension==='topic'&&c.key===event.topicId&&c.ignored)||event.value==='excluded'))outcome='protected';
        else {
          const declared=event.type==='preference.declared';
          profile.preferences=profile.preferences.filter(p=>p.topicId!==event.topicId);
          profile.preferences.push({topicId:event.topicId,value:event.value,origin:declared?'explicit':'inferred',confidence:declared?1:event.confidence,evidenceIds:declared?[event.id]:[event.id,...new Set(event.evidenceIds)],updatedAt:now(),status:'active',priority:existingPreference?.priority??'normal',mode:existingPreference?.mode??'learn',method:declared?undefined:'agent'});
          profile.preferences.sort((a,b)=>a.topicId.localeCompare(b.topicId));
          nextVersion=profile.version+1;
          profile.version=nextVersion;profile.updatedAt=now();
          this.saveSnapshot(userId,profile,event);
          outcome='applied';
        }
      }
      if(event.type==='preferences.reviewed'){
        this.applyReview(profile,event);
        nextVersion=profile.version+1;profile.version=nextVersion;profile.updatedAt=now();
        this.saveSnapshot(userId,profile,event);
        outcome='applied';
      }
      if(event.type==='context.set'||event.type==='context.cleared'){
        if(event.type==='context.set'){
          const setting=event.setting;
          if(setting.kind==='focus'&&!setting.topicId)throw new DomainError(400,'Focus requires a canonical topic');
          if(setting.topicId&&!this.db.prepare('SELECT id FROM topics WHERE id=?').get(setting.topicId))throw new DomainError(400,'Unknown context topic');
          if(setting.key.startsWith('auto-'))throw new DomainError(400,'Reserved context key');
          if(setting.kind!=='session'&&(setting.budgetMinutes!==undefined||setting.depthOverride!==undefined))throw new DomainError(400,'Budget/depth override requires session context');
          const {ttlMinutes,...fields}=setting;const at=now();
          profile.context=profile.context.filter(c=>c.key!==setting.key);
          profile.context.push({...fields,origin:'explicit',status:'active',updatedAt:at,expiresAt:new Date(Date.parse(at)+ttlMinutes*60000).toISOString(),evidenceIds:[event.id]});
        }else{
          const existing=profile.context.find(c=>c.key===event.key);if(!existing)throw new DomainError(404,'Context entry not found');
          profile.context=profile.context.filter(c=>c.key!==event.key);profile.context.push({...existing,status:'cleared',updatedAt:now(),evidenceIds:[...existing.evidenceIds,event.id]});
        }
        nextVersion=profile.version+1;profile.version=nextVersion;profile.updatedAt=now();
        this.saveSnapshot(userId,profile,event);outcome='applied';
      }
      if(event.type==='interaction.observed'||event.type==='behaviour.corrected'){
        if(event.type==='behaviour.corrected'){
          if(!profile.behaviour.some(s=>s.dimension===event.dimension&&s.key===event.key))throw new DomainError(404,'Behaviour signal not found');
          profile.behaviourCorrections=profile.behaviourCorrections.filter(c=>c.dimension!==event.dimension||c.key!==event.key);
          profile.behaviourCorrections.push({dimension:event.dimension,key:event.key,ignored:event.ignored,evidenceIds:[event.id],updatedAt:now()});
          if(event.ignored&&event.dimension==='topic')profile.preferences=profile.preferences.filter(p=>p.topicId!==event.key||p.origin==='explicit');
        }
        const interactions=this.db.prepare("SELECT event FROM evidence WHERE user_id=? AND json_extract(event,'$.type')='interaction.observed' AND recorded_at>=? ORDER BY rowid").all(userId,new Date(Date.now()-30*86400000).toISOString()).map(r=>parse<Extract<IntelligenceEvent,{type:'interaction.observed'}>>(r.event));
        if(event.type==='interaction.observed')interactions.push(event);
        applyBehaviour(profile,interactions,now());
        if(event.type==='interaction.observed'){
          const observations=this.db.prepare("SELECT event,recorded_at FROM evidence WHERE user_id=? AND json_extract(event,'$.type')='interaction.observed' ORDER BY rowid").all(userId).map(r=>({event:parse<Extract<IntelligenceEvent,{type:'interaction.observed'}>>(r.event),recordedAt:String(r.recorded_at)}));
          observations.push({event,recordedAt:now()});new ActiveFocusAnalyzer().analyze(profile,observations,now());
        }
        nextVersion=profile.version+1;profile.version=nextVersion;profile.updatedAt=now();
        this.saveSnapshot(userId,profile,event);
        outcome='applied';
      }
      if(event.type==='assessment.answered'){
        this.assessmentFeedback(userId,event.questionId,event.choiceIndex);
        const records=this.db.prepare("SELECT event,recorded_at FROM evidence WHERE user_id=? AND json_extract(event,'$.type')='assessment.answered' ORDER BY rowid").all(userId).map(r=>{const answer=parse<Extract<IntelligenceEvent,{type:'assessment.answered'}>>(r.event);return {event:answer,question:this.question(userId,answer.questionId),recordedAt:String(r.recorded_at)};});
        records.push({event,question:this.question(userId,event.questionId),recordedAt:now()});
        profile.knowledge=new KnowledgeEvaluator().evaluate(records);
        nextVersion=profile.version+1;profile.version=nextVersion;profile.updatedAt=now();
        this.saveSnapshot(userId,profile,event);outcome='applied';
      }
      if(event.type==='exploration.budget'||event.type==='exploration.linked'||event.type==='exploration.feedback'||event.type==='exploration.refresh'){
        if(event.type==='exploration.budget')profile.explorationBudget={percent:event.percent,editionSize:event.editionSize,evidenceIds:[event.id]};
        else if(event.type==='exploration.linked'){
          if(event.fromTopicId===event.toTopicId||![event.fromTopicId,event.toTopicId].every(id=>this.db.prepare('SELECT id FROM topics WHERE id=?').get(id)))throw new DomainError(400,'Link must connect two distinct existing canonical topics');
          profile.explorationLinks=profile.explorationLinks.filter(l=>!((l.fromTopicId===event.fromTopicId&&l.toTopicId===event.toTopicId)||(l.toTopicId===event.fromTopicId&&l.fromTopicId===event.toTopicId)));
          profile.explorationLinks.push({fromTopicId:event.fromTopicId,toTopicId:event.toTopicId,reason:event.reason,evidenceIds:[event.id]});
        }else if(event.type==='exploration.feedback'){
          const previous=profile.exploration.find(e=>e.topicId===event.topicId);
          if(!previous&&!profile.explorationCandidates.some(c=>c.topicId===event.topicId))throw new DomainError(400,'Feedback requires a discovered topic');
          profile.exploration=profile.exploration.filter(e=>e.topicId!==event.topicId);profile.exploration.push({topicId:event.topicId,rating:event.rating,feedbackCount:(previous?.feedbackCount??0)+1,evidenceIds:[...(previous?.evidenceIds??[]),event.id],updatedAt:now()});
        }
        nextVersion=profile.version+1;profile.version=nextVersion;profile.updatedAt=now();this.saveSnapshot(userId,profile,event);outcome='applied';
      }
      if(event.type==='profile.consolidate'){
        const at=now();
        const previous=profile.consolidation?this.profile(userId,profile.consolidation.basedOnVersion+1):undefined;
        const recent=this.db.prepare("SELECT event FROM evidence WHERE user_id=? AND json_extract(event,'$.type')='interaction.observed' AND recorded_at>=? ORDER BY rowid").all(userId,new Date(Date.parse(at)-30*86400000).toISOString()).map(r=>parse<Extract<IntelligenceEvent,{type:'interaction.observed'}>>(r.event));
        profile.consolidation=new ProfileConsolidator().consolidate(profile,previous,this.topics(),recent,ids=>ids.flatMap(id=>{const e=this.findEvidence(userId,id);return e?[e.recordedAt]:[];}),at,event.id);
        nextVersion=profile.version+1;profile.version=nextVersion;profile.updatedAt=at;this.saveSnapshot(userId,profile,event);outcome='applied';
      }
      this.db.prepare('INSERT INTO evidence(user_id,id,actor,fingerprint,event,recorded_at,outcome,profile_version) VALUES(?,?,?,?,?,?,?,?)').run(userId,event.id,actor,fingerprint,JSON.stringify(event),now(),outcome,nextVersion);
      return {eventId:event.id,outcome,profileVersion:nextVersion,duplicate:false};
    });
  }
  build(userId:string,version?:number):LearnerContext {
    const profile=this.profile(userId,version);
    // Registry is append-only. Include only referenced topics and their immutable ancestors.
    const registry=new Map(this.topics().map(t=>[t.id,t]));
    const selected=new Map<string,Topic>();
    for(const id of [...profile.preferences.map(p=>p.topicId),...profile.goals.map(g=>g.topicId),...profile.knowledge.map(k=>k.conceptId),...profile.context.flatMap(c=>c.topicId?[c.topicId]:[]),...profile.explorationCandidates.flatMap(c=>[c.topicId,c.anchorTopicId]),...profile.explorationLinks.flatMap(l=>[l.fromTopicId,l.toTopicId]),...profile.exploration.map(e=>e.topicId),...profile.behaviour.filter(s=>s.dimension==='topic'||s.dimension==='depth').map(s=>s.key)]){
      let topic=registry.get(id);
      while(topic&&!selected.has(topic.id)){selected.set(topic.id,topic);topic=topic.parentId?registry.get(topic.parentId):undefined;}
    }
    const asOf=version===undefined?now():profile.updatedAt;
    const fresh=(ids:string[])=>inferenceFresh(ids.flatMap(id=>{const e=this.findEvidence(userId,id);return e&&e.profileVersion<=profile.version?[Date.parse(e.recordedAt)>Date.parse(asOf)?asOf:e.recordedAt]:[];}),asOf);
    const active=profile.preferences.filter(p=>p.status==='active'&&(p.origin==='explicit'||fresh(p.evidenceIds)));
    const exclusions=active.filter(p=>p.value==='excluded').map(p=>p.topicId);
    // Explicit exclusions also suppress goals within descendant topics.
    const blocked=(id:string)=>{let t=registry.get(id);while(t){if(exclusions.includes(t.id))return true;t=t.parentId?registry.get(t.parentId):undefined;}return false;};
    const temporal=activeContext(profile,asOf,blocked);
    const activeConcepts=[...active.filter(p=>p.value==='interested').map(p=>p.topicId),...profile.goals.filter(g=>g.status==='active').map(g=>g.topicId)].filter(id=>registry.get(id)?.kind==='concept'&&!blocked(id));
    const anchorIds=new Set([...active.filter(p=>p.value==='interested'&&!blocked(p.topicId)).map(p=>p.topicId),...temporal.focusPriorities]);
    const effective={exploration:effectiveExploration(profile,anchorIds,blocked),explorationBudget:profile.explorationBudget,knowledge:profile.knowledge.filter(k=>!blocked(k.conceptId)),knowledgeGaps:knowledgeGaps(profile,activeConcepts,version===undefined?now():profile.updatedAt).filter(g=>!blocked(g.conceptId)),interests:active.filter(p=>p.value==='interested'&&!blocked(p.topicId)),exclusions,goals:profile.goals.filter(g=>g.status==='active'&&!blocked(g.topicId)),sources:profile.sourcePreferences.filter(p=>p.value!=='neutral'),content:{...profile.contentPreferences,...(temporal.depthOverride?{depth:temporal.depthOverride}:{})},behaviour:effectiveBehaviour(profile,blocked).filter(s=>fresh(s.evidenceIds)),context:temporal.context,focusPriorities:temporal.focusPriorities,learningBudgetMinutes:temporal.learningBudgetMinutes};
    const evidenceIds=[...new Set([...profile.preferences,...profile.goals,...profile.sourcePreferences,...Object.values(profile.contentPreferences),...profile.behaviour,...profile.behaviourCorrections,...profile.knowledge,...profile.context,...profile.exploration,...profile.explorationLinks,...profile.explorationCandidates,profile.explorationBudget,...(profile.consolidation?[profile.consolidation]:[])].flatMap(p=>p.evidenceIds))];
    return {contractVersion,profile,topics:[...selected.values()].sort((a,b)=>a.id.localeCompare(b.id)),evidenceIds,effective};
  }
}
