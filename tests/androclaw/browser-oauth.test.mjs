import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { androidBoundaryHelpers } from '../../platforms/openclaw/patches/android-private-boundary.mjs';
import { browserOAuthHelpers, applyBrowserOAuthPatch } from '../../platforms/openclaw/patches/android-browser-oauth.mjs';

const state = '/data/user/0/com.androclaw.android.debug/files/home/.openclaw';
const origin = { origin: 'https://appassets.androidplatform.net', isLocalClient: true, requestHost: '127.0.0.1:18789' };
function callback(options = {}) {
  const info = { uid: 10217, mode: 0o40700, isDirectory: () => true, isSymbolicLink: () => false, ...options.info };
  const filesystem = { statSync: () => ({ isFile: () => true }), realpathSync: { native: value => options.realpath?.(value) ?? value }, lstatSync: () => info };
  const process = { env: { ANDROCLAW_ANDROID_APP: '1', ANDROID_ROOT: '/system', ANDROCLAW_PRIVATE_STATE: state, ...options.env }, getBuiltinModule: () => filesystem, getuid: () => options.uid ?? 10217 };
  return vm.runInNewContext(androidBoundaryHelpers + browserOAuthHelpers + '; __androclawBrowserCallbackOrigin', { process });
}
test('only the canonical private Android APK origin gets the existing loopback callback', () => {
  const signal = new AbortController().signal;
  const resolved = callback()(origin, signal);
  assert.equal(resolved.origin, 'http://127.0.0.1:18789');
  assert.equal(resolved.signal, signal);
  for (const changed of [undefined, { ...origin, origin: 'https://example.com' }, { ...origin, origin: origin.origin + ':443' }, { ...origin, isLocalClient: false }, { ...origin, requestHost: 'localhost:18789' }, { ...origin, requestHost: '127.0.0.1:18800' }, { ...origin, requestHost: 'remote.example:18789' }]) assert.equal(callback()(changed, signal), undefined);
  assert.equal(callback()(origin, AbortSignal.abort()), undefined);
});
test('host execution, staging, unsafe ownership, aliases into public storage and missing Android markers fail closed', () => {
  for (const options of [
    { env: { ANDROCLAW_ANDROID_APP: '' } }, { env: { ANDROID_ROOT: '/other' } },
    { env: { ANDROCLAW_PRIVATE_STATE: state.replace('/home/.openclaw', '/.androclaw-runtime-change/incoming/state') } },
    { env: { ANDROCLAW_PRIVATE_STATE: '/tmp/home/.openclaw' } },
    { info: { mode: 0o40777 } }, { uid: 123 }, { info: { isSymbolicLink: () => true } },
    { realpath: () => '/sdcard/home/.openclaw' },
  ]) assert.equal(callback(options)(origin, new AbortController().signal), undefined);
});
const fixture = new URL('./fixtures/engine-archive-2026.10.2/', import.meta.url);
test('exact pinned source is patched idempotently; drift and wrong versions are refused without edits', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'androclaw-browser-oauth-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(fixture, root, { recursive: true });
  const file = path.join(root, 'dist/provider-browser-auth-WgSgTn1j.mjs');
  const original = fs.readFileSync(file, 'utf8');
  assert.equal(applyBrowserOAuthPatch(root, true).clean, false);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  assert.equal(applyBrowserOAuthPatch(root).changed, true);
  assert.equal(applyBrowserOAuthPatch(root, true).clean, true);
  assert.equal(applyBrowserOAuthPatch(root).changed, false);
  const patched = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, patched.replace('const CALLBACK_MAX_URL_BYTES = 8192;', 'const CALLBACK_MAX_URL_BYTES = 16384;'));
  const drift = fs.readFileSync(file, 'utf8');
  assert.throws(() => applyBrowserOAuthPatch(root));
  assert.equal(fs.readFileSync(file, 'utf8'), drift);
  fs.writeFileSync(file, original);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'openclaw', version: '2026.11.10' }));
  assert.throws(() => applyBrowserOAuthPatch(root));
  assert.equal(fs.readFileSync(file, 'utf8'), original);
});
test('APK and installer use the same signed callback adapter and hard-link installer', () => {
  const source = fs.readFileSync(new URL('../../platforms/openclaw/patches/android-browser-oauth.mjs', import.meta.url), 'utf8');
  assert.equal(fs.readFileSync(new URL('../../android/app/src/main/assets/runtime-compat/android-browser-oauth.mjs', import.meta.url), 'utf8'), source);
  const installer = fs.readFileSync(new URL('../../post-setup.sh', import.meta.url), 'utf8');
  const tag = 'OA_BROWSER_OAUTH_MJS';
  assert.equal(installer.split("<< '" + tag + "'\n")[1].split('\n' + tag)[0] + '\n', source);
});
