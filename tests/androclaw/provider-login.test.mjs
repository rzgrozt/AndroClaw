import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProviderLogin } from '../../android/www/src/lib/providerLogin.ts';
const choice = { id:'openai/device-code', label:'ChatGPT', kind:'device-code' };
const input = { done:false, step:{id:'confirm', type:'confirm', executor:'client', message:'Continue?'} };
const memory = () => {const values=new Map();return {getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key),values}};
const deferred = () => {let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}};
const tick = () => new Promise(resolve=>setImmediate(resolve));
test('connector admission uses the supported MCP wizard with isolated owner metadata and no persisted authorization URLs',async()=>{
 const calls=[], storage=memory();
 const controller=new ProviderLogin(async(method,params,options)=>{calls.push({method,params,options});return method==='mcp.authLogin'?{done:false,status:'running'}:{done:false,step:{id:'browser',type:'text',executor:'client',externalUrl:'https://login.example/authorize?state=private-fixture',sensitive:true}}},storage,true);
 await controller.start('calendar',{id:'calendar',label:'Calendar',kind:'oauth'});
 assert.deepEqual(calls.map(call=>call.method),['mcp.authLogin','wizard.next']);
 assert.deepEqual(Object.keys(calls[0].params).sort(),['serverName','sessionId']);
 assert.equal(calls[0].params.serverName,'calendar');
 assert.ok(storage.values.has('androclaw.connector-login.v1'));
 assert.equal(storage.values.has('androclaw.provider-login.v1'),false);
 assert.equal(JSON.stringify([...storage.values]).includes('private-fixture'),false);
 const restored=new ProviderLogin(async()=>input,storage,true);
 assert.equal(restored.snapshot().owner.provider,'calendar');
 assert.equal(new ProviderLogin(async()=>input,storage).snapshot().phase,'idle');
 controller.connectionReset(); assert.equal(storage.values.has('androclaw.connector-login.v1'),false);
});
test('an admitted login without a step immediately fetches wizard.next',async()=>{
 const calls=[];const controller=new ProviderLogin(async(method,params,options)=>{calls.push({method,params,options});return method==='models.authLogin'?{done:false,status:'running'}:input},memory());
 await controller.start('openai',choice);
 assert.deepEqual(calls.map(c=>c.method),['models.authLogin','wizard.next']);
 assert.equal(calls[0].params.sessionId,calls[1].params.sessionId);
 assert.equal(calls[1].options.timeoutMs,null);assert.equal(controller.snapshot().phase,'input');
});
test('double taps cannot create a second login or replace its owner',async()=>{
 const admission=deferred();let starts=0;
 const controller=new ProviderLogin(async(method)=>{if(method==='models.authLogin'){starts++;return admission.promise}return input},memory());
 const first=controller.start('openai',choice);const id=controller.snapshot().owner.id;
 await controller.start('other',{...choice,id:'other'});assert.equal(starts,1);assert.equal(controller.snapshot().owner.id,id);
 admission.resolve({done:false});await first;
});
test('OAuth notes are acknowledged and device progress is fetched without clicking Continue',async()=>{
 const calls=[];const results=[{done:false},{done:false,step:{id:'url',type:'note',executor:'client',externalUrl:'https://example.org/login',message:'Sign in'}},{done:false,step:{id:'wait',type:'progress',executor:'gateway',deviceCode:{code:'TEST-CODE'}}},input];
 const storage=memory();const controller=new ProviderLogin(async(method,params)=>{calls.push({method,params});return results.shift()},storage);
 await controller.start('openai',choice);
 assert.deepEqual(calls[2].params.answer,{stepId:'url'});
 assert.equal(calls[3].params.answer,undefined);
 assert.equal(controller.snapshot().link,'https://example.org/login');assert.equal(controller.snapshot().code.code,'TEST-CODE');
 const persisted=[...storage.values.values()].join('');assert.ok(!persisted.includes('TEST-CODE'));assert.ok(!persisted.includes('https://'));
});
test('validation errors retain the input step and allow a corrected answer',async()=>{
 let n=0;const controller=new ProviderLogin(async()=>++n===1?{done:false}:n===2?input:{done:false,step:input.step,error:'Choose an option'},memory());
 await controller.start('openai',choice);await controller.answer('bad');
 assert.equal(controller.snapshot().phase,'input');assert.equal(controller.snapshot().error,'Choose an option');
});
test('terminal login failures never become success and discard one-time codes',async()=>{
 const replies=[{done:false},input,{done:true,status:'error',error:'Rejected'}];const storage=memory();
 const controller=new ProviderLogin(async()=>replies.shift(),storage);await controller.start('openai',choice);await controller.answer(true);
 assert.equal(controller.snapshot().phase,'error');assert.equal(controller.snapshot().owner,undefined);assert.equal(storage.values.size,0);
});
test('successful completion clears ownership and private transient wizard state',async()=>{
 const replies=[{done:false},input,{done:true,status:'done'}];const storage=memory();const controller=new ProviderLogin(async()=>replies.shift(),storage);
 await controller.start('openai',choice);await controller.answer(true);assert.equal(controller.snapshot().phase,'success');assert.equal(storage.values.size,0);
});
test('cancellation closes input and waits for the late start reply before releasing ownership',async()=>{
 const admission=deferred();const calls=[];const controller=new ProviderLogin(async(method,params)=>{calls.push({method,params});return method==='models.authLogin'?admission.promise:{status:'cancelled'}},memory());
 const start=controller.start('openai',choice);const cancel=controller.cancel();await tick();assert.equal(calls.length,1);assert.equal(controller.snapshot().phase,'cancelling');
 admission.resolve({done:false});await start;await cancel;
 assert.equal(calls[1].method,'wizard.cancel');assert.equal(calls[1].params.closeInput,true);assert.equal(controller.snapshot().phase,'idle');
});
test('an answer arriving after cancellation cannot revive the previous session',async()=>{
 const next=deferred();let count=0;const controller=new ProviderLogin(async(method)=>{if(method==='wizard.cancel')return {status:'cancelled'};return ++count===1?{done:false}:next.promise},memory());
 const start=controller.start('openai',choice);await tick();await controller.cancel();next.resolve(input);await start;assert.equal(controller.snapshot().phase,'idle');
});
test('a lost next reply keeps the session available for resume rather than starting another login',async()=>{
 let fail=true;let starts=0;const storage=memory();const controller=new ProviderLogin(async(method)=>{if(method==='models.authLogin'){starts++;return {done:false}}if(fail)throw Error('socket closed');return input},storage);
 await controller.start('openai',choice);assert.equal(controller.snapshot().phase,'paused');assert.equal(storage.values.size,1);
 fail=false;await controller.resume();assert.equal(starts,1);assert.equal(controller.snapshot().phase,'input');
});
test('restoring a session uses wizard.next directly rather than starting a replacement login',async()=>{
 const storage=memory();const first=new ProviderLogin(async(method)=>method==='models.authLogin'?{done:false}:input,storage);await first.start('openai',choice);
 const calls=[];const restored=new ProviderLogin(async(method)=>{calls.push(method);return input},storage);await restored.resume();assert.deepEqual(calls,['wizard.next']);assert.equal(restored.snapshot().phase,'input');
});
test('an expired session is cleared and can be restarted',async()=>{
 const controller=new ProviderLogin(async(method)=>{if(method==='models.authLogin')return {done:false};throw Error('wizard not found')},memory());
 await controller.start('openai',choice);assert.equal(controller.snapshot().phase,'error');assert.equal(controller.snapshot().owner,undefined);assert.match(controller.snapshot().error,/expired/);
});
test('admission busy shows a recovery action and does not claim ownership of another session',async()=>{
 const storage=memory();const controller=new ProviderLogin(async()=>{throw Error('OpenClaw setup is already in progress; try again when it finishes.')},storage);
 await controller.start('openai',choice);assert.equal(controller.snapshot().phase,'error');assert.equal(controller.snapshot().owner,undefined);assert.equal(storage.values.size,0);assert.match(controller.snapshot().error,/Reset/);
});
