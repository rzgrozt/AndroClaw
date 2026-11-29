// Real foreground-service QA on the isolated debug emulator, including recovery with the UI asleep.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const app = 'com.androclaw.android.debug';
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' }).trim();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const directory = process.argv[2] || '/tmp/androclaw-runtime-qa';
assert.ok(directory.startsWith('/tmp/androclaw-'), 'Use an explicit isolated QA output directory');
mkdirSync(directory, { recursive: true, mode: 0o700 });
const record = { startedAt: new Date().toISOString(), device: 'Android emulator', health: [], ok: false };
let healthPort, debugPort, socket;
let sequence = 0;
const waitFor = async (description, predicate, milliseconds = 120000) => {
  const deadline = Date.now() + milliseconds;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await delay(1000);
  }
  throw new Error(`Timed out: ${description}`);
};
const evaluate = expression => new Promise((resolve, reject) => {
  const id = ++sequence;
  const timer = setTimeout(() => reject(new Error('App bridge timed out')), 15000);
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id !== id) return;
    clearTimeout(timer);
    if (message.error || message.result.exceptionDetails) reject(new Error('App bridge evaluation failed'));
    else resolve(message.result.result.value);
  };
  socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
});
const runtime = async () => {
  const id = `runtime-qa-${sequence}`;
  const result = await evaluate(`new Promise(resolve => {
    const listener = event => { if (event.detail.id === ${JSON.stringify(id)}) {
      window.removeEventListener('native:assistant_result', listener); resolve(event.detail);
    }};
    window.addEventListener('native:assistant_result', listener);
    AndroClaw.request(${JSON.stringify(id)}, 'runtime', '{}');
  })`);
  assert.ok(!result.error, 'Native runtime query must succeed');
  return result.value;
};
const health = async () => {
  try {
    const response = await fetch(`http://127.0.0.1:${healthPort}/health`, { signal: AbortSignal.timeout(2000) });
    const data = await response.json();
    return response.ok && data.ok === true;
  } catch { return false; }
};
let appPid, uid;
const ownedGateways = () => {
  const rows = adb('shell', 'ps', '-U', uid, '-o', 'PID,PPID,ARGS').split('\n');
  return rows.flatMap(row => {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(row);
    if (!match || match[2] !== appPid || !/\bopenclaw-gateway\b/.test(match[3])) return [];
    let environment;
    try { environment = execFileSync('adb', ['exec-out', 'run-as', app, 'cat', `/proc/${match[1]}/environ`]); }
    catch { throw new Error('Could not verify the Gateway process owner'); }
    // Never print the environment, its random ownership token, or Gateway credentials.
    return environment.toString().split('\0').some(value => /^ANDROCLAW_RUNTIME_TOKEN=.+/.test(value)) ? [match[1]] : [];
  });
};
try {
  assert.match(adb('shell', 'id'), /uid=2000\(shell\)/, 'Run adb unroot before QA');
  assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'This destructive process fixture is emulator-only');
  uid = adb('shell', 'run-as', app, 'id', '-u');
  appPid = adb('shell', 'pidof', app);
  assert.match(appPid, /^\d+$/);
  debugPort = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${appPid}`);
  healthPort = adb('forward', 'tcp:0', 'tcp:18789');
  const tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const tab = tabs.find(item => item.url.split('#')[0] === 'https://appassets.androidplatform.net/www/index.html');
  assert.ok(tab, 'The real APK page must be visible before QA');
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  record.before = await runtime();
  assert.equal(record.before.enabled, true, 'Start the managed assistant before QA');
  assert.equal(record.before.state.phase, 'running');
  assert.equal(await health(), true);
  const initial = ownedGateways();
  assert.equal(initial.length, 1, 'Exactly one service-owned Gateway must exist');
  record.initialPid = initial[0];
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP');
  for (let sample = 0; sample < 3; sample++) {
    await delay(5000);
    const ok = await health();
    record.health.push({ stage: 'background-screen-off', at: new Date().toISOString(), ok });
    assert.equal(ok, true, 'Gateway must respond while the UI is backgrounded and the screen is off');
  }
  assert.deepEqual(ownedGateways(), initial);
  console.log('Background and screen-off health passed; terminating the verified owned Gateway.');
  adb('shell', 'run-as', app, 'kill', '-9', initial[0]);
  record.killedAt = new Date().toISOString();
  await waitFor('service recovery with screen off', async () => {
    const processes = ownedGateways();
    if (processes.length !== 1 || processes[0] === initial[0] || !await health()) return false;
    record.recoveredPid = processes[0];
    record.recoveredAt = new Date().toISOString();
    return true;
  });
  adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
  adb('shell', 'am', 'start', '-n', `${app}/com.openclaw.android.MainActivity`);
  await waitFor('native health after recovery', async () => {
    record.after = await runtime();
    return record.after.state.phase === 'running' && record.after.state.restarts > record.before.state.restarts;
  }, 15000);
  assert.equal(adb('shell', 'pidof', app), appPid, 'The Activity UI must not be needed to restart the process');
  record.ok = true;
  console.log(JSON.stringify({ ok: true, initialPid: record.initialPid, recoveredPid: record.recoveredPid,
    restarts: record.after.state.restarts, recoveryMs: Date.parse(record.recoveredAt) - Date.parse(record.killedAt) }));
} catch (error) {
  record.error = error instanceof Error ? error.message : 'Runtime QA failed';
  throw error;
} finally {
  record.finishedAt = new Date().toISOString();
  writeFileSync(`${directory}/runtime-recovery.json`, JSON.stringify(record, null, 2), { mode: 0o600 });
  socket?.close();
  adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
  adb('shell', 'am', 'start', '-n', `${app}/com.openclaw.android.MainActivity`);
  if (healthPort) adb('forward', '--remove', `tcp:${healthPort}`);
  if (debugPort) adb('forward', '--remove', `tcp:${debugPort}`);
}
