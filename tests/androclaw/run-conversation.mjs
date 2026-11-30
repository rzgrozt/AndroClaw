// Actual APK + actual local Gateway. Requires the isolated mock-model debug configuration.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { adb, waitDebugApp } from './android-webview.mjs';
import { connectDebugGateway } from './debug-gateway.mjs';

assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'Emulator-only fixture');
const directory = new URL('../../artifacts/qa/', import.meta.url);
mkdirSync(directory, { recursive: true });
const app = await waitDebugApp();
const gateway = await connectDebugGateway();
const record = { at: new Date().toISOString(), device: 'API 36 x86_64 emulator, non-root app', provider: 'local deterministic mock only', checks: [], ok: false };
const created = new Set();
record.approvalEvents = [];
const unsubscribe = gateway.on(event => {
  if (!['exec.approval.requested', 'exec.approval.resolved'].includes(event.event)) return;
  const payload = event.payload || {};
  record.approvalEvents.push({ event: event.event, at: Date.now(), decision: ['allow-once', 'allow-always', 'deny'].includes(payload.decision) ? payload.decision : null,
    remainingMs: typeof payload.expiresAtMs === 'number' ? payload.expiresAtMs - Date.now() : undefined });
});
const wait = async (name, predicate, timeout = 60000) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) { try { if (await predicate()) return; } catch { /* WebView may be replacing its execution context. */ } await new Promise(resolve => setTimeout(resolve, 300)); }
  throw new Error(`Timed out: ${name}`);
};
const click = selector => app.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
const button = (text, container = '.assistant-screen') => app.evaluate(`(()=>{const item=[...document.querySelectorAll(${JSON.stringify(container + ' button')})].find(item=>item.textContent.trim()===${JSON.stringify(text)});if(!item)throw Error('Missing message control');const menu=item.closest('.message-action-menu');if(menu&&!menu.open)menu.querySelector('summary').click();if(!item.getClientRects().length||item.disabled)throw Error('Message control must be visible and enabled');item.click()})()`, true);
const key = () => app.evaluate('localStorage.getItem("androclaw.selectedSession")');
const text = value => app.evaluate(`(() => {const input = document.querySelector('textarea[aria-label="Message your assistant"]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event('input', {bubbles:true})); })()`);
const exists = selector => app.evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
const active = () => exists('button[aria-label="Stop generation"]');
const approval = () => app.evaluate('!!document.querySelector(".assistant-screen .approval")');
const shot = name => writeFileSync(new URL(name, directory), execFileSync('adb', ['exec-out', 'screencap', '-p']));
const history = sessionKey => gateway.request('chat.history', { sessionKey, limit: 200 });
try {
  const config = (await gateway.request('config.get', {})).config;
  assert.equal(config.agents.defaults.model.primary, 'androclaw-custom/mock-exec');
  assert.equal(config.models.providers['androclaw-custom'].baseUrl, 'http://127.0.0.1:18080/v1');
  assert.deepEqual(config.agents.defaults.model.fallbacks, [], 'Never fall back to a personal provider');
  assert.equal((await (await fetch('http://127.0.0.1:18080/health')).json()).command, 'echo androclaw-fixture');
  await wait('Gateway UI ready', () => app.evaluate('document.querySelector(".conversation-title")?.innerText.includes("Connected")'));
  assert.equal(await app.evaluate('getComputedStyle(document.querySelector("input[type=file]")).display'), 'none');
  record.checks.push('native file input stays hidden');
  const before = await key();
  await click('button[aria-label="New conversation"]');
  await wait('new session', async () => await key() !== before);
  const original = await key();
  created.add(original);
  await wait('composer mounted', () => exists('textarea[aria-label="Message your assistant"]'));
  await text('AndroClaw guarded conversation fixture. Run the deterministic echo tool.');
  await wait('send enabled', () => app.evaluate(`!document.querySelector(${JSON.stringify('button[aria-label="Send message"]')})?.disabled`));
  await click('button[aria-label="Send message"]');
  await wait('contextual approval', approval);
  assert.equal(await active(), true);
  assert.ok(await app.evaluate('document.querySelector(".nav-badge")?.innerText === "1"'));
  record.checks.push('real tool run prompts inline and in the Activity badge');
  await wait('enabled approval decision', () => app.evaluate("[...document.querySelectorAll('.assistant-screen .approval button')].some(button=>button.textContent==='Allow once'&&!button.disabled)"));
  record.allowClickedAt = Date.now();
  await button('Allow once');
  await wait('actual tool result and final stream', () => app.evaluate('document.querySelector(".assistant-screen")?.innerText.includes("MOCK-FINAL: the tool returned: androclaw-fixture")'));
  await wait('finished run', async () => !await active());
  await wait('resolved approval removed', async () => !await approval());
  const saved = await history(original);
  assert.equal(saved.messages.filter(message => message.role === 'user').length, 1);
  assert.ok(saved.messages.some(message => message.role === 'toolResult' && JSON.stringify(message.content).includes('androclaw-fixture')));
  record.checks.push('Allow once executes the real echo command, streams final answer and persists without duplicate user messages');
  // chat.final can precede the engine's session-lock cleanup by a few frames.
  await new Promise(resolve => setTimeout(resolve, 800));
  await button('Regenerate');
  await wait('canonical retry branch', async () => await key() !== original);
  const fork = await key();
  created.add(fork);
  const roster = await gateway.request('sessions.list', { limit: 100 });
  assert.equal(roster.sessions.find(session => session.key === fork)?.permissionMode, 'guarded', 'A fork must retain command approval requirements');
  await wait('regenerated approval', approval);
  await button('Deny');
  await wait('denied run finishes', async () => !await active());
  assert.deepEqual((await history(original)).messages, saved.messages, 'Regenerate must preserve the original transcript');
  const regenerated = await history(fork);
  assert.equal(regenerated.messages.filter(message => message.role === 'user').length, 1);
  assert.ok(JSON.stringify(regenerated.messages).includes('Exec denied'), 'The tool result must report the denied execution');
  record.checks.push('Regenerate uses a separate canonical fork; Deny is respected; original transcript is unchanged');
  shot('conversation-regenerated.png');
  await click('button[aria-label="New conversation"]');
  await wait('another session', async () => await key() !== fork);
  created.add(await key());
  await text('AndroClaw stop-generation fixture.');
  await click('button[aria-label="Send message"]');
  await wait('run before stop', active);
  await click('button[aria-label="Stop generation"]');
  await wait('abort clears active state', async () => !await active());
  assert.ok(!(await history(await key())).inFlightRun);
  record.checks.push('Stop aborts the owned run and canonical history reports no in-flight run');
  await wait('new-conversation control ready', () => app.evaluate("!document.querySelector('[aria-label=\"New conversation\"]').disabled"));
  const beforeRecovery = await key();
  await click('button[aria-label="New conversation"]');
  await wait('recovery session created', async () => await key() !== beforeRecovery);
  const recovering = await key();
  created.add(recovering);
  await text('AndroClaw conversation recovery fixture. Run the deterministic echo tool.');
  await wait('recovery send enabled', () => app.evaluate("!document.querySelector('[aria-label=\"Send message\"]').disabled"));
  await click('button[aria-label="Send message"]');
  await wait('recovery pending approval', approval);
  await app.evaluate('location.reload()');
  await wait('reconnect restores pending approval', approval);
  await wait('reconnect restores Stop', active);
  assert.equal(await key(), recovering);
  assert.equal((await gateway.request('exec.approval.list', {})).length, 1);
  record.checks.push('WebView reload restores canonical history, pending approval and active Stop control');
  shot('conversation-approval-restored.png');
  await wait('recovered approval control enabled', () => app.evaluate("[...document.querySelectorAll('.assistant-screen .approval button')].some(button=>button.textContent==='Allow once'&&!button.disabled)"));
  record.allowClickedAt = Date.now();
  await button('Allow once');
  await wait('recovered tool result and final stream', () => app.evaluate('document.querySelector(".assistant-screen")?.innerText.includes("MOCK-FINAL: the tool returned: androclaw-fixture")'));
  await wait('recovered run finishes', async () => !await active());
  const recovered = await history(recovering);
  assert.equal(recovered.messages.filter(message=>message.role==='user').length, 1);
  assert.ok(recovered.messages.some(message=>message.role==='toolResult'&&JSON.stringify(message.content).includes('androclaw-fixture')));
  assert.equal((await gateway.request('exec.approval.list', {})).length, 0);
  record.checks.push('Restored approval executes the real echo command and persists one user turn without duplicates');

  const runtime = await app.native('runtime');
  assert.equal(runtime.value.state.phase, 'running');
  record.ok = true;
  console.log(JSON.stringify(record, null, 2));
} catch (error) {
  record.failure = { reason: error.message };
  try { record.failure.runtime = (await app.native('runtime')).value.state; } catch { record.failure.runtime = 'unavailable'; }
  try {
    const saved = await history(await key());
    const categories = ['SIGSYS', 'SIGKILL', 'EACCES', 'EPERM', 'ENOENT', 'timeout', 'denied', 'approval-timeout', 'approval-request-failed', 'approval-state-write-failed', 'approval_required', 'run-aborted', 'gateway-draining', 'spawn-failed', 'cwd', 'drift', 'linker', 'spawn', 'out of memory'];
    record.failure.history = { roles: saved.messages.map(m => m.role), inFlight: !!saved.inFlightRun,
      diagnostics: categories.filter(category => JSON.stringify(saved.messages).toLowerCase().includes(category.toLowerCase())) };
    record.failure.approvals = (await gateway.request('exec.approval.list')).length;

  } catch { record.failure.history = 'unavailable'; }
  try {
    if (gateway.hello.features.methods.includes('logs.tail')) {
      const tail = await gateway.request('logs.tail', { limit: 200, maxBytes: 60000 });
      const lines = (tail.lines || []).filter(line => /approval|sqlite|auth|scope|origin|pair|connect/i.test(line));
      record.failure.engineDiagnostics = [...new Set(lines.flatMap(line => line.match(/SQLITE_[A-Z_]+|EACCES|EPERM|ENOENT|exec\.approval\.[A-Za-z]+|approval[-_][a-z-]+|\bunauthorized\b|\binsufficient scope\b|\btimeout\b|\bdevice identity\b|\bpairing required\b|\bnot paired\b|\borigin not allowed\b|\bsignature invalid\b|\btoken mismatch\b|\brate limit\b|\bmissing scope\b/gi) || []))];
    }
  } catch { record.failure.engineDiagnostics = ['log-tail-unavailable']; }
  throw error;
} finally {
  for (const sessionKey of created) await gateway.request('chat.abort', { sessionKey }).catch(() => {});
  writeFileSync(new URL('conversation-qa.json', directory), JSON.stringify(record, null, 2) + '\n');
  unsubscribe(); app.close(); await gateway.close();
}
