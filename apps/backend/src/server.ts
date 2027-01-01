import Fastify, {type FastifyRequest} from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { z, ZodError } from 'zod';
import { EventInput, TopicInput, Id, AssessmentQuestion, IsoTime, contractVersion, type Actor } from '@baymax/contracts';
import { compactContext } from './consolidation.ts';
import { RuleInterpreter, TopicResolver, type PreferenceInterpreter } from './preferences.ts';
import { DomainError, IntelligenceStore } from './store.ts';

export interface ServerConfig { userId:string; userToken:string; agentToken?:string; modelInterpreter?:PreferenceInterpreter }
const equal=(a:string,b:string)=>Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function createServer(store:IntelligenceStore,config:ServerConfig){
  if(config.userToken.length<24||config.agentToken&&config.agentToken.length<24||config.agentToken&&equal(config.userToken,config.agentToken))throw new Error('Configure distinct tokens of at least 24 characters');
  Id.parse(config.userId);
  const app=Fastify({logger:false,bodyLimit:64*1024});
  function actor(req:FastifyRequest):Actor {
    const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]??'';
    if(equal(token,config.userToken))return 'user';
    if(config.agentToken&&equal(token,config.agentToken))return 'agent';
    throw new DomainError(401,'A valid local access token is required');
  }
  function owner(req:FastifyRequest){if(actor(req)!=='user')throw new DomainError(403,'User authority required');}
  app.addHook('onSend',async(_req,res,payload)=>{res.header('Cache-Control','no-store').header('X-Content-Type-Options','nosniff');return payload;});
  app.setErrorHandler((error,_req,res)=>{
    if(error instanceof ZodError)return res.code(400).send({error:'Invalid request',issues:error.issues.map(i=>({path:i.path,message:i.message}))});
    if(error instanceof DomainError)return res.code(error.status).send({error:error.message});
    const status=(error as {statusCode?:number}).statusCode;
    if(status&&status>=400&&status<500)return res.code(status).send({error:'Invalid HTTP request'});
    app.log.error(error);return res.code(500).send({error:'Internal server error'});
  });
  app.get('/api/health',()=>({status:'ok',contractVersion}));
  app.get('/api/v1/topics',(req)=>{actor(req);return store.topics();});
  app.post('/api/v1/topics',(req,res)=>{owner(req);return res.code(201).send(store.addTopic(TopicInput.parse(req.body)));});
  app.get('/api/v1/topics/resolve',(req)=>{actor(req);const {q}=z.object({q:z.string().min(1).max(1000)}).parse(req.query);const t=store.resolve(q);if(!t)throw new DomainError(404,'Topic not found');return t;});
  app.get('/api/v1/preferences/capabilities',(req)=>{owner(req);return {modelAvailable:Boolean(config.modelInterpreter)};});
  app.post('/api/v1/preferences/interpret',async(req)=>{
    owner(req);
    const {input,useModel}=z.object({input:z.string().trim().min(1).max(4000),useModel:z.boolean().default(false)}).strict().parse(req.body);
    const baseVersion=store.profile(config.userId).version;
    const interpreter=useModel?config.modelInterpreter:new RuleInterpreter();
    if(!interpreter)throw new DomainError(400,'No preference model is configured');
    try{
      const parsed=new TopicResolver(store).resolve(await interpreter.interpret(input));
      return {...parsed,input,baseVersion,interpreter:useModel?'model':'rules'};
    }catch(error){if(error instanceof DomainError)throw error;throw new DomainError(422,'Could not interpret preferences. Use a simpler instruction or manual changes.');}
  });
  app.post('/api/v1/assessments/questions',(req,res)=>{owner(req);const q=store.addQuestion(config.userId,AssessmentQuestion.parse(req.body));return res.code(201).send({id:q.id,conceptId:q.conceptId});});
  app.get('/api/v1/assessments/questions',(req)=>{owner(req);return store.questions(config.userId);});
  app.post('/api/v1/assessments/answer',(req,res)=>{
    owner(req);
    const body=z.object({id:Id,occurredAt:IsoTime,questionId:Id,choiceIndex:z.number().int().min(0).max(5)}).strict().parse(req.body);
    const feedback=store.assessmentFeedback(config.userId,body.questionId,body.choiceIndex);
    const result=store.record(config.userId,'user',{...body,type:'assessment.answered'});
    return res.code(result.duplicate?200:201).send({...result,feedback});
  });
  app.post('/api/v1/events',(req,res)=>{
    const result=store.record(config.userId,actor(req),EventInput.parse(req.body));
    return res.code(result.duplicate?200:201).send(result);
  });
  app.get('/api/v1/evidence',(req)=>{actor(req);const {limit}=z.object({limit:z.coerce.number().int().min(1).max(500).default(100)}).parse(req.query);return store.evidence(config.userId,limit);});
  app.get('/api/v1/evidence/:id',(req)=>{actor(req);const {id}=z.object({id:Id}).parse(req.params);const found=store.findEvidence(config.userId,id);if(!found)throw new DomainError(404,'Evidence not found');return found;});
  app.get('/api/v1/profile/versions',(req)=>{actor(req);return store.versions(config.userId);});
  app.get('/api/v1/context/compact',(req)=>{actor(req);const {version,limit}=z.object({version:z.coerce.number().int().nonnegative().optional(),limit:z.coerce.number().int().min(1).max(50).default(10)}).parse(req.query);return compactContext(store.build(config.userId,version),limit);});
  app.get('/api/v1/context',(req)=>{actor(req);const {version}=z.object({version:z.coerce.number().int().nonnegative().optional()}).parse(req.query);return store.build(config.userId,version);});
  return app;
}
