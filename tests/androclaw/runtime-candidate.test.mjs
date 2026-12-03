import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { validatePolicy, verifyBytes, downloadArtifact, verifyInventory, candidateEnvironment } from '../../platforms/openclaw/runtime-candidate.mjs';
const policy = JSON.parse(fs.readFileSync(new URL('../../android/app/src/main/assets/runtime-policy.json', import.meta.url)));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function fixture(action) {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'androclaw-candidate-test-'));
  return Promise.resolve().then(() => action(root)).finally(() => fs.rmSync(root, { recursive: true, force: true }));
}
test('the signed candidate policy requires an exact version pair and both supported artifact digests', () => {
  assert.equal(validatePolicy(policy), policy);
  for (const change of [{ schemaVersion: 2 }, { engine: 'latest' }, { node: '../24.21.0' }, { engineIntegrity: 'unknown' }, { nodeSha256: { x64: 'bad' } }]) assert.throws(() => validatePolicy({ ...policy, ...change }));
  const source = fs.readFileSync(new URL('../../post-setup.sh', import.meta.url), 'utf8');
  for (const [arch, value] of Object.entries(policy.nodeSha256)) assert.ok(source.includes(`node-v${policy.node}-linux-${arch}) _expected=${value}`));
});
test('artifact verification accepts the declared algorithm and refuses corrupted bytes or unknown digests', () => {
  const bytes = Buffer.from('isolated artifact');
  verifyBytes(bytes, digest(bytes));
  verifyBytes(bytes, 'sha512-' + createHash('sha512').update(bytes).digest('base64'));
  assert.throws(() => verifyBytes(Buffer.from('changed'), digest(bytes)), /digest mismatch/);
  assert.throws(() => verifyBytes(bytes, 'md5-not-approved'), /Unsupported/);
});
test('corrupt cached artifacts fail before download and leave current state untouched', () => fixture(async root => {
  const file = path.join(root, 'cached.tgz'), state = path.join(root, 'state');
  fs.writeFileSync(file, 'damaged'); fs.writeFileSync(state, 'current state');
  await assert.rejects(downloadArtifact('https://registry.npmjs.org/openclaw/-/openclaw-2026.10.2.tgz', file, digest(Buffer.from('expected'))), /digest mismatch/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'damaged');
  assert.equal(fs.readFileSync(state, 'utf8'), 'current state');
}));
test('artifact transport refuses unrelated hosts and authenticated URLs before making a request', () => fixture(async root => {
  for (const url of ['http://nodejs.org/file', 'https://example.com/file', 'https://user:secret@nodejs.org/file', 'https://nodejs.org:444/file', 'https://nodejs.org/file?redirect=other']) await assert.rejects(downloadArtifact(url, path.join(root, 'out'), digest(Buffer.from('bytes'))));
}));
test('downloaded bytes are authenticated before publication and failed bytes remain private partial data', () => fixture(async root => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(Buffer.from('received'), { headers: { 'content-length': '8' } });
    const file = path.join(root, 'artifact');
    await assert.rejects(downloadArtifact('https://nodejs.org/file', file, digest(Buffer.from('different'))), /digest mismatch/);
    assert.equal(fs.existsSync(file), false);
    assert.equal(fs.statSync(file + '.part').mode & 0o777, 0o600);
    await downloadArtifact('https://nodejs.org/file', file, digest(Buffer.from('received')));
    assert.equal(fs.readFileSync(file, 'utf8'), 'received');
    assert.equal(fs.existsSync(file + '.part'), false);
  } finally { globalThis.fetch = original; }
}));
test('inventory verification checks actual file bytes and size rather than only file presence', () => fixture(async root => {
  fs.mkdirSync(path.join(root, 'dist'));
  const target = path.join(root, 'dist/module.mjs'); fs.writeFileSync(target, 'export default 1;');
  const bytes = fs.readFileSync(target);
  const inventory = [{ path: 'dist/module.mjs', sha256: digest(bytes), size: bytes.length, mode: 0o644 }];
  fs.writeFileSync(path.join(root, 'dist/postinstall-content-inventory.json'), JSON.stringify(inventory));
  assert.equal(await verifyInventory(root), 1);
  fs.writeFileSync(target, 'export default 2;');
  await assert.rejects(verifyInventory(root), /inventory mismatch/);
}));
test('inventory traversal and symlink aliases are rejected before admitting files', () => fixture(async root => {
  fs.mkdirSync(path.join(root, 'dist'));
  const outside = path.join(root, 'outside'); fs.writeFileSync(outside, 'keep');
  const inventory = path.join(root, 'dist/postinstall-content-inventory.json');
  fs.writeFileSync(inventory, JSON.stringify([{ path: '../outside', sha256: digest(Buffer.from('keep')), size: 4 }]));
  await assert.rejects(verifyInventory(root));
  fs.symlinkSync(outside, path.join(root, 'dist/link'));
  fs.writeFileSync(inventory, JSON.stringify([{ path: 'dist/link', sha256: digest(Buffer.from('keep')), size: 4 }]));
  await assert.rejects(verifyInventory(root));
  assert.equal(fs.readFileSync(outside, 'utf8'), 'keep');
}));
test('candidate child processes get private configuration and retain only the operation cleanup token', () => {
  const env = candidateEnvironment({ PATH: '/usr/bin', OA_APP_RUN_TOKEN: 'isolated-fixture-token', OPENAI_API_KEY: 'fixture-not-a-key', npm_config_userconfig: '/personal/config', NODE_OPTIONS: '--import untrusted', GIT_SSH_COMMAND: 'untrusted' }, '/private/candidate-home', '/private/node/bin/node');
  assert.equal(env.HOME, '/private/candidate-home');
  assert.equal(env.OPENCLAW_STATE_DIR, '/private/candidate-home/.openclaw');
  assert.equal(env.OA_APP_RUN_TOKEN, 'isolated-fixture-token');
  assert.equal(env.OPENAI_API_KEY, undefined); assert.equal(env.GIT_SSH_COMMAND, undefined); assert.equal(env.NODE_OPTIONS, undefined);
  assert.equal(env.npm_config_userconfig, '/private/candidate-home/empty-npmrc');
  assert.ok(env.PATH.startsWith('/private/node/bin:'));
});
test('candidate and patch helpers in the signed assets exactly match their reviewed source', () => {
  for (const [source, asset] of [['../../platforms/openclaw/runtime-candidate.mjs', 'runtime-candidate.mjs'], ['../../platforms/openclaw/patches/openclaw-patch-hardlink.sh', 'openclaw-patch-hardlink.sh']]) assert.deepEqual(fs.readFileSync(new URL(source, import.meta.url)), fs.readFileSync(new URL('../../android/app/src/main/assets/runtime-compat/' + asset, import.meta.url)));
});
