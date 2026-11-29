// Real app-UID/seccomp regression check. Requires an installed debug APK and a visible WebView.
// No root, executable overrides, fake native bridge, credentials, or production provider changes.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const app = 'com.androclaw.android.debug';
const installCheck = process.argv.slice(2).includes('--install-check');
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' }).trim();
const remote = '/data/local/tmp/androclaw-filesystem-fixture.cjs';
const destination = 'files/home/.androclaw-test';
const build = mkdtempSync(path.join(tmpdir(), 'androclaw-native-fixture-'));
let port;
let socket;
try {
  assert.match(adb('shell', 'id'), /uid=2000\(shell\)/, 'Run adb unroot before this test');
  assert.equal(adb('shell', 'getprop', 'ro.product.cpu.abi'), 'x86_64', 'This glibc adapter fixture targets x86_64');
  const runtimeHeaders = path.resolve(path.dirname(process.execPath), '../include/node');
  const headers = existsSync(path.join(runtimeHeaders, 'node_api.h')) ? runtimeHeaders : '/usr/include/node';
  execFileSync('cc', ['-shared', '-fPIC', `-I${headers}`, fileURLToPath(new URL('./fixtures/libc.c', import.meta.url)), '-o', path.join(build, 'libc.node')]);
  adb('push', path.join(build, 'libc.node'), `${remote}.node`);
  adb('push', fileURLToPath(new URL(installCheck ? './fixtures/install-check.cjs' : './fixtures/filesystem.cjs', import.meta.url)), remote);
  adb('shell', 'run-as', app, 'mkdir', '-p', destination);
  adb('shell', 'run-as', app, 'cp', remote, `${destination}/filesystem.cjs`);
  adb('shell', 'run-as', app, 'cp', `${remote}.node`, `${destination}/libc.node`);
  const pid = adb('shell', 'pidof', app);
  assert.match(pid, /^\d+$/, 'Launch the app first');
  port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab = tabs.find(item => item.url.split('#')[0] === 'https://appassets.androidplatform.net/www/index.html');
  assert.ok(tab, 'The test only runs against trusted APK content');
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let sequence = 0;
  const evaluate = expression => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => reject(new Error('Native probe response timed out')), 20000);
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      clearTimeout(timer);
      if (message.error || message.result.exceptionDetails) reject(new Error('Probe evaluation failed'));
      else resolve(message.result.result.value);
    };
    socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  for (const command of ['nodeVersion', 'selftestFilesystem']) {
    const callbackId = `native-fixture-${sequence}`;
    const result = await evaluate(`new Promise(resolve => {
      const listener = event => { if (event.detail.callbackId === ${JSON.stringify(callbackId)}) {
        window.removeEventListener('native:command_result', listener); resolve(event.detail);
      }};
      window.addEventListener('native:command_result', listener);
      OpenClaw.runProbeAsync(${JSON.stringify(callbackId)}, ${JSON.stringify(command)});
    })`);
    assert.equal(result.exitCode, 0, `${command}: ${result.stderr} ${result.stdout}`);
    if (command === 'selftestFilesystem') {
      const fixture = JSON.parse(result.stdout);
      assert.equal(fixture.ok, true);
      if (!installCheck) {
        assert.ok(fixture.tests.includes('readlink-ENOENT'));
        assert.ok(fixture.tests.includes('readlink-EINVAL'));
      }
      console.log(JSON.stringify({ command, ...fixture }));
    } else console.log(JSON.stringify({ command, version: result.stdout.trim() }));
  }
} finally {
  socket?.close();
  adb('shell', 'run-as', app, 'rm', '-f', `${destination}/filesystem.cjs`, `${destination}/libc.node`);
  adb('shell', 'run-as', app, 'rmdir', destination);
  adb('shell', 'rm', '-f', remote, `${remote}.node`);
  rmSync(build, { recursive: true, force: true });
  if (port) adb('forward', '--remove', `tcp:${port}`);
}
