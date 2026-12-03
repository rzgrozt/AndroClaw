// Scoped OpenClaw state migration. Caller owns maintenance, the snapshot and native transaction.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { candidateEnvironment, runCandidate } from './runtime-candidate.mjs';
const require = createRequire(import.meta.url);
const { mapper, relocate } = require('./backup-relocate.cjs');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const need = (ok, message = 'State migration verification failed') => { if (!ok) throw new Error(message); };
const inside = (file, root) => file === root || file.startsWith(root + path.sep);
function direct(file) { need(fs.realpathSync(file) === file); }
function privateDirectory(file) {
  if (!fs.existsSync(file)) fs.mkdirSync(file, { mode: 0o700 });
  direct(file); const info = fs.lstatSync(file);
  need(info.isDirectory() && info.uid === process.getuid() && (info.mode & 0o077) === 0);
}
function json(file) { direct(file); need(fs.statSync(file).size <= 32 * 1024 * 1024); return JSON.parse(fs.readFileSync(file, 'utf8')); }
function writeJson(file, data) {
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW);
  try { fs.writeFileSync(fd, JSON.stringify(data, null, 2) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
export function runtimePathMapper(entries) {
  entries = entries.flatMap(([source, target]) => {
    const alias = source.match(/^\/data\/(?:data|user\/0)\/([^/]+)(\/.*)$/);
    return alias ? [[source, target], ['/data/data/' + alias[1] + alias[2], target], ['/data/user/0/' + alias[1] + alias[2], target]] : [[source, target]];
  }).sort((a, b) => b[0].length - a[0].length);
  return value => { const found = entries.find(([source]) => inside(value, source)); return found ? found[1] + value.slice(found[0].length) : null; };
}
function walk(roots, visit) {
  const pending = [...roots]; let count = 0;
  while (pending.length) {
    const file = pending.pop(), info = fs.lstatSync(file);
    need(++count <= 100000, 'Too many staged state entries');
    visit(file, info);
    if (info.isDirectory() && !info.isSymbolicLink()) pending.push(...fs.readdirSync(file).map(name => path.join(file, name)));
  }
}
function rewriteLinks(roots, targetMap, logicalMap = value => value) {
  walk(roots, (file, info) => {
    if (!info.isSymbolicLink()) return;
    const raw = fs.readlinkSync(file), logical = logicalMap(file);
    need(logical);
    const destination = targetMap(path.resolve(path.dirname(logical), raw));
    need(destination, 'A staged symbolic link escapes the supported state and runtime');
    const temporary = file + '.androclaw-' + randomUUID();
    fs.symlinkSync(destination, temporary); fs.renameSync(temporary, file);
  });
}
function setAgentStorage(config, agents, map) {
  need(Array.isArray(agents) && agents.length > 0 && agents.length <= 256);
  config.agents ??= {}; config.agents.defaults ??= {};
  for (const agent of agents) {
    need(agent && typeof agent.id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(agent.id));
    const workspace = map(agent.workspace), agentDir = map(agent.agentDir);
    need(workspace && agentDir, 'An agent storage location is outside the snapshot');
    let entry = config.agents.list?.find(value => value.id === agent.id);
    if (!entry && config.agents.entries && Object.hasOwn(config.agents.entries, agent.id)) entry = config.agents.entries[agent.id];
    if (!entry) { config.agents.entries ??= {}; entry = {}; config.agents.entries[agent.id] = entry; }
    Object.assign(entry, { workspace, agentDir });
    if (agent.isDefault) config.agents.defaults.workspace = workspace;
  }
}
export function pluginPaths(config, map) {
  const roots = [];
  if (config.plugins?.load?.paths) {
    need(Array.isArray(config.plugins.load.paths));
    config.plugins.load.paths = config.plugins.load.paths.map(source => { const target = map(source); need(target, 'A plugin load path is outside the snapshot'); roots.push([source, target]); return target; });
  }
  for (const entry of Object.values(config.plugins?.installs || {})) {
    if (entry.installPath) { const target = map(entry.installPath); need(target, 'A plugin install path is outside the snapshot'); roots.push([entry.installPath, target]); entry.installPath = target; }
    // Source archives can be provenance outside runtime storage; do not execute or copy such paths.
    if (entry.sourcePath) entry.sourcePath = map(entry.sourcePath) || entry.sourcePath;
  }
  return roots;
}
export function copyPluginDependencies(plugins, dataRoots, map) {
  let count = 0, bytes = 0; const copied = new Set();
  function copy(source, target) {
    need(++count <= 100000 && dataRoots.some(root => inside(target, root)), 'Plugin dependencies exceed staging bounds');
    const info = fs.lstatSync(source);
    if (info.isSymbolicLink()) {
      let original;
      try { original = fs.realpathSync(source); } catch (error) { if (error.code !== 'ENOENT') throw error; original = path.resolve(path.dirname(source), fs.readlinkSync(source)); }
      const mapped = map(original); need(mapped, 'A plugin dependency link is outside protected storage');
      fs.symlinkSync(mapped, target);
    } else if (info.isDirectory()) {
      fs.mkdirSync(target, { mode: 0o700 });
      for (const name of fs.readdirSync(source)) copy(path.join(source, name), path.join(target, name));
    } else {
      need(info.isFile() && info.size <= 512 * 1024 * 1024);
      bytes += info.size; need(bytes <= 2 * 1024 * 1024 * 1024, 'Plugin dependencies are too large');
      fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
      fs.chmodSync(target, info.mode & 0o100 ? 0o700 : 0o600);
      const after = fs.lstatSync(source); need(after.size === info.size && after.mtimeMs === info.mtimeMs, 'Plugin source changed');
    }
  }
  for (const [source, target] of plugins) {
    if (!dataRoots.some(root => inside(target, root))) continue; // Candidate engine-owned plugins already have their new dependencies.
    const dependency = path.join(source, 'node_modules');
    if (copied.has(target)) continue;
    copied.add(target);
    if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    direct(target);
    const archived = new Set(); walk([target], (file, info) => { if (info.isFile()) archived.add(file); });
    function merge(a, b) {
      need(++count <= 100000 && dataRoots.some(root => inside(b, root)));
      const info = fs.lstatSync(a);
      if (path.basename(a) === 'node_modules') return;
      if (info.isDirectory() && !info.isSymbolicLink()) {
        if (!fs.existsSync(b)) fs.mkdirSync(b, { mode: 0o700 }); direct(b);
        for (const name of fs.readdirSync(a)) merge(path.join(a, name), path.join(b, name));
      } else if (!fs.existsSync(b)) {
        const sidecar = /-(?:wal|shm|journal)$/.exec(b);
        if (!sidecar || !archived.has(b.slice(0, -sidecar[0].length))) copy(a, b);
      }
    }
    merge(source, target);
    if (!fs.existsSync(dependency)) continue;
    const destination = path.join(target, 'node_modules');
    if (fs.existsSync(destination)) fs.rmSync(destination, { recursive: true });
    copy(dependency, destination);
  }
  return { entries: count, bytes };
}
function disableAutomation(config) {
  const controls = [];
  function leaf(parent, key, value) {
    controls.push(() => { if (had) parent[key] = original; else delete parent[key]; });
    const had = Object.hasOwn(parent, key), original = parent[key]; parent[key] = value;
  }
  function object(parent, key) {
    const had = Object.hasOwn(parent, key);
    if (!had) parent[key] = {};
    need(parent[key] && typeof parent[key] === 'object' && !Array.isArray(parent[key]));
    controls.push(() => { if (!had && Object.keys(parent[key]).length === 0) delete parent[key]; });
    return parent[key];
  }
  leaf(object(config, 'cron'), 'enabled', false);
  leaf(object(config, 'plugins'), 'enabled', false);
  const agents = object(config, 'agents'), defaults = object(agents, 'defaults');
  leaf(object(defaults, 'heartbeat'), 'every', '0m');
  const memory = object(config, 'memory');
  leaf(object(memory, 'search'), 'enabled', false);
  for (const agent of [...(agents.list || []), ...Object.values(agents.entries || {})]) leaf(object(agent, 'heartbeat'), 'every', '0m');
  for (const agent of Object.values(agents.entries || {})) leaf(object(object(agent, 'memory'), 'search'), 'enabled', false);
  return () => { for (const restore of controls.reverse()) restore(); };
}
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}
export async function healthCheck(node, engine, env, state, { signal, verify } = {}) {
  const configFile = path.join(state, 'openclaw.json'), config = json(configFile);
  const original = fs.readFileSync(configFile);
  disableAutomation(config);
  const token = randomBytes(32).toString('hex'), port = await freePort();
  config.gateway = { ...config.gateway, mode: 'local', bind: 'loopback', port, auth: { mode: 'token', token }, tailscale: { mode: 'off' } };
  writeJson(configFile, config);
  let child, closed, spawnError, diagnostic = "";
  try {
    child = spawn(node, [path.join(engine, 'openclaw.mjs'), 'gateway', 'run', '--port', String(port), '--bind', 'loopback', '--token', token], { env: { ...env, OPENCLAW_SKIP_CHANNELS: '1' }, cwd: env.HOME, stdio: ['ignore', 'pipe', 'pipe'] });
    const capture = chunk => { diagnostic = (diagnostic + chunk.toString()).slice(-8192); };
    child.stdout.on('data', capture); child.stderr.on('data', capture);
    closed = new Promise(resolve => { child.once('exit', resolve); child.once('error', error => { spawnError = error; resolve(); }); });
    const request = async (method, params = {}) => JSON.parse(await runCandidate(node, [path.join(engine, 'openclaw.mjs'), 'gateway', 'call', method, '--params', JSON.stringify(params), '--url', `ws://127.0.0.1:${port}`, '--token', token, '--json'], { env, cwd: env.HOME, signal, timeout: 15000 }));
    const deadline = Date.now() + 120000;
    let healthy = false;
    while (!healthy) {
      signal?.throwIfAborted();
      if (spawnError || child.exitCode !== null || child.signalCode !== null) {
        const error = new Error('Candidate Gateway exited before health verification');
        error.detail = { code: child.exitCode, signal: child.signalCode, stderr: diagnostic.replaceAll(token, '[validation token]') };
        throw error;
      }
      try {
        need((await request('health')).ok === true && child.exitCode === null, 'Candidate health response was not successful');
        healthy = true;
      } catch {
        need(Date.now() < deadline, 'Candidate Gateway health timed out');
        await delay(500);
      }
    }
    if (verify) await verify(request);
  } finally {
    if (child?.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      await Promise.race([closed, delay(5000).then(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); })]);
    }
    if (closed) await closed;
    const fd = fs.openSync(configFile, fs.constants.O_WRONLY | fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW);
    try { fs.writeFileSync(fd, original); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }
}
export async function verifyInstalled(filesDir, expected, { sourceEnv = process.env, signal, verify } = {}) {
  filesDir = fs.realpathSync(filesDir);
  const home = path.join(filesDir, 'home'), state = path.join(home, '.openclaw');
  const engine = path.join(filesDir, 'usr/lib/node_modules/openclaw'), node = path.join(home, '.openclaw-android/node/bin/node');
  need(json(path.join(engine, 'package.json')).version === expected.engine, 'Installed engine version does not match');
  const sandbox = path.join(filesDir, '.androclaw-runtime-change/migration-home');
  privateDirectory(sandbox); privateDirectory(path.join(sandbox, 'tmp'));
  const env = { ...candidateEnvironment(sourceEnv, sandbox, node), OPENCLAW_STATE_DIR: state, OPENCLAW_CONFIG_PATH: path.join(state, 'openclaw.json'), ANDROCLAW_PRIVATE_STATE: state };
  need((await runCandidate(node, ['--version'], { env, cwd: sandbox, signal })).trim() === 'v' + expected.node, 'Installed Node version does not match');
  await healthCheck(node, engine, env, state, { signal, verify });
  return { engine: expected.engine, node: expected.node, healthy: true };
}
export async function migrateState(filesDir, plan, { sourceEnv = process.env, signal, progress = () => {}, verify } = {}) {
  progress({ stage: 'inspect_state' });
  filesDir = fs.realpathSync(filesDir);
  const work = path.join(filesDir, '.androclaw-runtime-change'), incoming = path.join(work, 'incoming');
  const state = path.join(incoming, 'state'), engine = path.join(incoming, 'engine'), node = path.join(incoming, 'node/bin/node');
  for (const file of [work, incoming, state]) privateDirectory(file);
  need(plan.fromEngine === '2026.10.2' && plan.toEngine === '2026.10.2', 'State migration mapping is not admitted for this version pair');
  need(Array.isArray(plan.assets) && plan.assets.length <= 33 && plan.assets.filter(asset => asset.kind === 'state').length === 1);
  const stateAsset = plan.assets.find(asset => asset.kind === 'state'), canonicalState = path.join(filesDir, 'home/.openclaw');
  need(stateAsset.source === canonicalState && stateAsset.target === '');
  const external = plan.assets.filter(asset => asset.kind === 'workspace').filter(asset => !plan.assets.some(parent => parent.kind === 'workspace' && parent.source !== asset.source && inside(asset.source, parent.source)));
  const oldStage = [[state, state]], logical = [[state, state]], entries = [[canonicalState, state]], finalEntries = [[state, canonicalState]];
  const workspaces = [];
  for (let index = 0; index < external.length; index++) {
    const asset = external[index], relative = path.relative(path.join(filesDir, 'home'), asset.source);
    need(relative && !path.isAbsolute(relative) && !relative.includes('\\') && relative.split('/').every(part => part && part !== '..' && part !== '.') && !['.openclaw', '.openclaw-android'].includes(relative.split('/')[0]));
    need(typeof asset.target === 'string' && !path.isAbsolute(asset.target));
    const old = path.resolve(state, asset.target), target = path.join(incoming, 'workspace' + index);
    need(inside(old, state) && old !== state && !fs.existsSync(target)); direct(old);
    fs.renameSync(old, target);
    oldStage.push([old, target]); logical.unshift([target, old]); entries.push([asset.source, target]); finalEntries.push([target, asset.source]); workspaces.push(relative);
  }
  const roots = [state, ...finalEntries.slice(1).map(([source]) => source)];
  rewriteLinks(roots, runtimePathMapper([...oldStage, ...roots.map(root => [root, root])]), runtimePathMapper(logical));
  const assets = entries.map(([source, target], index) => ({ kind: index ? 'workspace' : 'state', source, target: path.relative(incoming, target) }));
  progress({ stage: 'relocate_state' });
  relocate(state, incoming, assets);
  const map = runtimePathMapper([...entries, [path.join(filesDir, 'usr/lib/node_modules/openclaw'), engine], [path.join(filesDir, 'home/.openclaw-android/node'), path.join(incoming, 'node')]]);
  const configFile = path.join(state, 'openclaw.json'), config = json(configFile);
  setAgentStorage(config, plan.agents, map);
  const plugins = pluginPaths(config, map);
  progress({ stage: 'stage_plugins' });
  const dependencies = copyPluginDependencies(plugins, roots, map);
  writeJson(configFile, config);
  const home = path.join(work, 'migration-home'); privateDirectory(home); privateDirectory(path.join(home, 'tmp'));
  for (const name of ['user-npmrc', 'global-npmrc', 'empty-gitconfig']) if (!fs.existsSync(path.join(home, name))) fs.writeFileSync(path.join(home, name), '', { mode: 0o600 });
  const info = fs.lstatSync(state, { bigint: true });
  const env = { ...candidateEnvironment(sourceEnv, home, node), OPENCLAW_STATE_DIR: state, OPENCLAW_CONFIG_PATH: configFile, ANDROCLAW_PRIVATE_STATE: state, ANDROCLAW_RUNTIME_STAGE_ID: String(info.dev) + ':' + String(info.ino) };
  const run = args => runCandidate(node, [path.join(engine, 'openclaw.mjs'), ...args], { env, cwd: home, signal });
  progress({ stage: 'migrate_databases' });
  // These scoped commands avoid doctor health/account/service repair and support-issue creation.
  const original = fs.readFileSync(configFile), sandbox = json(configFile); disableAutomation(sandbox); writeJson(configFile, sandbox);
  try {
    await run(['config', 'validate']);
    await run(['doctor', '--session-sqlite', 'import', '--session-sqlite-all-agents', '--json']);
    await run(['doctor', '--session-sqlite', 'validate', '--session-sqlite-all-agents', '--json']);
    progress({ stage: 'check_staged_health' });
    await healthCheck(node, engine, env, state, { signal, verify });
  } finally {
    const fd = fs.openSync(configFile, fs.constants.O_WRONLY | fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW);
    try { fs.writeFileSync(fd, original); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }
  progress({ stage: 'finalize_state_paths' });
  const finalAssets = finalEntries.map(([source, target], index) => ({ kind: index ? 'workspace' : 'state', source, target: path.relative(path.join(filesDir, 'home'), target) }));
  relocate(state, path.join(filesDir, 'home'), finalAssets);
  const finalMap = runtimePathMapper([...finalEntries, [engine, path.join(filesDir, 'usr/lib/node_modules/openclaw')], [path.join(incoming, 'node'), path.join(filesDir, 'home/.openclaw-android/node')]]);
  const finalConfig = json(configFile); pluginPaths(finalConfig, finalMap); writeJson(configFile, finalConfig);
  rewriteLinks(roots, finalMap);
  progress({ stage: 'state_prepared' });
  return { fromEngine: plan.fromEngine, engine: plan.toEngine, workspaces, pluginDependencyEntries: dependencies.entries };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const abort = new AbortController(); process.once('SIGTERM', () => abort.abort()); process.once('SIGINT', () => abort.abort());
  try {
    const root = path.resolve(process.argv[2]), work = path.join(root, '.androclaw-runtime-change');
    need(process.argv.length === 3 || process.argv.length === 4 && process.argv[3] === '--verify-installed');
    const result = process.argv[3] === '--verify-installed'
      ? await verifyInstalled(root, json(path.join(work, 'helpers/runtime-policy.json')), { signal: abort.signal })
      : await migrateState(root, json(path.join(work, 'helpers/state-plan.json')), { signal: abort.signal, progress: value => {
      const file = path.join(work, 'progress.json'); fs.writeFileSync(file + '.tmp', JSON.stringify(value), { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
    } });
    process.stdout.write(JSON.stringify(result) + '\n');
  } catch { process.stderr.write('Runtime state validation failed.\n'); process.exitCode = 1; }
}
