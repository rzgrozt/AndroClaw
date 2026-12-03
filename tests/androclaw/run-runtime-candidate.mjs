// Real pinned Node/engine candidate on a GitHub Linux host. No Android or model inference.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { prepareCandidate, runCandidate, candidateEnvironment } from '../../platforms/openclaw/runtime-candidate.mjs';
import { applyArchivePatch } from '../../platforms/openclaw/patches/androclaw-archive-patch.mjs';
import { migrateState, healthCheck, verifyInstalled } from '../../platforms/openclaw/runtime-state.mjs';
import { createHash } from 'node:crypto';
import { preservedHistory } from './history-preservation.mjs';
import { applyBrowserOAuthPatch } from '../../platforms/openclaw/patches/android-browser-oauth.mjs';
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
      assert.equal(applyBrowserOAuthPatch(engine).supported, true);
      assert.equal(applyBrowserOAuthPatch(engine, true).clean, true);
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
  const home = path.join(root, 'home'), state = path.join(home, '.openclaw'), workspace = path.join(home, 'custom-workspace');
  fs.mkdirSync(workspace, { mode: 0o700 }); fs.mkdirSync(path.join(home, 'tmp'), { mode: 0o700 });
  fs.writeFileSync(path.join(workspace, 'SOUL.md'), 'Canonical workspace must survive migration.\n');
  const plugin = path.join(state, 'extensions/fixture-stage'); fs.mkdirSync(plugin, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(plugin, 'package.json'), JSON.stringify({ name: 'androclaw-stage-fixture', version: '1.0.0', type: 'module', openclaw: { extensions: ['./index.mjs'] } }));
  fs.writeFileSync(path.join(plugin, 'openclaw.plugin.json'), JSON.stringify({ id: 'fixture-stage', configSchema: { type: 'object', properties: {}, additionalProperties: false } }));
  fs.writeFileSync(path.join(plugin, 'index.mjs'), "export default { id: 'fixture-stage', register() {} };\n");
  const dep = path.join(plugin, 'node_modules/fixture-dependency'); fs.mkdirSync(dep, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dep, 'index.js'), 'module.exports = "preserved dependency";\n');
  fs.symlinkSync(path.join(dep, 'index.js'), path.join(plugin, 'node_modules/dependency-link'));
  fs.writeFileSync(path.join(state, 'openclaw.json'), JSON.stringify({ gateway: { mode: 'local', auth: { mode: 'token', token: 'isolated-host-fixture-token' } }, agents: { defaults: { workspace } }, cron: { enabled: false }, plugins: { enabled: true, load: { paths: [plugin] }, entries: { 'fixture-stage': { enabled: false } } } }));
  const node = path.join(result.nodeRoot, 'bin/node'), env = candidateEnvironment(process.env, home, node);
  let session, history;
  await healthCheck(node, result.engineRoot, env, state, { verify: async call => {
    session = await call('sessions.create', { agentId: 'main', displayName: 'Migration fixture', permissionMode: 'guarded' });
    assert.ok(session.key);
    await call('chat.inject', { sessionKey: session.key, message: 'Canonical injected migration fixture.', label: 'host fixture' });
    history = (await call('chat.history', { sessionKey: session.key, limit: 100 })).messages;
    assert.ok(history.length > 0);
  } });
  const cli = args => runCandidate(node, [path.join(result.engineRoot, 'openclaw.mjs'), ...args], { env, cwd: home });
  const agents = JSON.parse(await cli(['agents', 'list', '--json']));
  const archive = path.join(root, '.androclaw-runtime-change/snapshot.tgz');
  await cli(['backup', 'create', '--output', archive, '--json']);
  await cli(['backup', 'verify', archive, '--json']);
  const extracted = path.join(root, '.androclaw-runtime-change/extracted');
  await cli(['backup', 'restore', archive, '--target', extracted, '--json']);
  const archiveRoot = path.join(extracted, fs.readdirSync(extracted)[0]);
  const manifest = JSON.parse(fs.readFileSync(path.join(archiveRoot, 'manifest.json')));
  const incomingState = path.join(root, '.androclaw-runtime-change/incoming/state');
  const assets = manifest.assets.map(asset => ({ kind: asset.kind, source: asset.sourcePath, target: asset.kind === 'state' ? '' : 'restored-workspaces/' + createHash('sha256').update(asset.sourcePath).digest('hex').slice(0, 32) }));
  assert.ok(assets.every(asset => ['state', 'workspace'].includes(asset.kind)));
  for (const asset of assets) {
    const archived = manifest.assets.find(value => value.sourcePath === asset.source);
    const source = path.join(extracted, archived.archivePath), destination = path.join(incomingState, asset.target);
    fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
    fs.cpSync(source, destination, { recursive: true, verbatimSymlinks: true });
  }
  fs.chmodSync(incomingState, 0o700); // The native bounded extractor enforces private root permissions.
  // Emulate the separately tested native extractor's relocation of archive symlinks into private staging.
  const mapping = assets.map(asset => [asset.source, path.join(incomingState, asset.target)]).sort((a, b) => b[0].length - a[0].length);
  function remap(value, reverse = false) {
    const pairs = reverse ? mapping.map(([a, b]) => [b, a]).sort((a, b) => b[0].length - a[0].length) : mapping;
    const found = pairs.find(([a]) => value === a || value.startsWith(a + '/'));
    assert.ok(found, 'Archive link stays inside its declared source assets');
    return found[1] + value.slice(found[0].length);
  }
  function stageLinks(directory) {
    for (const name of fs.readdirSync(directory)) {
      const file = path.join(directory, name), info = fs.lstatSync(file);
      if (info.isSymbolicLink()) {
        const original = path.resolve(path.dirname(remap(file, true)), fs.readlinkSync(file));
        const destination = remap(original); fs.unlinkSync(file); fs.symlinkSync(path.relative(path.dirname(file), destination), file);
      } else if (info.isDirectory()) stageLinks(file);
    }
  }
  stageLinks(incomingState);
  function digestTree(directory) {
    const hash = createHash('sha256');
    function visit(file, relative) {
      const info = fs.lstatSync(file); hash.update(relative);
      if (info.isSymbolicLink()) hash.update(fs.readlinkSync(file));
      else if (info.isDirectory()) for (const name of fs.readdirSync(file).sort()) visit(path.join(file, name), relative + '/' + name);
      else hash.update(fs.readFileSync(file));
    }
    visit(directory, ''); return hash.digest('hex');
  }
  const beforeState = digestTree(state), beforeWorkspace = digestTree(workspace);
  const preparedState = await migrateState(root, { fromEngine: policy.engine, toEngine: policy.engine, agents, assets }, {
    progress: event => { if (event.stage) { record.stages.push(event.stage); console.log(event.stage); } },
    verify: async call => {
      assert.deepEqual(preservedHistory((await call('chat.history', { sessionKey: session.key, limit: 100 })).messages), preservedHistory(history));
      assert.equal((await call('agents.files.get', { agentId: 'main', name: 'SOUL.md' })).file.content, 'Canonical workspace must survive migration.\n');
    },
  });
  assert.deepEqual(preparedState.workspaces, ['custom-workspace']);
  const finalConfig = JSON.parse(fs.readFileSync(path.join(incomingState, 'openclaw.json')));
  assert.equal(finalConfig.agents.defaults.workspace, workspace);
  assert.equal(finalConfig.plugins.load.paths[0], plugin);
  assert.equal(finalConfig.plugins.enabled, true);
  assert.equal(finalConfig.plugins.entries['fixture-stage'].enabled, false);
  const preparedDependency = path.join(incomingState, 'extensions/fixture-stage/node_modules/fixture-dependency/index.js');
  assert.equal(fs.readFileSync(preparedDependency, 'utf8'), 'module.exports = "preserved dependency";\n');
  assert.equal(fs.readlinkSync(path.join(incomingState, 'extensions/fixture-stage/node_modules/dependency-link')), path.join(plugin, 'node_modules/fixture-dependency/index.js'));
  assert.equal(digestTree(state), beforeState); assert.equal(digestTree(workspace), beforeWorkspace);
  record.checks.push('Canonical snapshot, scoped SQLite import/validation and authenticated staged health preserve real session messages and workspace files');
  record.checks.push('Custom workspace paths and plugin settings/dependencies/links are finalized for their original canonical locations');
  record.checks.push('Original canonical state and workspace trees remain byte-identical throughout migration');
  // Host relocation only: Android's durable journal and launcher remain separate, deferred native gates.
  const previous = path.join(root, '.androclaw-runtime-change/previous'); fs.mkdirSync(previous);
  fs.unlinkSync(node); fs.symlinkSync('node.real', node); // Portable host launcher survives directory relocation.
  const incoming = path.join(root, '.androclaw-runtime-change/incoming');
  for (const [key, target] of [...targets.map((target, index) => [['engine', 'node', 'state'][index], target]), ['workspace0', 'home/custom-workspace']]) {
    fs.renameSync(path.join(root, target), path.join(previous, key));
    fs.renameSync(path.join(incoming, key), path.join(root, target));
  }
  const installedConfig = fs.readFileSync(path.join(state, 'openclaw.json'));
  const verified = await verifyInstalled(root, policy, { verify: async call => {
    assert.deepEqual(preservedHistory((await call('chat.history', { sessionKey: session.key, limit: 100 })).messages), preservedHistory(history));
    assert.equal((await call('agents.files.get', { agentId: 'main', name: 'SOUL.md' })).file.content, 'Canonical workspace must survive migration.\n');
  } });
  assert.equal(verified.healthy, true);
  assert.deepEqual(fs.readFileSync(path.join(state, 'openclaw.json')), installedConfig);
  assert.equal(digestTree(path.join(previous, 'state')), beforeState);
  assert.equal(digestTree(path.join(previous, 'workspace0')), beforeWorkspace);
  record.checks.push('Relocated installed pair passes exact version and authenticated health checks, preserves messages/workspace, restores config bytes and retains untouched originals');
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) {
  console.error(error.stack?.split('\n').slice(0, 4).join('\n') || error.message);
  if (error.detail) console.error(JSON.stringify(error.detail).slice(-2000));
  if (error.actual !== undefined && error.expected !== undefined) {
    const differences = [];
    function compare(actual, expected, location = '$') {
      if (differences.length >= 10 || JSON.stringify(actual) === JSON.stringify(expected)) return;
      if (actual && expected && typeof actual === 'object' && typeof expected === 'object') {
        for (const key of new Set([...Object.keys(actual), ...Object.keys(expected)])) compare(actual[key], expected[key], location + '.' + key);
      } else differences.push({ path: location, actual: typeof actual === 'string' ? actual.slice(-128) : actual, expected: typeof expected === 'string' ? expected.slice(-128) : expected });
    }
    compare(error.actual, error.expected);
    console.error(JSON.stringify({ fixtureHistoryDifferences: differences }));
  }
  process.exitCode = 1;
} finally {
  fs.mkdirSync('artifacts/qa', { recursive: true });
  fs.writeFileSync('artifacts/qa/host-runtime-candidate.json', JSON.stringify(record, null, 2) + '\n');
  fs.rmSync(root, { recursive: true, force: true });
}
