import {validateCompactContext} from "../services/api.validators";
import {useState} from 'react';
import {type CompactContext as Compact} from '@baymax/contracts/user-preference-engine';
import {LabStatus,useLab,type LabProps} from './IntelligenceLab';
export default function ConsolidationLab(props:LabProps){
 const {context,topics,request}=props,{busy,error,note,record}=useLab(props);
 const [compact,setCompact]=useState<Compact|null>(null),[compactError,setCompactError]=useState(''),[limit,setLimit]=useState('10');
 const report=context.profile.consolidation;
 const name=(id:string)=>topics.find(t=>t.id===id)?.label||id;
 async function loadCompact(){try{setCompactError('');setCompact(validateCompactContext(await request('/context/compact?limit='+Number(limit))));}catch(e){setCompactError(e instanceof Error?e.message:String(e));}}
 return <section className="panel intelligence-lab" aria-label="Profile consolidation"><p className="eyebrow">PHASE 07 / CONSOLIDATION</p><h2>Review the living learner profile</h2><p className="muted">Reconcile recent evidence, prune expired inferred signals and surface disagreements. Explicit choices are never overwritten. A daily local scheduler runs when the API is running.</p>
 <button disabled={busy} onClick={()=>void record({type:'profile.consolidate',mode:'manual'})}>Consolidate profile now</button>
 <LabStatus error={error} note={note}/>
 {report?<><p className="badge">Review of profile v{report.basedOnVersion} · {new Date(report.at).toLocaleString()}</p><p>{report.summary}</p><h3>Review items ({report.conflicts.length})</h3>{report.conflicts.length===0&&<p className="muted">No conflicts detected in current evidence.</p>}
 {report.conflicts.map(c=><div className="profile-row" key={c.key}><div><strong>{name(c.topicId)} · {c.kind.replaceAll('-',' ')}</strong><small>{c.message}</small><details><summary>Evidence</summary><small>{c.evidenceIds.join(', ')}</small></details></div>{c.signalKey&&<button className="quiet" disabled={busy} onClick={()=>void record({type:'behaviour.corrected',dimension:'topic',key:c.signalKey,ignored:true})}>Keep explicit and ignore signal</button>}</div>)}
 <details><summary>Changes since previous review</summary><ul>{[...report.interestChanges,...report.goalChanges,...report.staleInferencesRemoved.map(x=>'Expired inference: '+name(x)),...report.expiredFocusRemoved.map(x=>'Expired focus: '+x)].map((line,i)=><li key={i}>{line}</li>)}</ul></details>
 <p className="muted">Use the preference, goal and behaviour controls above to correct other review items, then consolidate again.</p></>:<p className="muted">No consolidation report yet.</p>}
 <h3>Compact context for downstream engines</h3><div className="row"><label>Items per dimension<input type="number" min={1} max={50} value={limit} onChange={e=>setLimit(e.target.value)}/></label><button className="quiet" disabled={!Number.isInteger(Number(limit))||Number(limit)<1||Number(limit)>50} onClick={()=>void loadCompact()}>Inspect compact context</button></div>{compactError&&<p role="alert" className="error">{compactError}</p>}
 {compact&&<><p className="badge">Context v{compact.profileVersion} · {compact.exclusions.length} exclusions · {compact.truncated.length} bounded sections</p><pre>{JSON.stringify(compact,null,2)}</pre></>}
 </section>;
}
