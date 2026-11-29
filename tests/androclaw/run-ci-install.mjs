// Consumer installation and custom-provider onboarding on a fresh CI emulator, no preseeded runtime.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { APP, adb, waitDebugApp } from './android-webview.mjs';
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
mkdirSync('artifacts/qa', { recursive: true });
const record = { at: new Date().toISOString(), cleanInstall: true, provider: 'isolated local mock only', stages: [], checks: [], ok: false };
let page = await waitDebugApp();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const click = async label => {
  assert.equal(await page.evaluate(`(() => { const button = [...document.querySelectorAll('button')].find(item => !item.disabled && item.textContent.trim().startsWith(${JSON.stringify(label)})); if (!button) return false; button.click(); return true; })()`, true), true, `Available control: ${label}`);
};
const wait = async (name, expression, timeout = 120000) => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { if (await page.evaluate(expression)) return; } catch { /* Renderer setup/recreation. */ }
    await delay(750);
  }
  throw new Error(`Timed out: ${name}`);
};
const screenshot = name => writeFileSync(`artifacts/qa/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p']));
try {
  const initial = await page.evaluate('JSON.parse(OpenClaw.getSetupStatus())');
  assert.equal(!!initial.bootstrapInstalled, false, 'CI must exercise a fresh environment');
  assert.equal(!!initial.platformInstalled, false);
  await click('Set up AndroClaw');
  const deadline = Date.now() + 30 * 60 * 1000;
  let lastStage = '';
  while (Date.now() < deadline) {
    if (await page.evaluate('document.querySelectorAll(".provider-card").length >= 5')) break;
    const view = await page.evaluate(`(() => { const setup = JSON.parse(OpenClaw.getSetupState()); const run = JSON.parse(OpenClaw.getRunState()); return { bootstrap: setup.phase, phase: run.phase, stage: run.stage, failed: !!document.querySelector('.setup-prepare .error') }; })()`);
    const marker = JSON.stringify(view);
    if (marker !== lastStage) { record.stages.push(view); console.log('Installation stage:', marker); lastStage = marker; }
    assert.equal(view.failed, false, 'Consumer installation requires attention');
    await delay(2000);
  }
  await wait('provider catalog after genuine installation', 'document.querySelectorAll(".provider-card").length >= 5');
  const installed = await page.evaluate('JSON.parse(OpenClaw.getSetupStatus())');
  assert.equal(installed.bootstrapInstalled, true);
  assert.equal(installed.platformInstalled, true);
  record.checks.push('Clean consumer bootstrap and managed engine installation reach provider setup');
  screenshot('ci-installed-provider-picker');
  await wait('local provider connection', `![...document.querySelectorAll('button')].some(item => item.textContent.trim() === 'Retry local connection')`);
  await click('Custom server');
  await page.evaluate(`(() => {
    const set = (placeholder, value) => { const input = [...document.querySelectorAll('input')].find(item => item.placeholder === placeholder); if (!input) throw new Error('Missing custom-provider field'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); };
    set('http://192.168.1.20:11434/v1', 'http://127.0.0.1:18080/v1');
    set('For example, llama3.2', 'mock-exec');
    set('If your server requires one', 'mock-not-a-key');
  })()`, true);
  await click('Save and choose a model');
  await wait('model discovery', '!!document.querySelector(".model-option")');
  await click('mock-exec');
  await click('Use model and test');
  await wait('actual isolated model verification', `[...document.querySelectorAll('button')].some(item => item.textContent.includes('Continue with this model'))`);
  await click('Continue with this model');
  await wait('personalization', 'document.body.innerText.includes("Meet your assistant")');
  await click('Keep the defaults for now');
  await click('Open your assistant');
  await wait('operational conversation screen', 'document.querySelector(".conversation-title")?.innerText.includes("Connected")');
  assert.equal((await page.native('runtime')).value.state.phase, 'running');
  record.checks.push('Graphical custom provider discovery, live verification, personalization and automatic host startup');
  screenshot('ci-ready-assistant');
  record.ok = true;
  console.log(JSON.stringify({ ok: true, checks: record.checks }));
} finally {
  writeFileSync('artifacts/qa/ci-install.json', JSON.stringify(record, null, 2) + '\n');
  if (!record.ok) screenshot('ci-install-failure');
  page.close();
}
