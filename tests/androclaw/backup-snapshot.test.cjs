const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { snapshot } = require('../../android/app/src/main/assets/backup-snapshot.cjs');

test('private snapshots retain committed WAL rows and leave source transcripts and databases unchanged', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'androclaw-snapshot-')));
  const root = path.join(base, 'state'), output = path.join(base, 'cache');
  fs.mkdirSync(root); fs.mkdirSync(output);
  const file = path.join(root, 'openclaw.sqlite');
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE messages (text TEXT);');
    db.prepare('INSERT INTO messages VALUES (?)').run('Committed fixture');
    fs.writeFileSync(path.join(root, 'transcript.jsonl'), 'Untouched transcript\n');
    const source = fs.readFileSync(file), wal = fs.readFileSync(file + '-wal');
    const mapping = snapshot([root], output);
    assert.deepEqual(Object.keys(mapping), [file]);
    const copy = new DatabaseSync(mapping[file], { readOnly: true });
    try { assert.equal(copy.prepare('SELECT text FROM messages').get().text, 'Committed fixture'); }
    finally { copy.close(); }
    assert.deepEqual(fs.readFileSync(file), source);
    assert.deepEqual(fs.readFileSync(file + '-wal'), wal);
    assert.equal(fs.readFileSync(path.join(root, 'transcript.jsonl'), 'utf8'), 'Untouched transcript\n');
    assert.equal(fs.statSync(mapping[file]).mode & 0o777, 0o600);
  } finally { db.close(); fs.rmSync(base, { recursive: true, force: true }); }
});

test('snapshots refuse corrupt SQLite and output inside source, and never traverse workspace symlinks', () => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'androclaw-snapshot-')));
  const root = path.join(base, 'state'), output = path.join(base, 'cache');
  fs.mkdirSync(root); fs.mkdirSync(output);
  try {
    fs.writeFileSync(path.join(root, 'broken.sqlite'), 'Not a database');
    assert.throws(() => snapshot([root], output));
    fs.unlinkSync(path.join(root, 'broken.sqlite'));
    fs.symlinkSync(output, path.join(root, 'outside'));
    assert.deepEqual(snapshot([root], output), {});
    assert.throws(() => snapshot([root], root));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
