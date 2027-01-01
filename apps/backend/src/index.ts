import { ModelInterpreter } from './preferences.ts';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { createServer } from './server.ts';
import { IntelligenceStore } from './store.ts';

const userToken=process.env.BAYMAX_USER_TOKEN||randomBytes(32).toString('hex');
const agentToken=process.env.BAYMAX_AGENT_TOKEN;
const store=new IntelligenceStore(resolve(process.env.BAYMAX_DB_PATH||'data/baymax.sqlite'));
const modelInterpreter=process.env.BAYMAX_MODEL_URL&&process.env.BAYMAX_MODEL_NAME?new ModelInterpreter({baseUrl:process.env.BAYMAX_MODEL_URL,model:process.env.BAYMAX_MODEL_NAME,apiKey:process.env.BAYMAX_MODEL_KEY}):undefined;
const app=createServer(store,{userId:process.env.BAYMAX_USER_ID||'local-learner',userToken,agentToken,modelInterpreter});
if(!process.env.BAYMAX_USER_TOKEN)console.log('Local session token (paste into the browser): '+userToken);
await app.listen({host:'127.0.0.1',port:Number(process.env.PORT||3001)});
console.log('Baymax API: http://127.0.0.1:'+ (process.env.PORT||3001));
let stopping=false;
for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,async()=>{if(stopping)return;stopping=true;await app.close();store.close();process.exit(0);});
