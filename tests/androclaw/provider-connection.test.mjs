import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endpointUrl, applyAndVerifyModel } from '../../android/www/src/lib/providerConnection.ts';
const signal=()=>new AbortController().signal;
const config={hash:'original',config:{agents:{defaults:{model:{primary:'old/model',fallbacks:[]}}}}};
test('local model servers accept LAN HTTP but internet servers require HTTPS',()=>{
 for(const host of ['192.168.1.20','10.0.0.5','172.16.0.2','localhost','[::1]']) assert.equal(endpointUrl(`http://${host}:11434/v1/`),`http://${host}:11434/v1`);
 assert.equal(endpointUrl(' https://example.org/v1 '),'https://example.org/v1');
 for(const value of ['http://example.org/v1','file:///tmp/key','not a URL','https://user:secret@example.org','https://example.org?key=secret'])assert.throws(()=>endpointUrl(value));
});
test('verification saves the chosen model and requires that exact route to answer',async()=>{
 const calls=[];const client={status:'ready',request:async(method,params)=>{calls.push({method,params});return method==='config.get'?config:method==='config.patch'?{}:{ok:true,modelRef:'provider/selected',latencyMs:10}}};
 const result=await applyAndVerifyModel(client,'provider/selected','provider/fallback',()=>{},signal());
 assert.equal(result.modelRef,'provider/selected');const patch=JSON.parse(calls[1].params.raw);assert.deepEqual(patch.agents.defaults.model,{primary:'provider/selected',fallbacks:['provider/fallback']});assert.equal(calls[2].method,'openclaw.setup.verify');
});
test('a successful reply from a different model cannot mark the chosen model verified',async()=>{
 const client={status:'ready',request:async method=>method==='config.get'?config:method==='config.patch'?{}:{ok:true,modelRef:'different/model'}};
 await assert.rejects(applyAndVerifyModel(client,'provider/selected','',()=>{},signal()),/different model/);
});
test('a main-agent override is updated without changing other agents',async()=>{
 let patch;const client={status:'ready',request:async(method,params)=>{if(method==='config.get')return {hash:'a',config:{agents:{list:[{id:'main',name:'Mine',model:'old/model'},{id:'other',model:'keep/model'}]}}};if(method==='config.patch'){patch=JSON.parse(params.raw);return {}}return {ok:true,modelRef:'provider/new'}}};
 await applyAndVerifyModel(client,'provider/new','',()=>{},signal());assert.deepEqual(patch.agents.list,[{id:'main',name:'Mine',model:{primary:'provider/new',fallbacks:[]}},{id:'other',model:'keep/model'}]);
});
test('settings still being applied are retried before model access is accepted',async()=>{
 let probes=0;const client={status:'ready',request:async method=>method==='config.get'?config:method==='config.patch'?{}:++probes<3?{ok:false,status:'unavailable'}:{ok:true,modelRef:'p/m'}};
 await applyAndVerifyModel(client,'p/m','',()=>{},signal(),async()=>{});assert.equal(probes,3);
});
test('a lost config acknowledgement is read back and is never blindly written twice',async()=>{
 let reads=0,writes=0;const client={status:'ready',request:async method=>{if(method==='config.get')return ++reads===1?config:{hash:'new',config:{agents:{defaults:{model:{primary:'p/m'}}}}};if(method==='config.patch'){writes++;throw Error('connection closed')}return {ok:true,modelRef:'p/m'}}};
 await applyAndVerifyModel(client,'p/m','',()=>{},signal());assert.equal(reads,2);assert.equal(writes,1);
});
test('rejected credentials give an actionable error and cannot pass verification',async()=>{
 const client={status:'ready',request:async method=>method==='config.get'?config:method==='config.patch'?{}:{ok:false,status:'auth'}};
 await assert.rejects(applyAndVerifyModel(client,'p/m','',()=>{},signal()),/rejected this login or API key/);
});
