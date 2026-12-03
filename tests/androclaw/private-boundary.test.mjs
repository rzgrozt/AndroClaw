import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { androidBoundaryHelpers } from '../../platforms/openclaw/patches/android-private-boundary.mjs';
const state = '/data/user/0/com.androclaw.android.debug/files/home/.openclaw';
function fixture(options = {}) {
  const info = { dev: 12n, ino: 34n, uid: 10217, mode: 0o40700, isDirectory: () => true, isSymbolicLink: () => false, ...options.info };
  const fs = { statSync: () => ({ isFile: () => true }), realpathSync: { native: value => options.realpath?.(value) ?? value }, lstatSync: value => options.lstat?.(value, info) ?? info };
  const process = { env: { ANDROCLAW_ANDROID_APP: '1', ANDROID_ROOT: '/system', ANDROCLAW_PRIVATE_STATE: state, ...options.env }, getBuiltinModule: name => name === 'path' ? path : fs, getuid: () => options.uid ?? 10217 };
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
  assert.equal(fixture({ info: { mode: 0o40777 } }).boundary(state, { dev: 12n, ino: 34n, uid: 10217, mode: 0o40700, isDirectory: () => true, isSymbolicLink: () => false }), false);
});
test('namespace reads are preserved and denial fallback is app scoped', () => {
  assert.equal(fixture().namespace(() => '4026531836'), '4026531836');
  for (const code of ['ENOENT', 'EACCES', 'EPERM']) assert.equal(fixture().namespace(() => { throw Object.assign(new Error('denied'), { code }) }), 'android-app:10217');
  assert.throws(() => fixture().namespace(() => { throw Object.assign(new Error('io'), { code: 'EIO' }) }), /io/);
  assert.throws(() => fixture({ env: { ANDROCLAW_ANDROID_APP: '0' } }).namespace(() => { throw Object.assign(new Error('denied'), { code: 'EACCES' }) }), /denied/);
});

const staged = '/data/user/0/com.androclaw.android.debug/files/.androclaw-runtime-change/incoming/state';
const stagedEnv = { ANDROCLAW_PRIVATE_STATE: staged, OPENCLAW_STATE_DIR: staged, ANDROCLAW_RUNTIME_STAGE_ID: '12:34' };
test('migration boundary is limited to the exact private staged state and its current directory identity', () => {
  assert.equal(fixture({ env: stagedEnv }).boundary(staged), true);
  for (const env of [{ ...stagedEnv, ANDROCLAW_RUNTIME_STAGE_ID: '' }, { ...stagedEnv, ANDROCLAW_RUNTIME_STAGE_ID: '12:35' }, { ...stagedEnv, OPENCLAW_STATE_DIR: state }]) assert.equal(fixture({ env }).boundary(staged), false);
  assert.equal(fixture({ env: { ...stagedEnv, ANDROCLAW_PRIVATE_STATE: staged.replace('/incoming/', '/other/') } }).boundary(staged), false);
});
test('migration ancestry, real paths and owner permissions cannot be bypassed by a staged-looking name', () => {
  assert.equal(fixture({ env: stagedEnv, lstat: (value, info) => value.endsWith('/incoming') ? { ...info, mode: 0o40777 } : info }).boundary(staged), false);
  assert.equal(fixture({ env: stagedEnv, lstat: (value, info) => value.endsWith('/.androclaw-runtime-change') ? { ...info, uid: 10001 } : info }).boundary(staged), false);
  assert.equal(fixture({ env: stagedEnv, realpath: value => value === staged ? state : value }).boundary(state), false);
  assert.equal(fixture({ env: { ...stagedEnv, ANDROCLAW_PRIVATE_STATE: state }, realpath: value => value === state ? staged : value }).boundary(staged), false);
});

test('same-app private lookalikes do not widen the two admitted canonical state paths', () => {
  const other = state.replace('/files/home/', '/files/other/home/');
  assert.equal(fixture({ realpath: value => value === state ? other : value }).boundary(other), false);
  const otherStage = staged.replace('/files/', '/files/other/');
  assert.equal(fixture({ env: stagedEnv, realpath: value => value === staged ? otherStage : value }).boundary(otherStage), false);
});
