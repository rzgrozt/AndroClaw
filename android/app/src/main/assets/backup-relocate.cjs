'use strict';
// Version-scoped Android backup adaptation. Never edits transcript messages or SQLite blobs.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const LIMIT = 32 * 1024 * 1024;
const ROW_LIMIT = 100000;
const PATH_KEYS = new Set(['sessionFile', 'sessionFilePath', 'transcriptPath', 'trajectoryPath', 'workspace', 'workspaceDir', 'agentDir', 'cwd']);
function need(ok) { if (!ok) throw new Error('Unsupported or damaged backup metadata'); }
function direct(file, root) {
  need(file === root || file.startsWith(root + '/'));
  need(!fs.lstatSync(file).isSymbolicLink());
  need(fs.realpathSync(file) === file);
}
function readJson(file) {
  need(fs.statSync(file).size <= LIMIT);
  const result = JSON.parse(fs.readFileSync(file, 'utf8'));
  need(result && typeof result === 'object' && !Array.isArray(result));
  return result;
}
function writeJson(file, value) {
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_TRUNC | fs.constants.O_NOFOLLOW);
  try { fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n'); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
}
function mapper(assets, finalRoot) {
  need(path.isAbsolute(finalRoot) && path.normalize(finalRoot) === finalRoot);
  need(Array.isArray(assets) && assets.length > 0 && assets.length <= 33);
  const mappings = [];
  for (const asset of assets) {
    need(typeof asset.source === 'string' && path.isAbsolute(asset.source));
    need(asset.source !== '/' && path.normalize(asset.source) === asset.source);
    need(typeof asset.target === 'string' && !path.isAbsolute(asset.target));
    const destination = path.resolve(finalRoot, asset.target);
    need(destination === finalRoot || destination.startsWith(finalRoot + '/'));
    mappings.push([asset.source, destination]);
    const alias = asset.source.match(/^\/data\/(?:data|user\/0)\/([^/]+)(\/.*)$/);
    if (alias) {
      mappings.push(['/data/data/' + alias[1] + alias[2], destination]);
      mappings.push(['/data/user/0/' + alias[1] + alias[2], destination]);
    }
  }
  mappings.sort((a, b) => b[0].length - a[0].length);
  return value => {
    need(typeof value === 'string' && !value.includes('\0'));
    const match = mappings.find(([from]) => value === from || value.startsWith(from + '/'));
    if (!match) return null;
    need(path.normalize(value) === value);
    const mapped = path.normalize(match[1] + value.slice(match[0].length));
    need(mapped === finalRoot || mapped.startsWith(finalRoot + '/'));
    return mapped;
  };
}
function rewriteMetadata(value, map, depth = 0) {
  need(depth <= 64);
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (PATH_KEYS.has(key) && typeof child === 'string') {
      const mapped = map(child);
      if (mapped !== null) value[key] = mapped;
    } else if (child && typeof child === 'object') rewriteMetadata(child, map, depth + 1);
  }
}
function rewriteConfig(config, map, oldHome) {
  function checkIncludes(value, depth = 0) {
    need(depth <= 64);
    if (!value || typeof value !== 'object') return;
    need(!Object.hasOwn(value, '$include'));
    Object.values(value).forEach(child => checkIncludes(child, depth + 1));
  }
  checkIncludes(config);
  function field(object, key) {
    if (!object || !Object.hasOwn(object, key)) return;
    need(typeof object[key] === 'string');
    let value = object[key];
    if (value === '~' || value.startsWith('~/')) value = oldHome + value.slice(1);
    if (!path.isAbsolute(value)) value = path.resolve(oldHome, value);
    const mapped = map(value);
    need(mapped !== null);
    object[key] = mapped;
  }
  field(config.agents?.defaults, 'workspace');
  const agents = [...(Array.isArray(config.agents?.list) ? config.agents.list : []), ...Object.values(config.agents?.entries ?? {})];
  for (const agent of agents) {
    need(agent && typeof agent === 'object');
    field(agent, 'workspace'); field(agent, 'agentDir');
  }
  field(config.session, 'store');
  // Product host stays private on the standard local port after importing desktop/other-device state.
  config.gateway ??= {};
  need(config.gateway && typeof config.gateway === 'object' && !Array.isArray(config.gateway));
  Object.assign(config.gateway, { mode: 'local', bind: 'loopback', port: 18789 });
  config.gateway.tailscale = { mode: 'off' };
  return config;
}
function transaction(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try { action(); db.exec('COMMIT'); }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
function hasTable(db, table) {
  return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
}
function migrateDatabase(file, root, map, shared) {
  direct(file, root);
  for (const suffix of ['-wal', '-shm', '-journal']) if (fs.existsSync(file + suffix)) direct(file + suffix, root);
  const db = new DatabaseSync(file, { allowExtension: false, enableDoubleQuotedStringLiterals: false });
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=5000');
    need(db.prepare('PRAGMA quick_check').get().quick_check === 'ok');
    transaction(db, () => {
      if (shared && hasTable(db, 'agent_databases')) {
        const update = db.prepare('UPDATE agent_databases SET path=? WHERE agent_id=? AND path=?');
        let count = 0;
        for (const row of db.prepare('SELECT agent_id, CASE WHEN length(path)<=4096 THEN path END AS path FROM agent_databases').iterate()) {
          need(++count <= ROW_LIMIT && typeof row.path === 'string');
          if (!path.isAbsolute(row.path)) continue;
          const mapped = map(row.path); need(mapped !== null);
          update.run(mapped, row.agent_id, row.path);
        }
      }
      // Leases belong to processes on the source device, never to the imported installation.
      if (shared && hasTable(db, 'agent_database_leases')) db.exec('DELETE FROM agent_database_leases');
      if (!shared && hasTable(db, 'session_nodes')) {
        const update = db.prepare('UPDATE session_nodes SET entry_json=?, entry_valid=0 WHERE session_key=?');
        let count = 0;
        for (const row of db.prepare('SELECT session_key, CASE WHEN length(entry_json)<=? THEN entry_json END AS entry_json FROM session_nodes').iterate(LIMIT)) {
          need(++count <= ROW_LIMIT && typeof row.entry_json === 'string');
          const entry = JSON.parse(row.entry_json);
          const before = JSON.stringify(entry);
          rewriteMetadata(entry, map);
          const rewritten = JSON.stringify(entry);
          if (rewritten !== before) update.run(rewritten, row.session_key);
        }
      }
    });
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } finally { db.close(); }
}
function relocate(stage, finalRoot, assets) {
  direct(stage, stage);
  const map = mapper(assets, finalRoot);
  const state = assets.find(asset => asset.kind === 'state'); need(state);
  const configFile = path.join(stage, 'openclaw.json'); direct(configFile, stage);
  const config = rewriteConfig(readJson(configFile), map, path.dirname(state.source));
  writeJson(configFile, config);
  const shared = path.join(stage, 'state/openclaw.sqlite');
  if (fs.existsSync(shared)) migrateDatabase(shared, stage, map, true);
  const agents = path.join(stage, 'agents');
  if (!fs.existsSync(agents)) return;
  direct(agents, stage);
  const pending = [agents];
  let count = 0;
  while (pending.length) {
    const directory = pending.pop();
    // Opening/checkpointing SQLite may remove its WAL/SHM entries when the last handle closes.
    // Inspect those entries first so our own successful migration cannot invalidate a saved dirent.
    const entries = fs.readdirSync(directory, { withFileTypes: true });
    entries.sort((a, b) => Number(a.name === 'openclaw-agent.sqlite') - Number(b.name === 'openclaw-agent.sqlite'));
    for (const item of entries) {
      need(++count <= ROW_LIMIT);
      const file = path.join(directory, item.name);
      if (item.isSymbolicLink()) continue;
      direct(file, stage);
      if (item.isDirectory()) pending.push(file);
      else if (item.isFile() && (item.name === 'sessions.json' || item.name.endsWith('.trajectory-path.json'))) {
        const data = readJson(file); rewriteMetadata(data, map); writeJson(file, data);
      } else if (item.isFile() && item.name === 'openclaw-agent.sqlite') migrateDatabase(file, stage, map, false);
    }
  }
}
module.exports = { mapper, rewriteMetadata, rewriteConfig, relocate };
if (require.main === module) {
  try {
    need(process.argv.length === 5);
    const [stage, finalRoot, planFile] = process.argv.slice(2);
    const plan = readJson(planFile);
    relocate(fs.realpathSync(stage), finalRoot, plan.assets);
    process.stdout.write('ANDROCLAW_RELOCATED\n');
  } catch { process.stderr.write('Backup paths could not be migrated safely.\n'); process.exitCode = 1; }
}
