import {validateProposal,validateEventResult,validateCapabilities} from "../services/api.validators";
import {useState, type FormEvent} from 'react';
import {Change, type Proposal, Priority, LearningMode, PreferenceValue, PreferenceStatus, SourceKind, SourceValue, Depth, Format, Style, type LearnerContext, type Topic} from '@baymax/contracts/user-preference-engine';

type Props={context:LearnerContext;topics:Topic[];request:(path:string,body?:unknown)=>Promise<unknown>;refresh:()=>Promise<void>};
type ChangeItem=Change;
const example='I want to learn more about AI agents, particularly verification and reliability. Avoid generic AI news. Prefer technical content and practical examples.';
const label=(v:string)=>v.replaceAll('-',' ');
function Options({values}:{values:readonly string[]}){return <>{values.map(v=><option key={v} value={v}>{label(v)}</option>)}</>}
function Choice({title,values,value,onChange}:{title:string;values:readonly string[];value:string;onChange:(value:string)=>void}){
 return <label>{title}<select value={value} onChange={e=>onChange(e.target.value)}><Options values={values}/></select></label>
}
function ChangeEditor({change,onChange,onRemove,index}:{change:ChangeItem;onChange:(change:ChangeItem)=>void;onRemove:()=>void;index:number}){
 const patch=(fields:Partial<ChangeItem>)=>onChange({...change,...fields} as ChangeItem);
 const toggle=(values:string[],value:string)=>values.includes(value)?values.filter(v=>v!==value):[...values,value];
 return <div className="change-card">
  <div className="change-heading"><strong>{index+1}. {label(change.kind)}</strong><button type="button" className="quiet" onClick={onRemove} aria-label={'Discard change '+(index+1)}>Discard</button></div>
  {'topic' in change&&<label>Topic<input aria-label={'Topic '+(index+1)} value={change.topic} onChange={e=>patch({topic:e.target.value})} required maxLength={160}/></label>}
  {change.kind==='interest'&&<div className="change-fields"><Choice title="Preference" values={PreferenceValue.options} value={change.value} onChange={v=>patch({value:v as typeof change.value})}/><Choice title="Priority" values={Priority.options} value={change.priority} onChange={v=>patch({priority:v as typeof change.priority})}/><Choice title="Learning mode" values={LearningMode.options} value={change.mode} onChange={v=>patch({mode:v as typeof change.mode})}/></div>}
  {change.kind==='interest-status'&&<Choice title="Status" values={PreferenceStatus.options} value={change.status} onChange={v=>patch({status:v as typeof change.status})}/>}
  {change.kind==='goal'&&<><div className="change-fields"><Choice title="Goal mode" values={LearningMode.options} value={change.mode} onChange={v=>patch({mode:v as typeof change.mode})}/><Choice title="Status" values={PreferenceStatus.options} value={change.status} onChange={v=>patch({status:v as typeof change.status})}/></div><label>Learning objective<input value={change.objective} onChange={e=>patch({objective:e.target.value})} required maxLength={500}/></label></>}
  {change.kind==='source'&&<><label>Source name<input value={change.source} onChange={e=>patch({source:e.target.value})} required maxLength={160}/></label><div className="change-fields"><Choice title="Source type" values={SourceKind.options} value={change.sourceKind} onChange={v=>patch({sourceKind:v as typeof change.sourceKind})}/><Choice title="Preference" values={SourceValue.options} value={change.value} onChange={v=>patch({value:v as typeof change.value})}/></div></>}
  {change.kind==='depth'&&<Choice title="Depth" values={['unset',...Depth.options]} value={change.value??'unset'} onChange={v=>patch({value:v==='unset'?null:v as typeof change.value})}/>}
  {(change.kind==='formats'||change.kind==='styles')&&<fieldset><legend>{change.kind==='formats'?'Content formats':'Content styles'}</legend><div className="choice-list">{(change.kind==='formats'?Format.options:Style.options).map(v=><label key={v}><input type="checkbox" checked={(change.value as string[]).includes(v)} onChange={()=>patch({value:toggle(change.value,v)} as Partial<ChangeItem>)}/>{label(v)}</label>)}</div></fieldset>}
 </div>
}
const blank=(kind:ChangeItem['kind']):ChangeItem=>{
 switch(kind){
  case 'interest':return {kind,topic:'',value:'interested',priority:'normal',mode:'learn'};
  case 'interest-status':return {kind,topic:'',status:'paused'};
  case 'goal':return {kind,topic:'',mode:'mastery',objective:'',status:'active'};
  case 'source':return {kind,source:'',sourceKind:'publication',value:'prefer'};
  case 'depth':return {kind,value:'technical'};
  case 'formats':return {kind,value:[]};
  case 'styles':return {kind,value:[]};
 }
};
export default function PreferenceStudio({context,topics,request,refresh}:Props){
 const [input,setInput]=useState(''),[proposal,setProposal]=useState<Proposal|null>(null),[changes,setChanges]=useState<ChangeItem[]>([]),[addKind,setAddKind]=useState<ChangeItem['kind']>('interest'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[modelAvailable,setModelAvailable]=useState(false),[checkedModel,setCheckedModel]=useState(false),[useModel,setUseModel]=useState(false);
 const [pending,setPending]=useState<{id:string;occurredAt:string;fingerprint:string}|null>(null);
 const display=(id:string)=>topics.find(t=>t.id===id)?.label||id;
 const clear=()=>{setProposal(null);setChanges([]);setPending(null);setNote('');setError('');};
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');setNote('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Could not complete request');}finally{setBusy(false);}}
 function interpret(e:FormEvent){e.preventDefault();void run(async()=>{const result=validateProposal(await request('/preferences/interpret',{input,useModel}));setProposal(result);setChanges(result.changes);setPending(null);setNote('Review the suggested changes before applying. Nothing has been saved.');});}
 function edit(change:ChangeItem){if(proposal){setChanges(prev=>[...prev,change]);}else {setProposal({input:'',baseVersion:context.profile.version,changes:[],warnings:[],interpreter:'rules'});setChanges([change]);}setPending(null);setError('');setNote('');}
 function apply(e:FormEvent){e.preventDefault();void run(async()=>{
  if(!proposal)return;
  const validated=Change.array().min(1).max(30).parse(changes);
  const payload={type:'preferences.reviewed',expectedVersion:proposal.baseVersion,sourceText:proposal.input||undefined,changes:validated};
  const fingerprint=JSON.stringify(payload);
  const attempt=pending?.fingerprint===fingerprint?pending:{id:crypto.randomUUID(),occurredAt:new Date().toISOString(),fingerprint};
  setPending(attempt);
  const result=validateEventResult(await request('/events',{...payload,id:attempt.id,occurredAt:attempt.occurredAt}));
  // The save is confirmed by the server, regardless of whether a refresh succeeds.
  setProposal(null);setChanges([]);setPending(null);
  setNote('Preferences saved in version '+result.profileVersion+'.');
  try{await refresh();}catch{setError('Saved, but context could not refresh. Refresh the page before editing again.');}
 });}
 const profile=context.profile;
 return <section className="panel preference-studio">
 <div className="studio-head"><div><p className="eyebrow">PHASE 02 / EXPLICIT INTELLIGENCE</p><h2>Tell Baymax what you want to learn</h2></div><span className="badge">Review before saving</span></div>
 <p className="muted">Your stated interests, exclusions and learning objectives take priority over inferred behaviour.</p>
 <form onSubmit={interpret}>
  <label htmlFor="preference-input">Learning preferences</label>
  <textarea id="preference-input" rows={4} maxLength={4000} required value={input} onChange={e=>setInput(e.target.value)} placeholder={example}/>
  <div className="studio-actions"><button type="submit" disabled={busy||!input.trim()}>Interpret preferences</button><button type="button" className="quiet" onClick={()=>setInput(example)} disabled={busy}>Try example</button>
  {!checkedModel?<button type="button" className="quiet" disabled={busy} onClick={()=>void run(async()=>{const result=validateCapabilities(await request('/preferences/capabilities'));setModelAvailable(result.modelAvailable);setCheckedModel(true);if(!result.modelAvailable)setNote('No model configured; the local interpreter is available.');})}>Check model option</button>:modelAvailable&&<label className="model-toggle"><input type="checkbox" checked={useModel} onChange={e=>setUseModel(e.target.checked)}/>Use configured AI model (sends this instruction to the configured provider)</label>}</div>
 </form>
 {note&&<p role="status" className="status">{note}</p>}{error&&<p role="alert" className="error">{error}</p>}
 {proposal&&<form className="review" onSubmit={apply}>
  <h3>Review changes <small>Based on profile v{proposal.baseVersion}</small></h3>
  {proposal.warnings.length>0&&<ul className="warnings">{proposal.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul>}
  {!changes.length&&<p className="empty">No suggestions. Add changes manually or clarify your instruction.</p>}
  <fieldset disabled={busy} className="review-fields">
  {changes.map((c,i)=><ChangeEditor key={i} index={i} change={c} onChange={next=>{setChanges(prev=>prev.map((x,j)=>j===i?next:x));setPending(null);}} onRemove={()=>{setChanges(prev=>prev.filter((_,j)=>j!==i));setPending(null);}}/>)}
  <div className="row"><select aria-label="Add change kind" value={addKind} onChange={e=>setAddKind(e.target.value as ChangeItem['kind'])}><Options values={['interest','interest-status','goal','source','depth','formats','styles']}/></select><button type="button" className="quiet" disabled={changes.length>=30} onClick={()=>edit(blank(addKind))}>Add change</button></div>
  <div className="studio-actions"><button disabled={!changes.length||proposal.baseVersion!==profile.version} type="submit">Apply reviewed changes</button><button type="button" className="quiet" onClick={clear}>Cancel review</button></div>
  <button className="quiet" type="button" disabled={busy} onClick={()=>void run(async()=>{await refresh();setNote('Latest profile loaded. Check current preferences below before applying.');})}>Refresh latest profile</button>
  {proposal.baseVersion!==profile.version&&<div><p className="error">Profile changed. Check the current profile below before updating your review.</p><button type="button" className="quiet" onClick={()=>{setProposal({...proposal,baseVersion:profile.version});setPending(null);setNote('Review now targets the latest profile. Confirm the changes before applying.');}}>Review against latest version</button></div>}
  </fieldset>
 </form>}
 <div className="studio-head"><h3>Current explicit profile</h3><button className="quiet" disabled={busy||!!proposal} onClick={()=>edit(blank('interest'))}>Add manually</button></div>
 <div className="preference-sections">
 <div><h4>Interests & exclusions</h4>{profile.preferences.length===0&&<p className="muted">No preferences yet.</p>}{profile.preferences.map(p=><div className="profile-row" key={p.topicId}><div><strong>{display(p.topicId)}</strong><small>{p.value} · {p.status} · {p.priority} · {p.mode}</small></div><div className="profile-actions"><button className="quiet" disabled={busy||!!proposal} onClick={()=>edit({kind:'interest',topic:p.topicId,value:p.value,priority:p.priority,mode:p.mode})}>Edit</button>{p.status!=='removed'&&<button className="quiet" disabled={busy||!!proposal} onClick={()=>edit({kind:'interest-status',topic:p.topicId,status:p.status==='paused'?'active':'paused'})}>{p.status==='paused'?'Resume':'Pause'}</button>}{p.status!=='removed'&&<button className="quiet" disabled={busy||!!proposal} onClick={()=>edit({kind:'interest-status',topic:p.topicId,status:'removed'})}>Remove</button>}</div></div>)}</div>
 <div><h4>Learning goals</h4>{profile.goals.length===0&&<p className="muted">No goals yet.</p>}{profile.goals.map(g=><div key={g.topicId+g.mode} className="profile-row"><div><strong>{display(g.topicId)} · {g.mode}</strong><small>{g.objective} · {g.status}</small></div><button className="quiet" disabled={busy||!!proposal} onClick={()=>edit({kind:'goal',topic:g.topicId,mode:g.mode,objective:g.objective,status:g.status})}>Edit goal</button></div>)}<button className="quiet" disabled={busy||!!proposal} onClick={()=>edit(blank('goal'))}>Add goal</button></div>
 <div><h4>Sources</h4>{profile.sourcePreferences.length===0&&<p className="muted">No source preferences.</p>}{profile.sourcePreferences.map(s=><div className="profile-row" key={s.sourceKind+s.source}><div><strong>{s.source}</strong><small>{s.sourceKind} · {s.value}</small></div><button className="quiet" disabled={busy||!!proposal} onClick={()=>edit({kind:'source',source:s.source,sourceKind:s.sourceKind,value:s.value})}>Edit source</button></div>)}<button className="quiet" disabled={busy||!!proposal} onClick={()=>edit(blank('source'))}>Add source</button></div>
 <div><h4>Content preferences</h4>{(['depth','formats','styles'] as const).map(k=><div className="profile-row" key={k}><div><strong>{label(k)}</strong><small>{Array.isArray(profile.contentPreferences[k]?.value)?(profile.contentPreferences[k]?.value as string[]).map(label).join(', ')||'Not set':profile.contentPreferences[k]?.value||'Not set'}</small></div><button className="quiet" disabled={busy||!!proposal} onClick={()=>edit((profile.contentPreferences[k]?{kind:k,value:profile.contentPreferences[k]?.value}:blank(k)) as ChangeItem)}>Edit {k}</button></div>)}</div>
 </div>
 </section>
}
