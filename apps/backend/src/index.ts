import { startConsolidationSchedule } from './consolidation.ts';
import { ModelInterpreter } from './preferences.ts';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { createServer } from './server.ts';
import { IntelligenceStore } from './store.ts';

const userToken=process.env.BAYMAX_USER_TOKEN||randomBytes(32).toString('hex');
const agentToken=process.env.BAYMAX_AGENT_TOKEN;
const store=new IntelligenceStore(resolve(process.env.BAYMAX_DB_PATH||'data/baymax.sqlite'));
const modelInterpreter=process.env.BAYMAX_MODEL_URL&&process.env.BAYMAX_MODEL_NAME?new ModelInterpreter({baseUrl:process.env.BAYMAX_MODEL_URL,model:process.env.BAYMAX_MODEL_NAME,apiKey:process.env.BAYMAX_MODEL_KEY}):undefined;
const userId=process.env.BAYMAX_USER_ID||'local-learner';
const app=createServer(store,{userId,userToken,agentToken,modelInterpreter});
if(!process.env.BAYMAX_USER_TOKEN)console.log('Local session token (paste into the browser): '+userToken);
await app.listen({host:'127.0.0.1',port:Number(process.env.PORT||3001)});
console.log('Baymax API: http://127.0.0.1:'+ (process.env.PORT||3001));
const stopSchedule=startConsolidationSchedule(store,userId,Number(process.env.BAYMAX_CONSOLIDATION_INTERVAL_MINUTES??60),e=>console.error('Consolidation check failed:',e instanceof Error?e.message:'unknown'));
let stopping=false;
for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,async()=>{if(stopping)return;stopping=true;stopSchedule();await app.close();store.close();process.exit(0);});
