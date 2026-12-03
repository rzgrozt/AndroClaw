import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { pluginPaths, copyPluginDependencies, runtimePathMapper } from '../../platforms/openclaw/runtime-state.mjs';

test('plugin runtime paths require a protected mapping while source archive provenance stays metadata', () => {
  const config = { plugins: { load: { paths: ['/private/state/plugin'] }, installs: { fixture: { installPath: '/private/state/plugin', sourcePath: '/Downloads/source.tgz' } } } };
  const mapped = value => value.startsWith('/private/state/') ? value.replace('/private/state/', '/stage/state/') : null;
  const roots = pluginPaths(config, mapped);
  assert.equal(config.plugins.load.paths[0], '/stage/state/plugin');
  assert.equal(config.plugins.installs.fixture.installPath, '/stage/state/plugin');
  assert.equal(config.plugins.installs.fixture.sourcePath, '/Downloads/source.tgz');
  assert.equal(roots.length, 2);
  assert.throws(() => pluginPaths({ plugins: { load: { paths: ['/unprotected/code'] } } }, mapped), /outside/);
});
test('plugin dependencies preserve snapshots and retarget private links without changing original package bytes', () => {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'androclaw-state-plugin-'));
  try {
    const original = path.join(root, 'original'), stage = path.join(root, 'stage');
    fs.mkdirSync(original); fs.mkdirSync(stage);
    fs.mkdirSync(path.join(original, 'node_modules'));
    fs.writeFileSync(path.join(original, 'index.mjs'), 'original code');
    fs.writeFileSync(path.join(original, 'data.sqlite'), 'original database');
    fs.writeFileSync(path.join(original, 'data.sqlite-wal'), 'old sidecar');
    fs.writeFileSync(path.join(stage, 'data.sqlite'), 'canonical snapshot');
    fs.writeFileSync(path.join(original, 'node_modules/dependency.js'), 'dependency');
    fs.symlinkSync(path.join(original, 'node_modules/dependency.js'), path.join(original, 'node_modules/link'));
    const map = value => value === original || value.startsWith(original + '/') ? stage + value.slice(original.length) : null;
    const result = copyPluginDependencies([[original, stage]], [stage], map);
    assert.ok(result.entries > 0);
    assert.equal(fs.readFileSync(path.join(stage, 'data.sqlite'), 'utf8'), 'canonical snapshot');
    assert.equal(fs.existsSync(path.join(stage, 'data.sqlite-wal')), false);
    assert.equal(fs.readFileSync(path.join(stage, 'index.mjs'), 'utf8'), 'original code');
    assert.equal(fs.readlinkSync(path.join(stage, 'node_modules/link')), path.join(stage, 'node_modules/dependency.js'));
    assert.equal(fs.readFileSync(path.join(original, 'data.sqlite-wal'), 'utf8'), 'old sidecar');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('migration helpers and the canonical relocation adapter remain identical to the signed assets', () => {
  assert.deepEqual(fs.readFileSync(new URL('../../platforms/openclaw/runtime-state.mjs', import.meta.url)), fs.readFileSync(new URL('../../android/app/src/main/assets/runtime-compat/runtime-state.mjs', import.meta.url)));
  assert.deepEqual(fs.readFileSync(new URL('../../platforms/openclaw/backup-relocate.cjs', import.meta.url)), fs.readFileSync(new URL('../../android/app/src/main/assets/backup-relocate.cjs', import.meta.url)));
});

test('Android primary-user path aliases map to the same staging root without crossing users or packages', () => {
  const source = '/data/data/com.androclaw.android/files/home/.openclaw';
  const map = runtimePathMapper([[source, '/private/stage']]);
  assert.equal(map(source + '/agents/main'), '/private/stage/agents/main');
  assert.equal(map('/data/user/0/com.androclaw.android/files/home/.openclaw/agents/main'), '/private/stage/agents/main');
  assert.equal(map('/data/user/10/com.androclaw.android/files/home/.openclaw/agents/main'), null);
  assert.equal(map('/data/user/0/another.app/files/home/.openclaw/agents/main'), null);
});
