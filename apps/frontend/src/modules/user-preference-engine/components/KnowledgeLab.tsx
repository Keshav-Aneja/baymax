import {validateQuestions,validateAnswer} from "../services/api.validators";
import {useEffect,useState,type FormEvent} from 'react';
import {LabStatus,TopicSelect,type LabProps} from './IntelligenceLab';
import type {PublicAssessmentQuestion as PublicQuestion,AssessmentFeedback as Feedback} from '@baymax/contracts/user-preference-engine';
export default function KnowledgeLab({context,topics,request,refresh}:LabProps){
 const [concept,setConcept]=useState(''),[prompt,setPrompt]=useState(''),[answerA,setAnswerA]=useState(''),[answerB,setAnswerB]=useState(''),[correct,setCorrect]=useState('0'),[explanation,setExplanation]=useState(''),[misconception,setMisconception]=useState('');
 const [questions,setQuestions]=useState<PublicQuestion[]>([]),[selected,setSelected]=useState(''),[choice,setChoice]=useState(''),[feedback,setFeedback]=useState<Feedback|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 const [pending,setPending]=useState<{key:string;id:string;occurredAt:string}|null>(null);
 const topicName=(id:string)=>topics.find(t=>t.id===id)?.label||id;
 async function refreshQuestions(){const rows=validateQuestions(await request('/assessments/questions'));setQuestions(rows);}
 useEffect(()=>{let active=true;request('/assessments/questions').then(rows=>{if(active)setQuestions(rows as PublicQuestion[]);}).catch(e=>{if(active)setError(String(e));});return()=>{active=false;};},[]);
 async function run(fn:()=>Promise<void>){setBusy(true);setError('');setNote('');try{await fn();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}}
 function create(e:FormEvent){e.preventDefault();void run(async()=>{
   const id=crypto.randomUUID(),wrong=Number(correct)===0?1:0,misconceptions=['',''];misconceptions[wrong]=misconception;
   await request('/assessments/questions',{id,conceptId:concept,prompt,options:[answerA,answerB],correctIndex:Number(correct),explanation,misconceptions});
   setPrompt('');setAnswerA('');setAnswerB('');setExplanation('');setMisconception('');setSelected(id);setChoice('');setFeedback(null);setNote('Question saved.');await refreshQuestions();
 });}
 function submit(e:FormEvent){e.preventDefault();void run(async()=>{
   const key=selected+':'+choice,attempt=pending?.key===key?pending:{key,id:crypto.randomUUID(),occurredAt:new Date().toISOString()};setPending(attempt);
   const result=validateAnswer(await request('/assessments/answer',{id:attempt.id,occurredAt:attempt.occurredAt,questionId:selected,choiceIndex:Number(choice)}));setPending(null);setFeedback(result.feedback);setNote('Assessment recorded · profile v'+result.profileVersion+'.');await refresh();
 });}
 const question=questions.find(q=>q.id===selected);
 return <section className="panel intelligence-lab" aria-label="Knowledge intelligence"><p className="eyebrow">PHASE 04 / KNOWLEDGE</p><h2>Assess understanding</h2><p className="muted">Reading is not mastery. Answer scored concept questions; distinct questions and delayed recall support stronger estimates.</p>
 <details><summary>Register an assessment question</summary><form onSubmit={create}>
 <TopicSelect topics={topics.filter(t=>t.kind==='concept')} value={concept} onChange={setConcept} label="Assessment concept"/>
 <label>Question prompt<input value={prompt} onChange={e=>setPrompt(e.target.value)} required maxLength={1000}/></label>
 <div className="change-fields"><label>Option A<input value={answerA} onChange={e=>setAnswerA(e.target.value)} required maxLength={500}/></label><label>Option B<input value={answerB} onChange={e=>setAnswerB(e.target.value)} required maxLength={500}/></label></div>
 <label>Correct option<select value={correct} onChange={e=>setCorrect(e.target.value)}><option value="0">A</option><option value="1">B</option></select></label>
 <label>Explanation<input required value={explanation} onChange={e=>setExplanation(e.target.value)} maxLength={1000}/></label><label>Wrong-answer misconception (optional)<input value={misconception} onChange={e=>setMisconception(e.target.value)} maxLength={250}/></label><button disabled={busy||!concept}>Save question</button></form></details>
 <form onSubmit={submit}><label>Choose assessment<select value={selected} onChange={e=>{setSelected(e.target.value);setChoice('');setFeedback(null);setPending(null);}} required><option value="">Choose a question</option>{questions.map(q=><option key={q.id} value={q.id}>{q.prompt}</option>)}</select></label>
 {question&&<fieldset><legend>{question.prompt}</legend>{question.options.map((option,i)=><label key={i} className="model-toggle"><input type="radio" name="answer" checked={choice===String(i)} value={i} onChange={()=>{setChoice(String(i));setFeedback(null);}} required/>{option}</label>)}</fieldset>}
 <button disabled={busy||!selected||choice===''}>Submit assessment</button></form>
 <LabStatus error={error} note={note}/>{feedback&&<p className={feedback.correct?'status':'error'}>{feedback.correct?'Correct. ':'Not quite. '}{feedback.explanation}{feedback.misconception&&' Misconception: '+feedback.misconception}</p>}
 <h3>Concept understanding</h3>{!context.profile.knowledge.length&&<p className="muted">No scored assessment evidence yet.</p>}
 {context.profile.knowledge.map(k=><div key={k.conceptId} className="profile-row"><div><strong>{topicName(k.conceptId)} · {k.level}</strong><small>{Math.round(k.score*100)}% latest distinct-question score · confidence {Math.round(k.confidence*100)}% · {k.distinctQuestions} distinct questions · {k.attempts} attempts · recall {k.recall.correct}/{k.recall.attempts}</small><small>Next review: {new Date(k.nextReviewAt).toLocaleDateString()}</small>{k.misconceptions.filter(m=>m.active).map(m=><small key={m.label}>Review: {m.label}</small>)}</div></div>)}
 <h3>Knowledge gaps</h3>{context.effective.knowledgeGaps.map(g=><p key={g.conceptId+g.reason} className="badge">{topicName(g.conceptId)} · {g.reason.replaceAll('-',' ')}</p>)}
 </section>;
}
