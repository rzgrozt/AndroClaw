import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { androidBoundaryHelpers } from '../../platforms/openclaw/patches/android-private-boundary.mjs';
const state = '/data/user/0/com.androclaw.android.debug/files/home/.openclaw';
function fixture(options = {}) {
  const info = { uid: 10217, mode: 0o40700, isDirectory: () => true, isSymbolicLink: () => false, ...options.info };
  const fs = { statSync: () => ({ isFile: () => true }), realpathSync: { native: value => options.realpath?.(value) ?? value }, lstatSync: () => info };
  const process = { env: { ANDROCLAW_ANDROID_APP: '1', ANDROID_ROOT: '/system', ANDROCLAW_PRIVATE_STATE: state, ...options.env }, getBuiltinModule: () => fs, getuid: () => options.uid ?? 10217 };
  return vm.runInNewContext(androidBoundaryHelpers + ';({ boundary:__androclawPrivateBoundary, namespace:__androclawPidNamespace })', { process });
}
test('accepts only the canonical owned private Android state boundary', () => {
  assert.equal(fixture().boundary(state), true);
  assert.equal(fixture().boundary(state + '/tmp'), false);
  assert.equal(fixture().boundary('/data/user/0'), false);
  assert.equal(fixture().boundary('/tmp'), false);
});
test('host, missing marker, different owner, symlink and unsafe permissions fail closed', () => {
  for (const options of [{ env: { ANDROID_ROOT: '/other' } }, { env: { ANDROCLAW_ANDROID_APP: '0' } }, { env: { ANDROCLAW_PRIVATE_STATE: '/tmp/state' } }, { uid: 10001 }, { info: { mode: 0o40770 } }, { info: { isSymbolicLink: () => true } }, { info: { isDirectory: () => false } }]) assert.equal(fixture(options).boundary(state), false);
});
test('a private-looking state symlink cannot admit a public canonical ancestor', () => {
  assert.equal(fixture({ realpath: value => value === state ? '/sdcard/unsafe-state' : value }).boundary('/sdcard/unsafe-state'), false);
});
test('injected upstream stat hooks cannot forge the real boundary permissions', () => {
  assert.equal(fixture({ info: { mode: 0o40777 } }).boundary(state, { uid: 10217, mode: 0o40700, isDirectory: () => true, isSymbolicLink: () => false }), false);
});
test('namespace reads are preserved and denial fallback is app scoped', () => {
  assert.equal(fixture().namespace(() => '4026531836'), '4026531836');
  for (const code of ['ENOENT', 'EACCES', 'EPERM']) assert.equal(fixture().namespace(() => { throw Object.assign(new Error('denied'), { code }) }), 'android-app:10217');
  assert.throws(() => fixture().namespace(() => { throw Object.assign(new Error('io'), { code: 'EIO' }) }), /io/);
  assert.throws(() => fixture({ env: { ANDROCLAW_ANDROID_APP: '0' } }).namespace(() => { throw Object.assign(new Error('denied'), { code: 'EACCES' }) }), /denied/);
});
