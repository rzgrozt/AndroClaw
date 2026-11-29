// Runs isolated SQLite migration fixtures through the real app-UID Node 24 adapter.
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { adb, APP, waitDebugApp } from './android-webview.mjs';
const directory = mkdtempSync(path.join(tmpdir(), 'androclaw-backup-fixture-'));
const remote = '/data/local/tmp/androclaw-backup-fixtures';
const destination = 'files/home/.androclaw-test';
let page;
try {
  assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'Migration fixtures are emulator-only');
  adb('shell', 'mkdir', '-p', remote);
  adb('shell', 'run-as', APP, 'mkdir', '-p', destination);
  writeFileSync(path.join(directory, 'filesystem.cjs'), readFileSync(new URL('./backup-relocate.test.cjs', import.meta.url), 'utf8').replace('../../android/app/src/main/assets/backup-relocate.cjs', './backup-relocate.cjs'));
  writeFileSync(path.join(directory, 'backup-relocate.cjs'), readFileSync(new URL('../../android/app/src/main/assets/backup-relocate.cjs', import.meta.url)));
  for (const file of ['filesystem.cjs', 'backup-relocate.cjs']) {
    adb('push', path.join(directory, file), `${remote}/${file}`);
    adb('shell', 'run-as', APP, 'cp', `${remote}/${file}`, `${destination}/${file}`);
  }
  page = await waitDebugApp();
  const probe = command => page.evaluate(`new Promise(resolve => {
    const callbackId = 'backup-fixture-' + crypto.randomUUID();
    const listener = event => { if (event.detail.callbackId === callbackId) {
      window.removeEventListener('native:command_result', listener); resolve(event.detail);
    }};
    window.addEventListener('native:command_result', listener);
    OpenClaw.runProbeAsync(callbackId, ${JSON.stringify(command)});
  })`);
  const version = await probe('nodeVersion');
  assert.equal(version.exitCode, 0);
  assert.match(version.stdout.trim(), /^v24\.21\.0$/);
  const result = await probe('selftestFilesystem');
  assert.equal(result.exitCode, 0, 'Android Node migration fixtures must exit successfully');
  assert.match(result.stdout, /^(?:#|ℹ) tests 5$/m);
  assert.match(result.stdout, /^(?:#|ℹ) pass 5$/m);
  assert.match(result.stdout, /^(?:#|ℹ) fail 0$/m);
  const record = { at: new Date().toISOString(), device: 'Android API 36 x86_64 emulator', app: APP, runtime: `Node ${version.stdout.trim()} (installed Android adapter)`, tests: 5, failures: 0, ok: true, scope: 'Isolated migration SQLite/metadata fixtures; no live engine state or transcript migration acceptance' };
  const output = new URL('../../docs/androclaw/evidence/2026-11-29-backup-relocation.json', import.meta.url);
  mkdirSync(path.dirname(output.pathname), { recursive: true });
  writeFileSync(output, JSON.stringify(record, null, 2) + '\n');
  console.log(JSON.stringify(record));
} finally {
  page?.close();
  for (const file of ['filesystem.cjs', 'backup-relocate.cjs']) adb('shell', 'run-as', APP, 'rm', '-f', `${destination}/${file}`);
  adb('shell', 'run-as', APP, 'rmdir', destination);
  adb('shell', 'rm', '-rf', remote);
  rmSync(directory, { recursive: true, force: true });
}
