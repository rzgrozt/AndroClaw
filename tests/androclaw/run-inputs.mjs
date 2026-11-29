// Real Android document picker and APK composer against an explicitly isolated mock provider.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { adb, waitDebugApp } from './android-webview.mjs';
import { connectDebugGateway } from './debug-gateway.mjs';

assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'Emulator-only fixture');
const directory = new URL('../../artifacts/qa/', import.meta.url);
mkdirSync(directory, { recursive: true });
const oversized = new URL('oversized-input.bin', directory);
const png = new URL('AndroClaw-image.png', directory);
writeFileSync(oversized, Buffer.alloc(9 * 1024 * 1024));
writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAqElEQVR4nO3ZwQkCQRAF0ZrKzCg0BYPwZBgmsIYmeDKCjWEQGQv2nZtPQ18a/ni9P8y43J5T89v9/NN8iZM4iZM4iZM4iZM4iZM4iZM4iZM4iRun6+Ov/vttMj9/AYmTOImTOImTOImTOImTOImTOImTuHH0A4tJnMRJnMRJnMRJnMRJnMRJnMRJnMSNox9YTOIkTuIkTuIkTuIkTuIkTuIkTuJcvcC3dhYAGpVBlAsaAAAAAElFTkSuQmCC', 'base64'));
adb('push', new URL('./fixtures/attachment.txt', import.meta.url).pathname, '/sdcard/Download/AndroClaw-fixture.txt');
adb('push', oversized.pathname, '/sdcard/Download/AndroClaw-oversized.bin');
adb('push', png.pathname, '/sdcard/Download/AndroClaw-image.png');
const app = await waitDebugApp();
const gateway = await connectDebugGateway();
const record = { at: new Date().toISOString(), device: 'API 36 x86_64 emulator, non-root app', checks: [], voice: '', ok: false };
const created = new Set();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (name, predicate, timeout = 20000) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) { try { if (await predicate()) return; } catch { /* Activity / WebView transition. */ } await delay(300); }
  throw new Error(`Timed out: ${name}`);
};
const click = selector => app.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
const key = () => app.evaluate('localStorage.getItem("androclaw.selectedSession")');
const value = () => app.evaluate('document.querySelector(".composer textarea")?.value');
const text = message => app.evaluate(`(() => {const input = document.querySelector('.composer textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, ${JSON.stringify(message)}); input.dispatchEvent(new Event('input', {bubbles:true})); })()`);
const names = () => app.evaluate('[...document.querySelectorAll(".attachment-list b")].map(item => item.innerText)');
const shot = async name => { await delay(300); writeFileSync(new URL(name, directory), execFileSync('adb', ['exec-out', 'screencap', '-p'])); };
function nodeBounds(xml, name) {
  const node = [...xml.matchAll(/<node\s[^>]+>/g)].map(item => item[0]).find(item => item.includes(`text="${name}"`) || item.includes(`content-desc="${name}"`));
  const bounds = node && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
  return bounds && [(Number(bounds[1]) + Number(bounds[3])) / 2, (Number(bounds[2]) + Number(bounds[4])) / 2].map(Math.round);
}
const hierarchy = () => adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
const tap = bounds => adb('shell', 'input', 'tap', ...bounds.map(String));
async function pick(name) {
  await click('button[aria-label="Attach files or photos"]');
  let xml;
  await wait('Android file picker', () => { xml = hierarchy(); return /(?:com.android|com.google.android).documentsui/.test(xml); });
  if (!nodeBounds(xml, name)) {
    const roots = nodeBounds(xml, 'Show roots');
    if (roots) { tap(roots); await delay(350); xml = hierarchy(); }
    const downloads = nodeBounds(xml, 'Downloads');
    assert.ok(downloads, 'Android Downloads root must be available'); tap(downloads);
  }
  await wait('fixture file visible', () => { xml = hierarchy(); return !!nodeBounds(xml, name); });
  tap(nodeBounds(xml, name));
}
async function choose(label) {
  await click('button[aria-label="Conversation history"]');
  await wait('conversation label', () => app.evaluate(`[...document.querySelectorAll('.session-list button')].some(item => item.textContent.includes(${JSON.stringify(label)}))`));
  await app.evaluate(`[...document.querySelectorAll('.session-list button')].find(item => item.textContent.includes(${JSON.stringify(label)})).click()`, true);
}
async function rename(label) {
  await click('button[aria-label="Conversation history"]');
  await app.evaluate(`[...document.querySelectorAll('.history-sheet button')].find(item => item.textContent === 'Rename conversation').click()`, true);
  await app.evaluate(`(() => { const input = document.querySelector('.history-sheet form input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(label)}); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await click('.history-sheet form button[type=submit]');
  await wait('renamed conversation', () => app.evaluate(`document.querySelector('.conversation-title')?.innerText.includes(${JSON.stringify(label)})`));
  await click('button[aria-label="Close history"]');
}
try {
  const config = (await gateway.request('config.get', {})).config;
  assert.equal(config.agents.defaults.model.primary, 'androclaw-custom/mock-exec');
  assert.equal(config.models.providers['androclaw-custom'].baseUrl, 'http://127.0.0.1:18080/v1');
  assert.deepEqual(config.agents.defaults.model.fallbacks, []);
  await click('button[aria-label="New conversation"]');
  await delay(500);
  const a = await key();
  created.add(a);
  const labelA = `Input fixture A ${Date.now()}`;
  await rename(labelA);
  await pick('AndroClaw-fixture.txt');
  await wait('selected document draft', async () => (await names()).includes('AndroClaw-fixture.txt'));
  record.checks.push('Android content picker imports the selected document into the real composer');
  await click('button[aria-label="Remove AndroClaw-fixture.txt"]');
  await wait('attachment removed', async () => !(await names()).length);
  record.checks.push('removing a selected attachment removes it from the outgoing draft');
  await pick('AndroClaw-fixture.txt');
  await wait('document reselected', async () => (await names()).length === 1);
  await text('Draft A stays with its document.');
  await click('button[aria-label="New conversation"]');
  await wait('second draft session', async () => await key() !== a);
  const b = await key();
  created.add(b);
  const labelB = `Input fixture B ${Date.now()}`;
  await rename(labelB);
  await text('Draft B stays separate.');
  await choose(labelA);
  await wait('first draft restored', async () => await value() === 'Draft A stays with its document.');
  assert.deepEqual(await names(), ['AndroClaw-fixture.txt']);
  await choose(labelB);
  await wait('second draft restored', async () => await value() === 'Draft B stays separate.');
  assert.deepEqual(await names(), []);
  record.checks.push('switching sessions preserves independent text and attachment drafts');
  await pick('AndroClaw-image.png');
  await wait('image preview', () => app.evaluate('document.querySelector(".attachment-list img")?.src.startsWith("data:image/png;base64,") && document.querySelector(".attachment-list img").naturalWidth > 0'));
  await shot('input-image-preview.png');
  record.checks.push('Android-selected PNG produces a local image preview');
  const countBefore = adb('shell', 'run-as', 'com.androclaw.android.debug', 'find', 'cache/message-attachments', '-type', 'f').split('\n').filter(Boolean).length;
  await pick('AndroClaw-oversized.bin');
  await wait('oversize rejection', () => app.evaluate('document.querySelector(".assistant-screen")?.innerText.includes("each below 8 MB")'));
  assert.equal(adb('shell', 'run-as', 'com.androclaw.android.debug', 'find', 'cache/message-attachments', '-type', 'f').split('\n').filter(Boolean).length, countBefore);
  assert.deepEqual(await names(), ['AndroClaw-image.png']);
  assert.equal(await value(), 'Draft B stays separate.');
  record.checks.push('9 MB provider stream is rejected, partial cache is deleted, and existing draft survives');
  await click('button[aria-label="Dictate a message"]');
  await delay(700);
  const unavailable = await app.evaluate('document.querySelector(".assistant-screen")?.innerText.includes("No Android speech recognition app is available")');
  if (unavailable) record.voice = 'No speech recognizer on this emulator: truthful unavailable message verified; recognition needs a supported device/service.';
  else { adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await delay(400); record.voice = 'Native recognizer launched and cancelled; actual audio recognition requires hardware/service QA.'; }
  assert.equal(await value(), 'Draft B stays separate.');
  assert.deepEqual(await names(), ['AndroClaw-image.png']);
  record.checks.push('dictation cancellation/unavailability preserves the unsent draft and never sends it');
  await app.evaluate(`document.querySelector('button[aria-label="Settings"]').click()`, true);
  await wait('voice settings entry', () => app.evaluate("[...document.querySelectorAll('[data-destination=settings] .setting-row')].some(button=>button.textContent.includes('Voice input'))"));
  await app.evaluate("[...document.querySelectorAll('[data-destination=settings] .setting-row')].find(button=>button.textContent.includes('Voice input')).click()", true);
  await wait('voice preference loaded', () => app.evaluate('!!document.querySelector(\'button[aria-label="Prefer offline dictation"]\')'));
  const before = (await app.native('runtime')).value.preferOfflineVoice;
  await click('button[aria-label="Prefer offline dictation"]');
  await wait('native preference saved', async () => (await app.native('runtime')).value.preferOfflineVoice === !before);
  await click('button[aria-label="Prefer offline dictation"]');
  await wait('native preference restored', async () => (await app.native('runtime')).value.preferOfflineVoice === before);
  record.checks.push('voice preference UI persists the native offline preference');
  await app.evaluate(`[...document.querySelectorAll('.bottom-nav button')].find(item => item.textContent.includes('Assistant')).click()`, true);
  assert.equal((await gateway.request('chat.history', { sessionKey: b, limit: 20 })).messages.length, 0, 'Draft input actions must not send a message');
  await delay(3500); // Let the speech service's Android privacy toast finish before capturing UI evidence.
  await click('button[aria-label="Send message"]');
  await wait('image persisted by actual Gateway', async () => {
    const history = await gateway.request('chat.history', { sessionKey: b, limit: 20 });
    return history.messages.some(message => message.__openclaw?.media?.some(file => file.fileName === 'AndroClaw-image.png' && file.contentType === 'image/png'));
  });
  await wait('image visible in canonical history', () => app.evaluate('!!document.querySelector(".message-file")'));
  await shot('input-image-delivered.png');
  if (await app.evaluate('!!document.querySelector(\'button[aria-label="Stop generation"]\')')) await click('button[aria-label="Stop generation"]');
  record.checks.push('PNG is delivered through chat.send and persisted as image/png in canonical OpenClaw media; mock transport only, no real vision inference claimed');
  await choose(labelA);
  await wait('document draft restored for delivery', async () => (await names()).includes('AndroClaw-fixture.txt'));
  await text('');
  await click('button[aria-label="Send message"]');
  await wait('attachment-only message persisted', async () => {
    const history = await gateway.request('chat.history', { sessionKey: a, limit: 20 });
    return history.messages.some(message => message.role === 'user' && message.__openclaw?.media?.some(file => file.fileName === 'AndroClaw-fixture.txt'));
  });
  await wait('attachment-only message is not blank', () => app.evaluate('document.querySelector(".message-file")?.innerText.includes("AndroClaw-fixture.txt")'));
  if (await app.evaluate('!!document.querySelector(\'button[aria-label="Stop generation"]\')')) await click('button[aria-label="Stop generation"]');
  record.checks.push('attachment-only document message is delivered and its filename renders from canonical transcript metadata');
  record.ok = true;
  console.log(JSON.stringify(record, null, 2));
} finally {
  for (const sessionKey of created) await gateway.request('chat.abort', { sessionKey }).catch(() => {});
  writeFileSync(new URL('input-qa.json', directory), JSON.stringify(record, null, 2) + '\n');
  app.close(); await gateway.close();
}
