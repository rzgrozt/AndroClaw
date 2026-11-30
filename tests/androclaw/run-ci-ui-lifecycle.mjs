// Broad lifecycle compatibility smoke on the GitHub-hosted isolated emulator.
// Reinstalls this exact debug APK; it does not claim production-signing or cross-version migration acceptance.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { adb, APP, waitDebugApp } from './android-webview.mjs';
import { connectDebugGateway } from './debug-gateway.mjs';
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
const record = { checks: [], uiReadyWallMs: [], recoveryWallMs: [], ok: false, boundary: 'Same-source debug APK reinstall, isolated local model; no release signing or cross-version migration claim' };
let page = await waitDebugApp();
let gateway;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function wait(description, predicate, timeout = 90000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { try { if (await predicate()) return; } catch { /* Reconnecting. */ } await delay(300); }
  throw new Error(`Timed out: ${description}`);
}
const selection = () => page.evaluate("localStorage.getItem('androclaw.selectedSession')");
const draft = 'Lifecycle UI acceptance: preserve this unsent text.';
let session;
async function launch() {
  const beganAt = performance.now();
  adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  page = await waitDebugApp();
  await wait('product shell mounted', () => page.evaluate("!!document.querySelector('[aria-label=\"Main navigation\"]')"));
  record.uiReadyWallMs.push(Math.round(performance.now() - beganAt));
  await wait('trusted UI and Gateway recovered', () => page.evaluate("document.querySelector('.conversation-title')?.innerText.includes('Connected')"));
  record.recoveryWallMs.push(Math.round(performance.now() - beganAt));
  assert.equal(await selection(), session);
  assert.equal(await page.evaluate("document.querySelector('[aria-label=\"Message your assistant\"]')?.value"), draft);
  assert.equal(await page.evaluate("localStorage.getItem('androclaw.onboarded')"), '1');
}
try {
  await page.evaluate("location.hash='#/assistant'");
  await wait('assistant active', () => page.evaluate("!!document.querySelector('[aria-label=\"New conversation\"]') && !document.querySelector('[aria-label=\"New conversation\"]').disabled"));
  const before = await selection();
  await page.evaluate("document.querySelector('[aria-label=\"New conversation\"]').click()", true);
  await wait('new canonical conversation selected', async () => !!(session = await selection()) && session !== before);
  await page.evaluate(`(()=>{const input=document.querySelector('[aria-label="Message your assistant"]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,${JSON.stringify(draft)});input.dispatchEvent(new Event('input',{bubbles:true}))})()`, true);
  await wait('draft persisted', () => page.evaluate(`localStorage.getItem('androclaw.drafts.v1')?.includes(${JSON.stringify(draft)})`));
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  await delay(600);
  page.close();
  await launch();
  record.checks.push('Background/foreground preserves the selected conversation and unsent input');
  page.close();
  adb('shell', 'am', 'force-stop', APP);
  await launch();
  record.checks.push('Android process recreation preserves onboarding, selection and bounded draft state; Gateway reconnects');
  page.close();
  const install = adb('install', '-r', 'artifacts/apk/app-debug.apk');
  assert.match(install, /Success/);
  await launch();
  gateway = await connectDebugGateway();
  const config = (await gateway.request('config.get')).config;
  assert.equal(config.agents.defaults.model.primary, 'androclaw-custom/mock-exec');
  assert.deepEqual(config.agents.defaults.model.fallbacks, []);
  assert.ok((await gateway.request('sessions.list', { limit: 100 })).sessions.some(item=>item.key===session));
  record.checks.push('Same-APK replacement retains canonical sessions, configured fixture model and unsent draft without onboarding reset');
  record.webViewJsHeap = await page.evaluate('(()=>{const m=performance.memory;return m?{usedBytes:m.usedJSHeapSize,totalBytes:m.totalJSHeapSize}:null})()');
  record.measurementBoundary = 'Recovery wall time includes adb/CDP polling and Gateway startup; JS heap is a browser estimate, not total Android/WebView process memory.';
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) { record.failure = error.message; throw error; }
finally {
  writeFileSync('artifacts/qa/ui-lifecycle.json', JSON.stringify(record, null, 2) + '\n');
  page?.close(); if (gateway) await gateway.close();
}
