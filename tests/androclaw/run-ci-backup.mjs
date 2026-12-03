// System pickers and real canonical state. Fresh GitHub-hosted emulator only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { APP, adb, waitDebugApp } from './android-webview.mjs';
import { connectDebugGateway } from './debug-gateway.mjs';
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
let page = await waitDebugApp(), gateway = await connectDebugGateway();
const record = { at: new Date().toISOString(), checks: [], phases: [], ok: false };
const password = 'AndroClaw CI backup passphrase';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function wait(name, predicate, timeout = 120000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await predicate()) return; await delay(500); }
  throw new Error(`Timed out: ${name}`);
}
async function click(label, scope = '') {
  assert.equal(await page.evaluate(`(() => {const b=[...document.querySelectorAll(${JSON.stringify(scope + ' button')})].find(b=>!b.disabled&&b.textContent.trim()===${JSON.stringify(label)});if(!b)return false;b.click();return true})()`, true), true, `Control: ${label}`);
}
async function field(selector, value) {
  await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`, true);
}
function nodes() {
  const xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
  return [...xml.matchAll(/<node\s[^>]+>/g)].map(([raw]) => ({ raw, text: /text="([^"]*)"/.exec(raw)?.[1] || '', desc: /content-desc="([^"]*)"/.exec(raw)?.[1] || '', bounds: /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(raw)?.slice(1).map(Number) }));
}
function tap(node) {
  assert.ok(node?.bounds, 'Visible Android picker control');
  const [x,y,xx,yy] = node.bounds;
  adb('shell', 'input', 'tap', String(Math.round((x+xx)/2)), String(Math.round((y+yy)/2)));
}
async function downloads() {
  let view;
  await wait('Android system picker', async () => { view = nodes(); return view.some(n=>/documentsui/.test(n.raw)); });
  const roots = view.find(n=>n.desc === 'Show roots');
  if (roots) { tap(roots); await delay(300); view = nodes(); }
  const root = view.find(n=>n.text === 'Downloads');
  if (root) tap(root);
  await delay(300);
}
async function connected() {
  await wait('Gateway reconnects', async () => { try { return !!await gateway.request('health'); } catch { return false; } });
}
async function openBackup() {
  await page.evaluate("location.hash='#/settings'");
  await wait('Settings', ()=>page.evaluate("!!document.querySelector('.setting-row')"));
  await page.evaluate("[...document.querySelectorAll('.setting-row')].find(b=>b.textContent.includes('Backup & restore')).click()", true);
  await wait('backup form', ()=>page.evaluate("!!document.querySelector('#backup-password')"));
}
async function importFile(name, secret) {
  await wait('backup form available', ()=>page.evaluate("!!document.querySelector('#backup-password') && !document.querySelector('#backup-password').disabled"));
  await click('Restore', '.backup-form');
  await field('#backup-password', secret);
  await page.evaluate("document.querySelector('.backup-form').requestSubmit()", true);
  await downloads();
  let file;
  await wait('saved backup visible', async ()=>{file=nodes().find(n=>n.text===name);return !!file;});
  tap(file); page.close(); page = await waitDebugApp();
}
async function outcome(expected) {
  let previous;
  await wait(`backup ${expected}`, async () => {
    const result = await page.native('backupStatus'); assert.equal(result.error, undefined);
    const s = result.value;
    assert.equal(JSON.stringify(s).includes(password), false, 'Passphrase never appears in status');
    if (s.phase !== previous) { record.phases.push(s.phase); previous = s.phase; }
    if (s.phase === 'error' && expected !== 'error') throw new Error(s.message);
    return !s.busy && s.phase === expected;
  }, 240000);
}
try {
  const config = (await gateway.request('config.get')).config;
  assert.equal(config.agents.defaults.model.primary, 'androclaw-custom/mock-exec');
  assert.deepEqual(config.agents.defaults.model.fallbacks, []);
  const initial = await gateway.request('sessions.list', { limit: 100 });
  let source, historyBefore;
  for (const session of initial.sessions) {
    const history = (await gateway.request('chat.history', { sessionKey: session.key, limit: 200 })).messages;
    if (history.some(message=>message.role==='user')) { source=session; historyBefore=history; break; }
  }
  assert.ok(source, 'Conversation integration must have created nonempty canonical history');
  const before = '# Identity\n\nBackup fixture before snapshot.\n';
  await gateway.request('agents.files.set', { agentId: 'main', name: 'SOUL.md', content: before });
  await openBackup();
  await field('#backup-password', password); await field('#backup-repeat', password);
  await page.evaluate("document.querySelector('.backup-form').requestSubmit()", true);
  await downloads();
  const filename = nodes().find(n=>/AndroClaw-.*\.androclaw$/.test(n.text))?.text;
  assert.ok(filename, 'System picker receives the encrypted backup filename');
  tap(nodes().find(n=>/^save$/i.test(n.text))); page.close(); page = await waitDebugApp();
  await outcome('complete');
  assert.equal(adb('exec-out','head','-c','8',`/sdcard/Download/${filename}`), 'ANDRBAK1');
  assert.equal(await page.evaluate("[...document.querySelectorAll('.backup-form input[type=password]')].length===2 && [...document.querySelectorAll('.backup-form input[type=password]')].every(e=>e.value==='')"), true);
  record.checks.push('System picker exports an encrypted file; completed form clears both passphrase fields');
  await wait('host resumes after export', async ()=>(await page.native('runtime')).value.state.phase==='running');
  await connected();
  const after = await gateway.request('sessions.create', { displayName: 'Created after backup', agentId: 'main', permissionMode: 'guarded', idempotencyKey: crypto.randomUUID() });
  await gateway.request('agents.files.set', { agentId: 'main', name: 'SOUL.md', content: 'Changed after backup' });
  const pidBefore = adb('shell','pidof','openclaw-gateway');
  await importFile(filename, 'Wrong backup passphrase'); await outcome('error');
  assert.equal(adb('shell','pidof','openclaw-gateway'), pidBefore);
  assert.equal((await gateway.request('agents.files.get',{agentId:'main',name:'SOUL.md'})).file.content, 'Changed after backup');
  record.checks.push('Wrong passphrase preserves canonical data and does not stop the owned Gateway');
  await importFile(filename, password); await outcome('ready'); await connected();
  assert.equal((await gateway.request('agents.files.get',{agentId:'main',name:'SOUL.md'})).file.content, 'Changed after backup');
  await connected();
  record.checks.push('Authenticated preview leaves current data intact until confirmation');
  await click('Keep current data'); await outcome('cancelled'); await connected();
  assert.equal((await gateway.request('agents.files.get',{agentId:'main',name:'SOUL.md'})).file.content, 'Changed after backup');
  record.checks.push('Cancelling a verified preview discards staging and preserves current data');
  await importFile(filename, password); await outcome('ready');
  writeFileSync('artifacts/qa/ci-backup-preview.png', execFileSync('adb',['exec-out','screencap','-p']));
  await gateway.close(); gateway = null;
  await click('Review replacement'); await click('Replace & restore', '[role=dialog]');
  await wait('restored UI reconnects', async ()=>{
    try { return await page.evaluate("location.hash==='#/assistant' && document.querySelector('.conversation-title')?.innerText.includes('Connected')"); }
    catch { page.close(); page = await waitDebugApp(); return false; }
  }, 240000);
  gateway = await connectDebugGateway();
  assert.equal((await gateway.request('agents.files.get',{agentId:'main',name:'SOUL.md'})).file.content, before);
  assert.deepEqual(preservedHistory((await gateway.request('chat.history',{sessionKey:source.key,limit:200})).messages), preservedHistory(historyBefore));
  assert.equal((await gateway.request('sessions.list',{limit:100})).sessions.some(s=>s.key===after.key), false);
  assert.equal((await page.native('runtime')).value.enabled, true);
  record.checks.push('Confirmed restore replaces canonical memory and session state, preserves history, and reconnects with fresh host authentication');
  record.ok = true;
  console.log(JSON.stringify({ ok:true, checks:record.checks }));
} finally {
  writeFileSync('artifacts/qa/ci-backup.json', JSON.stringify(record,null,2)+'\n');
  page.close(); await gateway?.close();
}
import { preservedHistory } from './history-preservation.mjs';
