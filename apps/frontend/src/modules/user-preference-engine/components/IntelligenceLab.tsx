import {validateEventResult} from "../services/api.validators";
import {useState,type FormEvent} from 'react';
import {InteractionAction,Format,SourceKind,type IntelligenceEvent,type LearnerContext,type Topic} from '@baymax/contracts/user-preference-engine';
export type LabProps={context:LearnerContext;topics:Topic[];request:(path:string,body?:unknown)=>Promise<unknown>;refresh:()=>Promise<void>};
export function useLab({request,refresh}:LabProps){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 const [pending,setPending]=useState<{payload:string;id:string;occurredAt:string}|null>(null);
 async function record(payload:Omit<IntelligenceEvent,'id'|'occurredAt'>|Record<string,unknown>){
  setBusy(true);setError('');setNote('');
  const fingerprint=JSON.stringify(payload);
  const attempt=pending?.payload===fingerprint?pending:{payload:fingerprint,id:crypto.randomUUID(),occurredAt:new Date().toISOString()};
  setPending(attempt);
  try{const result=validateEventResult(await request('/events',{...payload,id:attempt.id,occurredAt:attempt.occurredAt}));
   setPending(null);setNote('Recorded · profile v'+result.profileVersion+' · '+result.outcome+'.');
   try{await refresh();}catch{setError('Saved, but refresh failed. Reload to see the latest profile.');}
  }catch(e){setError(e instanceof Error?e.message:'Request failed');}
  finally{setBusy(false);}
 }
 return {busy,error,note,record};
}
export function TopicSelect({topics,value,onChange,label}:{topics:Topic[];value:string;onChange:(v:string)=>void;label:string}){return <label>{label}<select aria-label={label} value={value} onChange={e=>onChange(e.target.value)} required><option value="">Choose a topic</option>{topics.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>}
export function LabStatus({error,note}:{error:string;note:string}){return <>{error&&<p role="alert" className="error">{error}</p>}{note&&<p role="status" className="status">{note}</p>}</>}
export default function IntelligenceLab(props:LabProps){
 const {context,topics}=props;const {busy,error,note,record}=useLab(props);
 const [topic,setTopic]=useState(''),[content,setContent]=useState(''),[action,setAction]=useState<typeof InteractionAction.options[number]>('useful'),[source,setSource]=useState(''),[sourceKind,setSourceKind]=useState<typeof SourceKind.options[number]>('publication'),[format,setFormat]=useState(''),[scope,setScope]=useState('enduring');
 const name=(id:string)=>topics.find(t=>t.id===id)?.label||id;
 function submit(e:FormEvent){e.preventDefault();void record({type:'interaction.observed',topicId:topic,contentId:content,action,metadata:{source:source?{name:source,kind:sourceKind}:undefined,format:format||undefined,scope}});}
 return <section className="panel intelligence-lab" aria-label="Behaviour intelligence">
 <p className="eyebrow">PHASE 03 / BEHAVIOUR</p><h2>Learn from interactions</h2><p className="muted">Record actual or sample observations. Repeated actions on one content item do not count as independent evidence. Explicit preferences remain authoritative.</p>
 <form onSubmit={submit}><div className="change-fields"><TopicSelect topics={topics} value={topic} onChange={setTopic} label="Interaction topic"/><label>Content ID<input required value={content} onChange={e=>setContent(e.target.value)} placeholder="article-123" maxLength={120}/></label><label>Interaction<select value={action} onChange={e=>setAction(e.target.value as typeof action)}>{InteractionAction.options.map(x=><option key={x}>{x}</option>)}</select></label><label>Source name (optional)<input value={source} onChange={e=>setSource(e.target.value)} maxLength={160}/></label><label>Source kind<select value={sourceKind} onChange={e=>setSourceKind(e.target.value as typeof sourceKind)}>{SourceKind.options.map(x=><option key={x}>{x}</option>)}</select></label><label>Format<select value={format} onChange={e=>setFormat(e.target.value)}><option value="">Unspecified</option>{Format.options.map(x=><option key={x}>{x}</option>)}</select></label><label>Learning scope<select value={scope} onChange={e=>setScope(e.target.value)}><option value="enduring">Enduring interest</option><option value="temporary">Temporary focus only</option></select></label></div><button disabled={busy||!topic||!content}>Record interaction</button></form>
 <LabStatus error={error} note={note}/>
 <h3>Observed signals</h3>{!context.profile.behaviour.length&&<p className="muted">No meaningful observations yet. Opens and skips are not treated as strong signals.</p>}
 <div className="preferences">{context.profile.behaviour.map(s=>{const ignored=context.profile.behaviourCorrections.some(c=>c.dimension===s.dimension&&c.key===s.key&&c.ignored);const effective=context.effective.behaviour.some(c=>c.dimension===s.dimension&&c.key===s.key);return <div className="profile-row" key={s.dimension+':'+s.key}><div><strong>{s.dimension}: {s.dimension==='topic'||s.dimension==='depth'?name(s.key):s.label}</strong><small>{s.samples} distinct items · confidence {Math.round(s.confidence*100)}% · {s.recommendation} · {ignored?'ignored':effective?'effective':'not applied'}</small><details><summary>Evidence</summary><small>{s.evidenceIds.join(', ')}</small></details></div><button className="quiet" disabled={busy} onClick={()=>void record({type:'behaviour.corrected',dimension:s.dimension,key:s.key,ignored:!ignored})}>{ignored?'Allow signal':'Ignore signal'}</button></div>})}</div>
 </section>;
}
