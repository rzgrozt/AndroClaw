import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { releasesUrl, selectAppRelease, createReleaseReader } from '../../android/www/src/features/updates/updates.service.ts';
const release = (tag, extra = {}) => ({ tag, url: `${releasesUrl}/tag/${tag}`, preview: false, draft: false, hasApk: true, ...extra });
const select = (entries, current = '0.2', previews = false) => selectAppRelease({ releases: entries }, current, previews);

test('project releases compare numeric versions, normalize existing two-part versions and sort independently of publication order', () => {
  const entries = [release('v0.9'), release('v0.10.0'), release('v0.2.1')];
  assert.equal(select(entries).release.tag, 'v0.10.0');
  assert.equal(select(entries).status, 'available');
  assert.equal(select([release('v0.2.0')]).status, 'current');
  assert.equal(select([release('v0.1.2')]).status, 'current');
});
test('preview builds require explicit channel selection even if metadata claims stable', () => {
  const entries = [release('v0.3', { preview: true })];
  assert.equal(select(entries).status, 'no-release');
  assert.equal(select(entries, '0.2', true).status, 'available');
  assert.equal(select([release('v0.3.0-beta.1')]).status, 'no-release');
});
test('stable and prerelease precedence follows semantic version identifiers', () => {
  const entries = ['v1.0.0-beta.2', 'v1.0.0-beta.10', 'v1.0.0-rc.1'].map(tag => release(tag));
  assert.equal(select(entries, '0.2', true).release.tag, 'v1.0.0-rc.1');
  assert.equal(select([...entries, release('v1.0.0')], '1.0.0-rc.1', true).release.tag, 'v1.0.0');
  assert.equal(select([release('v1.0.0+build.4')], '1.0.0+build.2').status, 'current');
});
test('drafts, absent APKs, unrelated repositories and malformed metadata cannot advertise an update', () => {
  for (const entry of [release('v9.0', { draft: true }), release('v9.0', { hasApk: false }), release('v9.0', { url: 'https://github.com/AidanPark/openclaw-android/releases/tag/v9.0' }), release('v9.0', { url: `${releasesUrl}/tag/v9.0?redirect=other` }), release('v9.0', { preview: 'false' }), release('v09.0'), release('v1.0.0-beta.01'), release('v1.0\n'), release('v9999999999.0')]) {
    assert.equal(select([entry], '0.2', true).status, 'no-release');
  }
});
test('unknown installed versions are reported without claiming an available or current app', () => {
  assert.equal(select([release('v0.3')], 'UI fixture').status, 'unknown-version');
});
test('rate limits and malformed catalogs remain errors rather than false up-to-date results', () => {
  assert.throws(() => selectAppRelease({ error: 'rate_limit' }, '0.2', false), /limiting/);
  for (const value of [null, {}, { error: 'unavailable' }, { releases: 'no' }, { releases: Array(21).fill(release('v0.3')) }]) assert.throws(() => selectAppRelease(value, '0.2', false), /unavailable/);
});
test('view recreation shares one pending read; an explicit retry after settlement really reads again', async () => {
  let calls = 0, finish;
  const read = createReleaseReader(() => { calls++; return new Promise(resolve => { finish = resolve; }); });
  const a = read(), b = read();
  assert.equal(a, b); await Promise.resolve(); assert.equal(calls, 1);
  finish({ releases: [] }); await a;
  const next = read(); await Promise.resolve(); assert.equal(calls, 2);
  finish({ releases: [] }); await next;
});
test('failed release reads can be explicitly retried', async () => {
  let calls = 0;
  const read = createReleaseReader(async () => { if (++calls === 1) throw new Error('offline'); return { releases: [] }; });
  await assert.rejects(read(), /offline/);
  assert.deepEqual(await read(), { releases: [] });
});
test('signed runtime policy stays aligned with the admitted installer pair', () => {
  const policy = JSON.parse(readFileSync(new URL('../../android/app/src/main/assets/runtime-policy.json', import.meta.url)));
  const config = readFileSync(new URL('../../platforms/openclaw/config.env', import.meta.url), 'utf8');
  assert.equal(policy.schemaVersion, 1);
  assert.ok(config.includes(`PLATFORM_NPM_PACKAGE_VERSION="${policy.engine}"`));
  assert.ok(config.includes(`PLATFORM_NODE_VERSION="${policy.node}"`));
});
test('terminal update admission refuses before the legacy helper runs and preserves existing files', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'androclaw-update-policy-'));
  try {
    const prefix = path.join(directory, 'prefix'), log = path.join(directory, 'calls');
    mkdirSync(path.join(prefix, 'bin'), { recursive: true });
    writeFileSync(path.join(prefix, 'bin/oa-legacy'), `#!/bin/bash\nprintf '%s\\n' "$@" > "$GUARD_LOG"\n`);
    writeFileSync(path.join(directory, 'state'), 'preserved data');
    const guard = new URL('../../android/app/src/main/assets/oa-update-guard.sh', import.meta.url).pathname;
    const env = { ...process.env, PREFIX: prefix, GUARD_LOG: log };
    for (const command of ['--update', '--install']) {
      const result = spawnSync('bash', [guard, command], { env, encoding: 'utf8' });
      assert.equal(result.status, 78); assert.match(result.stderr, /runtime and data were not changed/);
      assert.throws(() => readFileSync(log));
      assert.equal(readFileSync(path.join(directory, 'state'), 'utf8'), 'preserved data');
    }
    execFileSync('bash', [guard, '--status', 'literal $(touch should-not-exist)'], { env });
    assert.equal(readFileSync(log, 'utf8'), '--status\nliteral $(touch should-not-exist)\n');
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
