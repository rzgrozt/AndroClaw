const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { mapper, rewriteMetadata, rewriteConfig, relocate } = require('../../android/app/src/main/assets/backup-relocate.cjs');
const from = '/data/user/0/source.app/files/home/.openclaw';
const to = '/data/user/0/destination.app/files/home/.openclaw';
const assets = [{ kind: 'state', source: from, target: '' }, { kind: 'workspace', source: '/home/person/work', target: 'restored-workspaces/example' }];
const map = mapper(assets, to);
test('maps longest asset prefix, exact boundaries and Android path aliases', () => {
  assert.equal(map(from + '/agents/main/agent/a.sqlite'), to + '/agents/main/agent/a.sqlite');
  assert.equal(map(from.replace('/user/0/', '/data/') + '/workspace/SOUL.md'), to + '/workspace/SOUL.md');
  assert.equal(map(from + '-unrelated/secret'), null);
  assert.equal(map('/home/person/work/SOUL.md'), to + '/restored-workspaces/example/SOUL.md');
  assert.equal(mapper([...assets, { source: from + '/nested', target: 'moved' }], to)(from + '/nested/a'), to + '/moved/a');
  assert.throws(() => map(from + '/../../../../outside'));
  assert.throws(() => mapper([{ source: from, target: '../outside' }], to));
});
test('rewrites only path metadata fields and never transcript prompt contents', () => {
  const data = { sessionFile: from + '/session.jsonl', prompt: from + '/instructions', nested: [{ cwd: from + '/workspace' }] };
  rewriteMetadata(data, map);
  assert.equal(data.sessionFile, to + '/session.jsonl');
  assert.equal(data.prompt, from + '/instructions');
  assert.equal(data.nested[0].cwd, to + '/workspace');
});
test('migrates supported config storage paths and keeps imported Gateway private', () => {
  const config = { agents: { defaults: { workspace: '~/.openclaw/workspace' }, list: [{ workspace: '/home/person/work', agentDir: from + '/agents/a/agent' }] }, gateway: { bind: 'lan', port: 1234, tailscale: { mode: 'funnel' } }, session: { store: from + '/agents/{agentId}/sessions/sessions.json' } };
  rewriteConfig(config, map, path.dirname(from));
  assert.equal(config.agents.defaults.workspace, to + '/workspace');
  assert.equal(config.agents.list[0].workspace, to + '/restored-workspaces/example');
  assert.equal(config.gateway.bind, 'loopback'); assert.equal(config.gateway.port, 18789);
  assert.equal(config.gateway.tailscale.mode, 'off');
  assert.equal(config.session.store, to + '/agents/{agentId}/sessions/sessions.json');
  assert.throws(() => rewriteConfig({ agents: { entries: { other: { agentDir: '/unarchived/agent' } } } }, map, '/home'));
  assert.throws(() => rewriteConfig({ $include: '/external/config.json' }, map, '/home'));
});
test('relocates staged SQLite registry and session metadata while preserving actual transcripts', t => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'androclaw-relocate-'));
  t.after(() => fs.rmSync(stage, { recursive: true, force: true }));
  fs.mkdirSync(path.join(stage, 'state'));
  fs.mkdirSync(path.join(stage, 'agents/main/agent'), { recursive: true });
  fs.mkdirSync(path.join(stage, 'agents/main/sessions'));
  const write = (file, value) => fs.writeFileSync(path.join(stage, file), JSON.stringify(value));
  write('openclaw.json', { agents: { defaults: { workspace: from + '/workspace' } } });
  const transcript = JSON.stringify({ role: 'user', content: from + '/my-instructions' }) + '\n';
  fs.writeFileSync(path.join(stage, 'agents/main/sessions/a.jsonl'), transcript);
  write('agents/main/sessions/sessions.json', { a: { sessionFile: from + '/agents/main/sessions/a.jsonl', prompt: 'Keep me' } });
  const sharedFile = path.join(stage, 'state/openclaw.sqlite');
  const shared = new DatabaseSync(sharedFile);
  shared.exec('CREATE TABLE agent_databases (agent_id TEXT, path TEXT); CREATE TABLE agent_database_leases (lease_id TEXT, path TEXT)');
  shared.prepare('INSERT INTO agent_databases VALUES (?,?)').run('main', from + '/agents/main/agent/openclaw-agent.sqlite');
  shared.exec("INSERT INTO agent_database_leases VALUES ('stale', 'old')"); shared.close();
  const agentFile = path.join(stage, 'agents/main/agent/openclaw-agent.sqlite');
  const agent = new DatabaseSync(agentFile);
  agent.exec('CREATE TABLE session_nodes (session_key TEXT PRIMARY KEY, entry_json TEXT, entry_valid INTEGER); CREATE TABLE session_transcript_entries (content TEXT)');
  agent.prepare('INSERT INTO session_nodes VALUES (?,?,1)').run('main', JSON.stringify({ sessionFile: from + '/a.jsonl', prompt: from + '/prompt' }));
  agent.prepare('INSERT INTO session_transcript_entries VALUES (?)').run(transcript); agent.close();
  relocate(stage, to, assets);
  const registry = new DatabaseSync(sharedFile, { readOnly: true });
  assert.equal(registry.prepare('SELECT path FROM agent_databases').get().path, to + '/agents/main/agent/openclaw-agent.sqlite');
  assert.equal(registry.prepare('SELECT count(*) AS n FROM agent_database_leases').get().n, 0); registry.close();
  const migrated = new DatabaseSync(agentFile, { readOnly: true });
  const row = migrated.prepare('SELECT * FROM session_nodes').get();
  assert.equal(JSON.parse(row.entry_json).sessionFile, to + '/a.jsonl');
  assert.equal(JSON.parse(row.entry_json).prompt, from + '/prompt'); assert.equal(row.entry_valid, 0);
  assert.equal(migrated.prepare('SELECT content FROM session_transcript_entries').get().content, transcript); migrated.close();
  assert.equal(fs.readFileSync(path.join(stage, 'agents/main/sessions/a.jsonl'), 'utf8'), transcript);
});
test('refuses a database symlink before opening an outside SQLite file', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'androclaw-relocate-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const stage = path.join(directory, 'stage'); fs.mkdirSync(stage); fs.mkdirSync(path.join(stage, 'state'));
  fs.writeFileSync(path.join(stage, 'openclaw.json'), '{}');
  const outside = path.join(directory, 'outside'); fs.writeFileSync(outside, 'untouched');
  fs.symlinkSync(outside, path.join(stage, 'state/openclaw.sqlite'));
  assert.throws(() => relocate(stage, to, assets));
  assert.equal(fs.readFileSync(outside, 'utf8'), 'untouched');
});
test('relocates real WAL state even when its own SQLite close removes enumerated sidecars', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'androclaw-relocate-wal-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const stage = path.join(directory, 'stage'), agent = path.join(stage, 'agents/main/agent');
  fs.mkdirSync(agent, { recursive: true });
  fs.writeFileSync(path.join(stage, 'openclaw.json'), '{}');
  const source = path.join(directory, 'source.sqlite'), db = new DatabaseSync(source);
  try {
    db.exec("PRAGMA journal_mode=WAL; CREATE TABLE session_transcript_entries(content TEXT); INSERT INTO session_transcript_entries VALUES ('Preserve WAL transcript');");
    for (const suffix of ['', '-wal', '-shm']) fs.copyFileSync(source + suffix, path.join(agent, 'openclaw-agent.sqlite') + suffix);
  } finally { db.close(); }
  const file = path.join(agent, 'openclaw-agent.sqlite');
  assert.ok(fs.existsSync(file + '-wal') && fs.existsSync(file + '-shm'));
  relocate(stage, to, assets);
  const moved = new DatabaseSync(file, { readOnly: true });
  try { assert.equal(moved.prepare('SELECT content FROM session_transcript_entries').get().content, 'Preserve WAL transcript'); }
  finally { moved.close(); }
});
