import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applyArchivePatch, planArchivePatch } from '../../platforms/openclaw/patches/androclaw-archive-patch.mjs';
import { androidBoundaryHelpers } from '../../platforms/openclaw/patches/android-private-boundary.mjs';
import { archivePublicationFallback } from '../../platforms/openclaw/patches/archive-publication-fallback.mjs';

const require = createRequire(new URL('../../android/www/package.json', import.meta.url));
const { stageFileInDirectory } = await import(require.resolve('@openclaw/fs-safe/advanced'));
const modules = fileURLToPath(new URL('../../android/www/node_modules', import.meta.url));
const reference = fileURLToPath(new URL('./fixtures/engine-archive-2026.10.2', import.meta.url));
const publisher = 'dist/session-accessor.sqlite-archive-artifact-kIblIqSS.mjs';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function assertPrivateRetainedStages(fixture, validBytes) {
  const names = fs.readdirSync(fixture.directory).filter(name => name !== fixture.params.archiveName);
  for (const name of names) {
    assert.match(name, /^\.fs-safe-.*\.tmp$/);
    const file = path.join(fixture.directory, name);
    assert.equal(fs.lstatSync(file).isFile(), true);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.ok(validBytes.some(bytes => fs.readFileSync(file).equals(bytes)));
  }
}

function installation(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'androclaw-archive-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(reference, root, { recursive: true });
  fs.symlinkSync(modules, path.join(root, 'node_modules'), 'dir');
  return root;
}
function runtime(t, options = {}) {
  const root = installation(t);
  applyArchivePatch(root);
  const source = fs.readFileSync(path.join(root, publisher), 'utf8');
  const body = source.slice(source.indexOf('//#region'), source.indexOf('//#endregion'));
  const directory = path.join(root, 'archives'); fs.mkdirSync(directory, { mode: 0o700 });
  let staged = 0;
  const adapter = { ...fs, linkSync: options.link || (() => { throw Object.assign(Error('Android link denial fixture'), { code: 'EACCES' }); }) };
  const publish = vm.runInNewContext(`${androidBoundaryHelpers}\n${archivePublicationFallback}\n__androclawArchiveBoundary = () => fixtureAdmission;\n${body}\npublishEncodedSessionTranscriptArchive`, {
    fs: adapter, path, createHash, randomUUID, Buffer,
    hasErrnoCode: (error, code) => error?.code === code,
    syncDirectoryBestEffortSync: directory => { const fd = fs.openSync(directory, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } },
    fixtureAdmission: options.admitted !== false,
    __androclawStageArchiveFile: async parameters => {
      staged++;
      const stage = await stageFileInDirectory(parameters);
      return options.stage ? options.stage(stage) : stage;
    },
  });
  const bytes = Buffer.from('canonical archive fixture\n');
  return { directory, publish, staged: () => staged, params: { archiveDirectory: directory, archiveName: 'fixture.jsonl.deleted', bytes, sha256: hash(bytes) } };
}

test('pinned engine patch is complete, idempotent and syntactically valid in every caller', t => {
  const root = installation(t);
  assert.equal(applyArchivePatch(root, true).changed, 3);
  assert.equal(applyArchivePatch(root).targets, 3);
  assert.equal(applyArchivePatch(root).changed, 0);
  assert.equal(applyArchivePatch(root, true).clean, true);
  for (const plan of planArchivePatch(root)) execFileSync(process.execPath, ['--check', plan.file], { stdio: 'pipe' });
});

test('source drift refuses all edits before the first bundle is changed', t => {
  const root = installation(t);
  fs.appendFileSync(path.join(root, 'dist/session-cold-storage-worker-Be-n2wuH.mjs'), '\n// unknown drift\n');
  const before = fs.readFileSync(path.join(root, publisher), 'utf8');
  assert.throws(() => applyArchivePatch(root), /Unverified archive bundle/);
  assert.equal(fs.readFileSync(path.join(root, publisher), 'utf8'), before);
});

test('unknown engine versions are not admitted by this adaptation', t => {
  const root = installation(t);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'openclaw', version: '2026.11.10' }));
  assert.deepEqual(applyArchivePatch(root), { supported: false, targets: 0, changed: 0, clean: true });
});

test('archive admission requires the verified Android private state and rejects escaping paths', () => {
  const state = '/data/user/0/com.androclaw.android.debug/files/home/.openclaw';
  const info = { uid: 10217, mode: 0o40700, isDirectory: () => true, isSymbolicLink: () => false };
  function admission(options = {}) {
    const adapter = {
      statSync: () => ({ isFile: () => true }), lstatSync: () => ({ ...info, ...options.info }),
      realpathSync: { native: value => options.escape && value.endsWith('/escape') ? '/sdcard/outside' : value },
    };
    const process = { env: { ANDROCLAW_ANDROID_APP: '1', ANDROID_ROOT: '/system', ANDROCLAW_PRIVATE_STATE: state, ...options.env }, getuid: () => 10217, getBuiltinModule: name => name === 'fs' ? adapter : path };
    return vm.runInNewContext(`${androidBoundaryHelpers}\n${archivePublicationFallback}\n__androclawArchiveBoundary`, { process });
  }
  assert.equal(admission()(state + '/agents/main/sessions'), true);
  for (const directory of [state, '/sdcard/archive', state + '/../outside']) assert.equal(admission()(directory), false);
  assert.equal(admission({ escape: true })(state + '/escape'), false);
  assert.equal(admission({ env: { ANDROCLAW_ANDROID_APP: '0' } })(state + '/agents'), false);
  assert.equal(admission({ info: { mode: 0o40777 } })(state + '/agents'), false);
});

test('real fs-safe native no-replace publishes the exact archive after an Android link denial fixture', async t => {
  const fixture = runtime(t);
  const destination = await fixture.publish(fixture.params);
  assert.equal(fs.readFileSync(destination).toString(), fixture.params.bytes.toString());
  assert.equal(fs.statSync(destination).mode & 0o777, 0o600);
  assert.equal(fixture.staged(), 1);
  assert.deepEqual(fs.readdirSync(fixture.directory), ['fixture.jsonl.deleted']);
  assert.equal(await fixture.publish(fixture.params), destination); // Existing valid archive is an idempotent retry.
  assert.equal(fixture.staged(), 1);
});

test('ordinary hard-link success remains unchanged', async t => {
  const fixture = runtime(t, { link: fs.linkSync });
  await fixture.publish(fixture.params);
  assert.equal(fixture.staged(), 0);
});

test('denied publication outside the admitted app boundary never stages or copies', async t => {
  const fixture = runtime(t, { admitted: false });
  await assert.rejects(fixture.publish(fixture.params), { code: 'EACCES' });
  assert.equal(fixture.staged(), 0);
  assert.deepEqual(fs.readdirSync(fixture.directory), []);
});

test('non-EACCES failures are preserved without broad filesystem fallbacks', async t => {
  const fixture = runtime(t, { link: () => { throw Object.assign(Error('read-only fixture'), { code: 'EROFS' }); } });
  await assert.rejects(fixture.publish(fixture.params), { code: 'EROFS' });
  assert.equal(fixture.staged(), 0);
});

test('concurrent publishers with identical canonical bytes succeed without replacement', async t => {
  const fixture = runtime(t);
  const destinations = await Promise.all([fixture.publish(fixture.params), fixture.publish(fixture.params)]);
  assert.equal(destinations[0], destinations[1]);
  assert.equal(hash(fs.readFileSync(destinations[0])), fixture.params.sha256);
  assertPrivateRetainedStages(fixture, [fixture.params.bytes]);
});

test('a conflicting archive is never overwritten, even when two publishers race', async t => {
  const fixture = runtime(t);
  const other = Buffer.from('conflicting canonical bytes');
  const outcomes = await Promise.allSettled([
    fixture.publish(fixture.params),
    fixture.publish({ ...fixture.params, bytes: other, sha256: hash(other) }),
  ]);
  assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1);
  const actual = fs.readFileSync(path.join(fixture.directory, fixture.params.archiveName));
  assert.ok(actual.equals(fixture.params.bytes) || actual.equals(other));
  assertPrivateRetainedStages(fixture, [fixture.params.bytes, other]);
});

test('unsupported native no-replace fails closed and retains canonical input', async t => {
  const fixture = runtime(t, { stage: stage => ({
    receipt: stage.receipt,
    assertCurrent: stage.assertCurrent.bind(stage),
    cleanup: stage.cleanup.bind(stage),
    publish: async () => { throw Object.assign(Error('unsupported fixture'), { code: 'ENOSYS' }); },
  }) });
  await assert.rejects(fixture.publish(fixture.params), { code: 'ENOSYS' });
  assert.deepEqual(fs.readdirSync(fixture.directory), []);
  assert.equal(fixture.params.bytes.toString(), 'canonical archive fixture\n');
});

test('uncertain non-collision cleanup remains an error rather than a false archive success', async t => {
  const fixture = runtime(t, { stage: stage => ({
    receipt: stage.receipt,
    assertCurrent: stage.assertCurrent.bind(stage),
    cleanup: async () => { await stage.cleanup(); return { resources: 'closed', status: 'preserved' }; },
    publish: async () => { throw Object.assign(Error('uncertain fixture'), { code: 'EIO' }); },
  }) });
  await assert.rejects(fixture.publish(fixture.params), { code: 'EIO' });
  assert.equal(fs.existsSync(path.join(fixture.directory, fixture.params.archiveName)), false);
});

test('signed setup embeds every exact adapter and boundary helper', () => {
  const setup = fs.readFileSync(new URL('../../post-setup.sh', import.meta.url), 'utf8');
  assert.equal(setup, fs.readFileSync(new URL('../../android/app/src/main/assets/post-setup.sh', import.meta.url), 'utf8'));
  for (const [name, tag] of [['android-private-boundary.mjs', 'OA_ARCHIVE_BOUNDARY_MJS'], ['archive-publication-fallback.mjs', 'OA_ARCHIVE_FALLBACK_MJS'], ['androclaw-archive-patch.mjs', 'OA_ARCHIVE_PATCH_MJS'], ['openclaw-patch-hardlink.sh', 'OPENCLAW_HARDLINK_SH']]) {
    const start = setup.indexOf(`<< '${tag}'\n`) + `<< '${tag}'\n`.length;
    const end = setup.indexOf(`\n${tag}`, start);
    assert.ok(start >= tag.length && end > start);
    assert.equal(setup.slice(start, end) + '\n', fs.readFileSync(new URL(`../../platforms/openclaw/patches/${name}`, import.meta.url), 'utf8'));
    if (name.endsWith('.mjs')) {
      assert.equal(fs.readFileSync(new URL(`../../android/app/src/main/assets/runtime-compat/${name}`, import.meta.url), 'utf8'), fs.readFileSync(new URL(`../../platforms/openclaw/patches/${name}`, import.meta.url), 'utf8'));
    }
  }
});


test('setup repairs a refused package once, then fails closed instead of looping or starting it', () => {
  const setup = fs.readFileSync(new URL('../../post-setup.sh', import.meta.url), 'utf8');
  const start = setup.indexOf('_oa_full_patch_ok=true');
  const end = setup.indexOf('# Installed, patched and checked:', start);
  assert.ok(start >= 0 && end > start);
  const flow = setup.slice(start, end);
  for (const failures of [0, 1, 9]) {
    const harness = `set -eo pipefail
      attempts=0; installs=0; OPENCLAW_DIR=/fixture; PLATFORM_NPM_PACKAGE_VERSION=2026.10.2
      oa_run_hardlink_patch() { attempts=$((attempts + 1)); [ "$attempts" -gt ${failures} ]; }
      oa_openclaw_incomplete() { return 1; }
      oa_openclaw_remove() { :; }
      oa_openclaw_install() { installs=$((installs + 1)); }
      trap 'echo RESULT:$attempts:$installs' EXIT
      ${flow}`;
    if (failures < 2) {
      const output = execFileSync('bash', ['-c', harness], { encoding: 'utf8' });
      assert.match(output, failures ? /RESULT:2:1/ : /RESULT:1:0/);
    } else {
      assert.throws(() => execFileSync('bash', ['-c', harness], { encoding: 'utf8', stdio: 'pipe' }), error => error.status === 1 && /RESULT:2:1/.test(error.stdout));
    }
  }
});
