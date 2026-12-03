// GitHub Linux host only: actual pinned engine, isolated data, no inference or Android checks.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

assert.equal(process.env.GITHUB_ACTIONS, 'true', 'Run this acceptance check on GitHub Actions');
assert.equal(process.version, 'v24.21.0');
const directory = mkdtempSync(path.join(tmpdir(), 'androclaw-engine-backup-'));
const record = { engine: '2026.10.2', node: process.version, checks: [], ok: false };
const integrity = 'FuLLF+WI12ypwQ0r+pcKDcmB+kXus5N4QClaKEnaAn6GN4I1AitkOhwv0GFl2rVKpvuUBDQWIfglHNy6Trv/EQ==';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let gateway, exit;
const token = randomUUID();
try {
  const response = await fetch('https://registry.npmjs.org/openclaw/-/openclaw-2026.10.2.tgz');
  assert.equal(response.ok, true);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(createHash('sha512').update(bytes).digest('base64'), integrity);
  const tarball = path.join(directory, 'engine.tgz');
  writeFileSync(tarball, bytes);
  execFileSync('npm', ['install', '--prefix', directory, '--ignore-scripts', '--no-audit', '--no-fund', tarball], { timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'] });
  const engine = path.join(directory, 'node_modules/openclaw');
  assert.equal(JSON.parse(readFileSync(path.join(engine, 'package.json'))).version, record.engine);
  const tar = createRequire(path.join(engine, 'package.json'))('tar');
  const home = path.join(directory, 'home'), state = path.join(home, '.openclaw'), workspace = path.join(home, 'workspace');
  const temp = path.join(directory, 'tmp');
  for (const p of [state, workspace, temp]) mkdirSync(p, { recursive: true, mode: 0o700 });
  const port = 18791;
  const env = { ...process.env, HOME: home, OPENCLAW_HOME: home, OPENCLAW_STATE_DIR: state, OPENCLAW_CONFIG_PATH: path.join(state, 'openclaw.json'), TMPDIR: temp, OPENCLAW_SKIP_CHANNELS: '1' };
  for (const key of Object.keys(env)) if (/^(?:OPENAI|ANTHROPIC|GEMINI|GOOGLE|GROQ|OPENROUTER)_/.test(key)) delete env[key];
  writeFileSync(env.OPENCLAW_CONFIG_PATH, JSON.stringify({ gateway: { mode: 'local', auth: { mode: 'token', token } }, agents: { defaults: { workspace } }, cron: { enabled: false } }), { mode: 0o600 });
  writeFileSync(path.join(workspace, 'SOUL.md'), 'Backup fixture identity\n');
  const cli = (...args) => execFileSync(process.execPath, [path.join(engine, 'openclaw.mjs'), ...args], { cwd: home, env, timeout: 60000, encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 });
  const call = (method, params = {}) => cli('gateway', 'call', method, '--url', `ws://127.0.0.1:${port}`, '--token', token, '--params', JSON.stringify(params), '--json');
  gateway = spawn(process.execPath, [path.join(engine, 'openclaw.mjs'), 'gateway', 'run', '--port', String(port), '--bind', 'loopback'], { cwd: home, env, stdio: ['ignore', 'ignore', 'ignore'] });
  exit = once(gateway, 'exit');
  let healthy = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    assert.equal(gateway.exitCode, null, 'Isolated engine remains running');
    try { call('health'); healthy = true; break; } catch { await delay(500); }
  }
  assert.equal(healthy, true, 'Isolated engine starts without a provider');
  call('sessions.create', { agentId: 'main', displayName: 'Backup fixture', permissionMode: 'guarded' });
  gateway.kill('SIGTERM');
  await Promise.race([exit, delay(10000).then(() => { if (gateway.exitCode === null) gateway.kill('SIGKILL'); })]);
  await exit;
  record.checks.push('Canonical Gateway creates a real session and shuts down before snapshot');
  const archive = path.join(directory, 'snapshot.tgz');
  cli('backup', 'create', '--output', archive, '--json');
  const verified = JSON.parse(cli('backup', 'verify', archive, '--json'));
  assert.equal(verified.sqliteInventoryVerified, true);
  const restored = path.join(directory, 'restored');
  cli('backup', 'restore', archive, '--target', restored, '--json');
  const roots = readdirSync(restored);
  assert.equal(roots.length, 1);
  const root = path.join(restored, roots[0]);
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json')));
  assert.equal(manifest.runtimeVersion, record.engine);
  const payload = source => path.join(restored, manifest.archiveRoot, 'payload/posix', source);
  assert.equal(readFileSync(payload(path.join(workspace, 'SOUL.md')), 'utf8'), 'Backup fixture identity\n');
  assert.ok(manifest.sqliteSnapshots.some(entry => entry.role === 'global'));
  const agent = manifest.sqliteSnapshots.find(entry => entry.role === 'agent' && entry.agentId === 'main');
  assert.ok(agent, 'Session database has an explicit snapshot inventory');
  const database = new DatabaseSync(payload(agent.sourcePath), { readOnly: true });
  try {
    assert.ok(database.prepare('SELECT count(*) AS n FROM session_nodes').get().n > 0);
    assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally { database.close(); }
  record.checks.push('Engine snapshot, verifier and staged restore preserve real session SQLite and workspace data');
  // Reproduce the previous Android writer representation: raw SQLite plus a WAL sidecar.
  const global = manifest.sqliteSnapshots.find(entry => entry.role === 'global');
  const sidecar = payload(global.sourcePath) + '-wal';
  assert.equal(existsSync(sidecar), false);
  writeFileSync(sidecar, 'Legacy raw sidecar fixture');
  const invalid = path.join(directory, 'legacy-sidecar.tgz');
  await tar.c({ cwd: restored, gzip: true, file: invalid }, [manifest.archiveRoot]);
  const { r: verifyBackupArchive } = await import(pathToFileURL(path.join(engine, 'dist/backup-verify-B541uSSl.mjs')));
  await assert.rejects(() => verifyBackupArchive(invalid), /SQLite snapshot sidecar/);
  record.checks.push('Canonical verifier rejects the old raw-database-plus-sidecar representation');
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) {
  // Only isolated synthetic state exists here. Keep diagnostic output bounded.
  console.error(JSON.stringify({ name: error.name, status: error.status, signal: error.signal, message: error.code || 'Pinned engine backup acceptance failed' }));
  const detail = [error.stdout, error.stderr, error.actual, error.expected].filter(value => value !== undefined).join('\n').replaceAll(token, '[fixture token]');
  console.error(detail.slice(-2500));
  process.exitCode = 1;
} finally {
  if (gateway?.exitCode === null) { gateway.kill('SIGKILL'); await exit; }
  mkdirSync('artifacts/qa', { recursive: true });
  writeFileSync('artifacts/qa/host-engine-backup.json', JSON.stringify(record, null, 2) + '\n');
  rmSync(directory, { recursive: true, force: true });
}
