// Real Chromium renderer crashes; the app UID, foreground service and Gateway must survive.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { APP, adb, waitDebugApp } from './android-webview.mjs';
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
let page = await waitDebugApp();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const record = { ok: false, checks: [] };
const pid = adb('shell', 'pidof', APP);
const forwarded = adb('forward', 'tcp:0', 'tcp:18789');
const health = async () => (await (await fetch(`http://127.0.0.1:${forwarded}/health`)).json()).ok;
const wait = async (label, check) => {
  const end = Date.now() + 60000;
  while (Date.now() < end) { if (await check()) return; await delay(300); }
  throw Error(`Timed out: ${label}`);
};
try {
  await wait('native Gateway startup', async () => (await page.native('runtime')).value.state.phase === 'running');
  const before = (await page.native('runtime')).value;
  assert.equal(before.state.phase, 'running');
  const selected = await page.evaluate('localStorage.getItem("androclaw.selectedSession")');
  page.crashRenderer(); page.close(); await delay(500); page = await waitDebugApp();
  await wait('foreground screen reconnect', () => page.evaluate('document.querySelector(".conversation-title")?.innerText.includes("Connected")'));
  assert.equal(adb('shell', 'pidof', APP), pid);
  assert.equal(await page.evaluate('localStorage.getItem("androclaw.selectedSession")'), selected);
  assert.equal((await page.native('runtime')).value.state.restarts, before.state.restarts);
  record.checks.push('Foreground renderer crash recreates the trusted screen, preserves the selected conversation, and does not restart the app or Gateway');
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP');
  await delay(500); page.crashRenderer(); page.close(); await delay(1200);
  assert.equal(adb('shell', 'pidof', APP), pid);
  assert.equal(await health(), true);
  record.checks.push('Screen-off renderer loss leaves the app process and real Gateway health intact');
  adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); adb('shell', 'wm', 'dismiss-keyguard');
  adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  page = await waitDebugApp();
  await wait('deferred screen recovery', () => page.evaluate('document.querySelector(".conversation-title")?.innerText.includes("Connected")'));
  assert.equal(adb('shell', 'pidof', APP), pid);
  assert.equal((await page.native('runtime')).value.state.restarts, before.state.restarts);
  record.checks.push('Returning recreates a renderer lost in the background without restarting the native host');
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) { record.error = error.message; throw error; }
finally {
  writeFileSync('artifacts/qa/renderer-recovery-qa.json', JSON.stringify(record, null, 2));
  page.close(); adb('forward', '--remove', `tcp:${forwarded}`);
}
