// Owner-bound credential removal via the actual Settings UI; mock provider only.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { adb, waitDebugApp } from './android-webview.mjs';
import { connectDebugGateway } from './debug-gateway.mjs';
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(adb('shell','getprop','ro.kernel.qemu'), '1');
const page = await waitDebugApp(), gateway = await connectDebugGateway();
const record = { at:new Date().toISOString(), checks:[], ok:false };
const wait = async predicate => {
  const end = Date.now()+60000;
  while(Date.now()<end) { if(await predicate()) return; await new Promise(r=>setTimeout(r,500)); }
  throw new Error('Provider credential removal did not settle');
};
const click = text => page.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>!b.disabled&&b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing provider control');b.click()})()`,true);
try {
  const before = (await gateway.request('config.get')).config;
  assert.equal(before.models.providers['androclaw-custom'].baseUrl,'http://127.0.0.1:18080/v1');
  assert.equal(before.agents.defaults.model.primary,'androclaw-custom/mock-exec');
  assert.equal(before.models.providers['androclaw-custom'].apiKey,'mock-not-a-key');
  await page.evaluate("location.hash='#/settings'");
  await wait(()=>page.evaluate("!![...document.querySelectorAll('.setting-row')].find(b=>b.textContent.includes('Models & providers'))"));
  await page.evaluate("[...document.querySelectorAll('.setting-row')].find(b=>b.textContent.includes('Models & providers')).click()",true);
  await wait(()=>page.evaluate("[...document.querySelectorAll('summary')].some(e=>e.textContent==='Manage saved connections')"));
  await page.evaluate("[...document.querySelectorAll('summary')].find(e=>e.textContent==='Manage saved connections').parentElement.open=true");
  await click('Remove Custom server credentials'); await click('Cancel');
  await wait(()=>page.evaluate("!document.querySelector('[role=alertdialog]') && !document.querySelector('[role=dialog]')"));
  assert.equal((await gateway.request('config.get')).config.models.providers['androclaw-custom'].apiKey,before.models.providers['androclaw-custom'].apiKey);
  record.checks.push('Cancelling removal preserves the saved key');
  await click('Remove Custom server credentials'); await click('Remove credentials');
  await wait(async()=>!(await gateway.request('config.get')).config.models.providers['androclaw-custom'].apiKey);
  const after = (await gateway.request('config.get')).config;
  assert.equal(after.models.providers['androclaw-custom'].baseUrl,before.models.providers['androclaw-custom'].baseUrl);
  assert.deepEqual(after.agents.defaults.model,before.agents.defaults.model);
  await wait(()=>page.evaluate("document.querySelector('.provider-setup')?.innerText.includes('Saved credentials removed')"));
  record.checks.push('Confirmed removal clears the selected provider key, preserves endpoint/model choices, and shows its actual result');
  record.ok=true; console.log(JSON.stringify(record));
} finally { writeFileSync('artifacts/qa/ci-provider-disconnect.json',JSON.stringify(record,null,2)+'\n'); page.close();await gateway.close(); }
