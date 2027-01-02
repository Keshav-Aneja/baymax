import LearningSessionView from "../learning-sessions/LearningSessionView";
import ResearchRankingPanel from "../research-curation/ResearchRankingPanel";
import OrchestrationPanel from "../knowledge-opportunities/OrchestrationPanel";
import OpportunityBankPanel from "../knowledge-opportunities/OpportunityBankPanel";
import ExplorationPanel from "../knowledge-opportunities/ExplorationPanel";
import LearningPlannerPanel from "../knowledge-opportunities/LearningPlannerPanel";
import SourceIntelligencePanel from "../knowledge-opportunities/SourceIntelligencePanel";
import DiscoveryPanel from "../knowledge-opportunities/DiscoveryPanel";
import SourceFoundation from "../knowledge-opportunities/SourceFoundation";
import {request} from "../../services/api.service";
import {validateContext,validateTopics,validateEvidence,validateEventResult,validateVersions} from "./services/api.validators";
import { lazy, Suspense, useState, type FormEvent } from 'react';
import { type LearnerContext, type Evidence, type Topic, type ProfileVersion } from '@baymax/contracts/user-preference-engine';
import './styles.css';
import ConsolidationLab from './components/ConsolidationLab';
import ExplorationLab from './components/ExplorationLab';
import TemporalLab from './components/TemporalLab';
import KnowledgeLab from './components/KnowledgeLab';
import IntelligenceLab from './components/IntelligenceLab';
import PreferenceStudio from './components/PreferenceStudio';

const CurriculumWorkbench = lazy(() => import("../curriculum/CurriculumWorkbench"));

type Context=LearnerContext;
type EvidenceRecord=Evidence;
type Version=ProfileVersion;
export default function PreferenceEnginePage(){
 const [key,setKey]=useState(''),[token,setToken]=useState(''),[ctx,setCtx]=useState<Context|null>(null),[topics,setTopics]=useState<Topic[]>([]),[evidence,setEvidence]=useState<EvidenceRecord[]>([]),[versions,setVersions]=useState<Version[]>([]);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[label,setLabel]=useState(''),[topicKind,setTopicKind]=useState<'topic'|'concept'>('topic'),[parentId,setParentId]=useState(''),[topicId,setTopicId]=useState(''),[value,setValue]=useState<'interested'|'neutral'|'excluded'>('interested'),[historical,setHistorical]=useState<Context|null>(null);
 async function refresh(t:string){
   const [c,ts,es,vs]=await Promise.all([request(t,'/context'),request(t,'/topics'),request(t,'/evidence'),request(t,'/profile/versions')]);
   const parsed=validateContext(c),list=validateTopics(ts);
   setCtx(parsed);setTopics(list);setEvidence(validateEvidence(es));setVersions(validateVersions(vs));
   setTopicId(prev=>list.some(x=>x.id===prev)?prev:list[0]?.id||'');
 }
 async function execute(fn:()=>Promise<void>){setBusy(true);setError('');setStatus('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Unexpected error');}finally{setBusy(false);}}
 function connect(e:FormEvent){e.preventDefault();void execute(async()=>{await refresh(key);setToken(key);setKey('');setStatus('Connected to local learner profile.');});}
 function addTopic(e:FormEvent){e.preventDefault();void execute(async()=>{const id=label.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');if(!id)throw new Error('Use at least one letter or number');await request(token,'/topics',{id,label,kind:topicKind,aliases:[],parentId:parentId||undefined});await refresh(token);setTopicId(id);setLabel('');setStatus('Topic registered.');});}
 function declare(e:FormEvent){e.preventDefault();void execute(async()=>{const event={id:crypto.randomUUID(),occurredAt:new Date().toISOString(),type:'preference.declared',topicId,value};const result=validateEventResult(await request(token,'/events',event));await refresh(token);setHistorical(null);setStatus('Preference recorded in version '+result.profileVersion+'.');});}
 function simulateReading(){void execute(async()=>{const result=validateEventResult(await request(token,'/events',{id:crypto.randomUUID(),occurredAt:new Date().toISOString(),type:'reading.recorded',topicId,contentId:'demo-reading',action:'completed'}));await refresh(token);setStatus('Interaction recorded. Profile stays at version '+result.profileVersion+'.');});}
 const shown=historical||ctx;
 return <main>
  <header><div className="mark" aria-hidden="true">● ━ ●</div><div><p className="eyebrow">BAYMAX / PHASE 07</p><h1>Learner intelligence</h1><p className="muted">Preference intelligence · evidence · provenance</p></div>{token&&<button className="quiet" disabled={busy} onClick={()=>{setToken('');setCtx(null);setTopics([]);setEvidence([]);setVersions([]);setHistorical(null);setStatus('');setError('');}}>Disconnect</button>}</header>
  {error&&<p role="alert" className="error">{error}</p>}{status&&<p role="status" className="status">{status}</p>}
  {!token?<section className="panel connect"><h2>Connect to your local instance</h2><p>Paste the user access token printed when the API starts. It is held in this tab’s memory, not stored in the browser.</p><form onSubmit={connect}><label htmlFor="token">Access token</label><input id="token" type="password" value={key} onChange={e=>setKey(e.target.value)} required autoComplete="off"/><button disabled={busy}>{busy?'Connecting…':'Connect'}</button></form></section>:ctx&&<>
  <div className="stats"><div><span>Profile version</span><strong>{ctx.profile.version}</strong></div><div><span>Canonical topics</span><strong>{topics.length}</strong></div><div><span>Recent evidence</span><strong>{evidence.length}</strong></div><div><span>Explicit preferences</span><strong>{ctx.profile.preferences.filter(p=>p.origin==='explicit').length}</strong></div></div>
  <Suspense fallback={<p className="panel muted" role="status">Loading your learning path…</p>}><CurriculumWorkbench key={token} token={token}/></Suspense>
  <LearningSessionView key={token} token={token} profileVersion={ctx.profile.version} refresh={()=>refresh(token)}/>
  <PreferenceStudio context={ctx} topics={topics} request={(path,body)=>request(token,path,body)} refresh={()=>refresh(token)}/>
  <IntelligenceLab context={ctx} topics={topics} request={(path,body)=>request(token,path,body)} refresh={()=>refresh(token)}/>
  <KnowledgeLab context={ctx} topics={topics} request={(path,body)=>request(token,path,body)} refresh={()=>refresh(token)}/>
  <TemporalLab context={ctx} topics={topics} request={(path,body)=>request(token,path,body)} refresh={()=>refresh(token)}/>
  <ExplorationLab context={ctx} topics={topics} request={(path,body)=>request(token,path,body)} refresh={()=>refresh(token)}/>
  <ConsolidationLab context={ctx} topics={topics} request={(path,body)=>request(token,path,body)} refresh={()=>refresh(token)}/>
  <div className="grid">
  <section className="panel"><h2>Learning profile</h2><p className="muted">Declare a preference. It cannot be replaced by an agent inference.</p>
   <form onSubmit={addTopic}><label htmlFor="label">New topic</label><div className="row"><input id="label" value={label} onChange={e=>setLabel(e.target.value)} required maxLength={100} placeholder="Distributed systems"/><button disabled={busy}>Register</button></div><label htmlFor="topic-kind">Registry kind</label><select id="topic-kind" value={topicKind} onChange={e=>setTopicKind(e.target.value as typeof topicKind)}><option value="topic">Topic</option><option value="concept">Concept</option></select><label htmlFor="topic-parent">Parent topic (optional)</label><select id="topic-parent" value={parentId} onChange={e=>setParentId(e.target.value)}><option value="">No parent</option>{topics.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></form>
   <form onSubmit={declare}><label htmlFor="topic">Canonical topic</label><select id="topic" value={topicId} onChange={e=>setTopicId(e.target.value)} required>{!topics.length&&<option value="">Register a topic first</option>}{topics.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select><label htmlFor="value">Preference</label><select id="value" value={value} onChange={e=>setValue(e.target.value as typeof value)}><option value="interested">Interested</option><option value="neutral">Neutral</option><option value="excluded">Exclude</option></select><button disabled={busy||!topicId}>Save explicit preference</button></form>
   <button className="quiet" disabled={busy||!topicId} onClick={simulateReading}>Record sample reading event</button>
  </section>
  <section className="panel"><h2>Versioned context</h2><p className="muted">The contract downstream engines will consume.</p>
   <label htmlFor="version">Inspect version</label><select id="version" value={historical?.profile.version??''} disabled={busy} onChange={e=>{const v=e.target.value;if(!v){setHistorical(null);return;}void execute(async()=>setHistorical(validateContext(await request(token,'/context?version='+v))));}}><option value="">Current (v{ctx.profile.version})</option>{versions.map(v=><option key={v.version} value={v.version}>Version {v.version}</option>)}</select>
   {shown?.profile.preferences.length?<ul className="preferences">{shown.profile.preferences.map(p=><li key={p.topicId}><strong>{topics.find(t=>t.id===p.topicId)?.label||p.topicId}</strong><span className="badge">{p.origin} · {p.value}{p.status!=='active'?' · '+p.status:''}</span><small>Evidence: {p.evidenceIds.join(', ')}</small></li>)}</ul>:<p className="empty">No declared or inferred preferences yet.</p>}
   <details><summary>Inspect JSON context</summary><pre>{JSON.stringify(shown,null,2)}</pre></details>
  </section></div>
  <section className="panel"><h2>Evidence ledger</h2><p className="muted">Raw interaction records and policy outcomes. No behaviour or mastery is inferred yet.</p>{evidence.length?<ul className="ledger">{evidence.map(e=><li key={e.id}><div><strong>{e.event.type}</strong><small>{'topicId' in e.event?e.event.topicId:'changes' in e.event?e.event.changes.length+' reviewed changes':e.event.type} · {e.actor} · {new Date(e.recordedAt).toLocaleString()}</small></div><span className="badge">{e.outcome} · v{e.profileVersion}</span></li>)}</ul>:<p className="empty">No events recorded. Register a topic to begin.</p>}</section>
  </>}
  {token&&<SourceFoundation request={(path,body)=>request(token,path,body)}/>}
  {token&&<DiscoveryPanel request={(path,body)=>request(token,path,body)}/>}
  {token&&<SourceIntelligencePanel request={(path,body)=>request(token,path,body)}/>}
  {token&&<LearningPlannerPanel request={(path,body)=>request(token,path,body)}/>}
  {token&&<ExplorationPanel request={(path,body)=>request(token,path,body)}/>}
  {token&&<OpportunityBankPanel request={(path,body)=>request(token,path,body)}/>}
  {token&&<OrchestrationPanel request={(path,body)=>request(token,path,body)}/>}
  {token&&<ResearchRankingPanel request={(path,body)=>request(token,path,body)}/>}
  <footer>Local development workspace · model and source access requires explicit consent.</footer>
 </main>
}
