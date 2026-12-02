#!/usr/bin/env node
// Reproducible expectations from the pinned official SDK, not the Kotlin implementation.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require=createRequire(resolve(root,'android/www/package.json'));
const sdk=await import(pathToFileURL(require.resolve('@openclaw/gateway-client/browser')));
const ed=await import(pathToFileURL(require.resolve('@noble/ed25519')));
const seed=Uint8Array.from(Buffer.from('9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60','hex'));
const publicKey=await ed.getPublicKeyAsync(seed);
const { createHash }=await import('node:crypto');
const deviceId=createHash('sha256').update(publicKey).digest('hex');
const scopes=['operator.admin','operator.read','operator.write','operator.approvals','operator.pairing'];
const auth=[];
for(const credentials of [{token:'fixture-token'},{password:'fixture-password'},{}]) {
 for(const stored of [null,{token:'fixture-device-token',scopes:['operator.read']}]) {
  for(const retry of [false,true]) {
   const lifecycle=new sdk.GatewayBrowserDeviceAuthLifecycle({loadIdentity:async()=>({deviceId,publicKey:Buffer.from(publicKey).toString('base64url'),sign:async text=>Buffer.from(await ed.signAsync(new TextEncoder().encode(text),seed)).toString('base64url')}),tokenStore:{load:()=>stored,store:()=>{},clear:()=>{}}});
   const client={id:'openclaw-control-ui',version:'0.2',platform:'android',mode:'webchat',deviceFamily:'Android'};
   const plan=await lifecycle.buildPlan({client,role:'operator',defaultScopes:scopes,...credentials,nonce:'fixture-nonce',challengeTs:1000,pendingDeviceTokenRetry:retry,trustedDeviceTokenRetry:true});
   auth.push({credentials,stored,retry,expected:{minProtocol:3,maxProtocol:4,client,role:'operator',scopes:plan.scopes,device:plan.device,auth:plan.auth??{},caps:['tool-events','approvals']}});
  }
 }
}
const sequences=[
 [{state:'delta',deltaText:'unbased'}],
 [{state:'delta',replace:true,deltaText:'Hello'},{state:'delta',deltaText:' world'},{state:'final'},{state:'delta',deltaText:'late'}],
 [{state:'delta',message:{role:'assistant',content:'A'}},{state:'delta',deltaText:'B'},{state:'delta',replace:true,deltaText:'C'}],
 [{state:'delta',message:{role:'assistant',content:[{type:'text',text:'A'},{type:'toolCall',name:'echo'}]}},{state:'delta',deltaText:'B'},{state:'delta',replace:true,deltaText:'C'}],
 [{state:'delta',message:{role:'assistant',content:'A'},agentId:'a'},{state:'delta',deltaText:'B',agentId:'b'}],
 [{state:'delta',message:{role:'assistant',content:'A'}},{state:'delta',deltaText:'B',sessionKey:'other'}],
 [{state:'delta',message:null},{state:'delta',deltaText:'B'}],
];
const streams=sequences.map(sequence=>{
 const projection=new sdk.GatewayChatStreamProjection();
 return sequence.map(p=>{
  const input={event:'chat',payload:{sessionKey:'fixture-session',runId:'fixture-run',...p}};
  return {input,expected:projection.project(structuredClone(input))};
 });
});
const output=resolve(root,'android/app/src/test/resources/compose/protocol-reference.json');
const text=JSON.stringify({sdk:'2026.11.10',seed:Buffer.from(seed).toString('hex'),auth,streams},null,2)+'\n';
if(process.argv.includes('--check')) {
 if(readFileSync(output,'utf8')!==text) throw new Error('Protocol reference differs from the pinned SDK');
} else {
 mkdirSync(dirname(output),{recursive:true});writeFileSync(output,text);
}
console.log(`Verified ${auth.length} auth plans and ${streams.reduce((n,s)=>n+s.length,0)} stream frames against the official SDK`);
