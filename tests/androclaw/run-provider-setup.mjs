// Isolated emulator-only UI integration. Never reads or reuses personal credentials.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { adb, waitDebugApp, APP } from './android-webview.mjs';
assert.equal(adb('shell','getprop','ro.kernel.qemu'),'1');
const output='artifacts/qa';mkdirSync(output,{recursive:true});
let page=await waitDebugApp();const evidence={};
const wait=async(expression,message,timeout=45000)=>{const until=Date.now()+timeout;while(Date.now()<until){if(await page.evaluate(expression))return;await new Promise(r=>setTimeout(r,350))}throw Error(message)};
const click=async(text)=>{const result=await page.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>!b.disabled&&(b.textContent.trim().startsWith(${JSON.stringify(text)}) || b.querySelector('strong')?.textContent === ${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`,true);assert.ok(result,`Available button: ${text}`)};
const capture=name=>writeFileSync(`${output}/${name}.png`,execFileSync('adb',['exec-out','screencap','-p']));
try{
 assert.match(await page.evaluate('OpenClaw.getAppInfo()'),/0\.1\.1/);
 await page.evaluate(`localStorage.removeItem('androclaw.onboarded');localStorage.removeItem('androclaw.provider-login.v1');localStorage.setItem('androclaw.theme','light');setTimeout(()=>location.reload(),50);true`);page.close();await new Promise(r=>setTimeout(r,500));page=await waitDebugApp();
 await wait(`document.querySelectorAll('.provider-card').length>=5`,'Provider catalog did not load');capture('provider-picker-light');evidence.providerPicker=true;
 await page.evaluate(`(()=>{const original=WebSocket.prototype.send;window.__providerQA={requests:[],responses:[]};WebSocket.prototype.send=function(raw){const req=JSON.parse(raw);if(['models.authLogin','wizard.next','wizard.cancel'].includes(req.method)){window.__providerQA.requests.push({method:req.method,closeInput:req.params?.closeInput});const id=req.id;const listener=event=>{const frame=JSON.parse(event.data);if(frame.id!==id)return;this.removeEventListener('message',listener);window.__providerQA.responses.push({method:req.method,ok:frame.ok,done:frame.payload?.done,status:frame.payload?.status,stepType:frame.payload?.step?.type,hasCode:!!frame.payload?.step?.deviceCode,hasUrl:!!frame.payload?.step?.externalUrl})};this.addEventListener('message',listener)}return original.call(this,raw)}})()`);
 await click('OpenAI');await click('API key');assert.equal(await page.evaluate(`!!document.querySelector('input[type=password]')`),true);await click('ChatGPT account');
 await page.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Continue with ChatGPT'));b.click();b.click()})()`,true);
 await wait(`window.__providerQA.responses.some(r=>r.method==='wizard.next')`,'Login never requested its first wizard step',65000);
 let wire=await page.evaluate('window.__providerQA');assert.equal(wire.requests.filter(r=>r.method==='models.authLogin').length,1);assert.ok(wire.requests.some(r=>r.method==='wizard.next'));evidence.loginAdmissionAndFirstStep=true;evidence.doubleTapGuard=true;
 await wait(`!!document.querySelector('.auth-progress') || !!document.querySelector('.sign-in-flow .error')`,'Sign-in has no visible state');
 const link=await page.evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Open sign-in page'))`);
 if(link){await click('Open sign-in page');await new Promise(r=>setTimeout(r,700));const top=adb('shell','dumpsys','activity','activities');assert.ok(/(?:mResumedActivity:|topResumedActivity=).*?(?:chrome|browser)/i.test(top),'External browser did not open');evidence.browserHandoff=true;adb('shell','am','start','-n',`${APP}/com.openclaw.android.MainActivity`);await new Promise(r=>setTimeout(r,500));}
 if(await page.evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Cancel sign-in')`)){await click('Cancel sign-in');await wait(`!document.querySelector('.auth-progress')`,'Cancel did not settle');evidence.cancellation=true;}
 wire=await page.evaluate('window.__providerQA');evidence.loginWire=wire;
 await click('Change');await click('Custom server');
 await page.evaluate(`(()=>{const set=(placeholder,value)=>{const input=[...document.querySelectorAll('input')].find(e=>e.placeholder===placeholder);const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}))};set('http://192.168.1.20:11434/v1','http://127.0.0.1:18080/v1');set('For example, llama3.2','mock-exec');set('If your server requires one','mock-not-a-key')})()`,true);
 await click('Save and choose a model');await wait(`!!document.querySelector('.model-option')`,'Models were not discovered',65000);await click('mock-exec');capture('provider-model-selection');
 await click('Use model and test');await wait(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Continue with this model')) || !!document.querySelector('.provider-setup .error')`,'Model verification did not finish',120000);
 const error=await page.evaluate(`document.querySelector('.provider-setup .error')?.innerText || ''`);assert.equal(error,'',`Model verification failed: ${error}`);evidence.liveModelVerification=true;capture('provider-verified-light');
 await page.evaluate(`document.querySelector('.manual-model').open=true`);await page.evaluate(`(()=>{const input=document.querySelector('.manual-model input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'different-model');input.dispatchEvent(new Event('input',{bubbles:true}))})()`,true);
 assert.equal(await page.evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Continue with this model'))`),false);evidence.changedModelInvalidatesVerification=true;
 // Restore and verify the original fixture route before completing consumer onboarding.
 await page.evaluate(`(()=>{const input=document.querySelector('.manual-model input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'');input.dispatchEvent(new Event('input',{bubbles:true}))})()`,true);await click('Use model and test');await wait(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Continue with this model'))`,'Retest did not complete',120000);
 await click('Continue with this model');await wait(`document.body.innerText.includes('Meet your assistant')`,'Personalization was not reached');await click('Keep the defaults for now');await click('Open your assistant');await wait(`!!document.querySelector('[aria-label="Main navigation"]')`,'Assistant was not reached');evidence.onboardingComplete=true;
 evidence.ok=true;console.log(JSON.stringify(evidence));writeFileSync(`${output}/provider-setup-qa.json`,JSON.stringify(evidence,null,2));
}catch(error){evidence.ok=false;evidence.error=error.message;writeFileSync(`${output}/provider-setup-qa.json`,JSON.stringify(evidence,null,2));throw error}finally{page.close()}
