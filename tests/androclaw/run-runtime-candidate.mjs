// Real pinned Node/engine candidate on a GitHub Linux host. No Android or model inference.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { prepareCandidate, runCandidate } from '../../platforms/openclaw/runtime-candidate.mjs';
import { applyArchivePatch } from '../../platforms/openclaw/patches/androclaw-archive-patch.mjs';
assert.equal(process.env.GITHUB_ACTIONS, 'true');
const root = fs.mkdtempSync(path.join(tmpdir(), 'androclaw-runtime-candidate-'));
const record = { engine: '', node: '', stages: [], checks: [], ok: false };
const targets = ['usr/lib/node_modules/openclaw', 'home/.openclaw-android/node', 'home/.openclaw'];
const policy = JSON.parse(fs.readFileSync(new URL('../../android/app/src/main/assets/runtime-policy.json', import.meta.url)));
try {
  for (const target of targets) { fs.mkdirSync(path.join(root, target), { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(root, target, 'untouched'), target); }
  const result = await prepareCandidate(root, policy, {
    progress: event => { if (event.stage) { record.stages.push(event.stage); console.log(event.stage); } },
    adapt: async ({ engine, env, signal, run }) => {
      const script = new URL('../../platforms/openclaw/patches/openclaw-patch-hardlink.sh', import.meta.url).pathname;
      await runCandidate('bash', [script, engine], { env, signal });
      applyArchivePatch(engine);
      assert.equal(applyArchivePatch(engine, true).clean, true);
      await runCandidate('bash', [script, engine, '--check'], { env, signal });
      const output = await run([path.join(engine, 'openclaw.mjs'), '--version']);
      assert.ok(output.trim().split(/\s+/).includes(policy.engine));
    },
  });
  assert.equal(result.engine, policy.engine); assert.equal(result.node, policy.node);
  assert.ok(result.inventoryEntries > 10000);
  for (const target of targets) {
    assert.deepEqual(fs.readdirSync(path.join(root, target)), ['untouched']);
    assert.equal(fs.readFileSync(path.join(root, target, 'untouched'), 'utf8'), target);
  }
  record.engine = result.engine; record.node = result.node; record.inventoryEntries = result.inventoryEntries;
  record.checks.push('Official pinned Node archive and engine tarball pass their signed-policy digests');
  record.checks.push('Candidate Node runs, npm installs into an isolated prefix, and engine inventory bytes match');
  record.checks.push('Pinned compatibility adapters apply/check, and the CLI runs after candidate relocation');
  record.checks.push('All three current runtime and state trees retain their original entries and bytes');
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) {
  console.error(error.message);
  if (error.detail) console.error(JSON.stringify(error.detail).slice(-2000));
  process.exitCode = 1;
} finally {
  fs.mkdirSync('artifacts/qa', { recursive: true });
  fs.writeFileSync('artifacts/qa/host-runtime-candidate.json', JSON.stringify(record, null, 2) + '\n');
  fs.rmSync(root, { recursive: true, force: true });
}
