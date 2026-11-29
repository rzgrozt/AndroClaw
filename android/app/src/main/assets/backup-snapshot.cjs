'use strict';
// The caller pauses the owned Gateway. Read canonical SQLite through SQLite so
// committed WAL pages are included; never archive a database with its sidecars.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const MAX_ENTRIES = 100000;
function need(ok) { if (!ok) throw new Error('Unsupported private snapshot data'); }
function direct(file) { need(path.isAbsolute(file) && path.normalize(file) === file && fs.realpathSync(file) === file); }
function snapshot(roots, output) {
  direct(output);
  need(fs.statSync(output).isDirectory());
  need(Array.isArray(roots) && roots.length > 0 && roots.length <= 33);
  const snapshots = {};
  let entries = 0, bytes = 0;
  function visit(file, depth) {
    need(depth <= 128 && ++entries <= MAX_ENTRIES);
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) return; // Archive writer independently validates links.
    direct(file);
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(file)) visit(path.join(file, name), depth + 1);
      return;
    }
    if (!stat.isFile() || !/\.(?:sqlite|sqlite3|db)$/.test(file)) return;
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    const header = Buffer.alloc(16);
    try { need(fs.readSync(fd, header) === 16 && header.toString() === 'SQLite format 3\0'); }
    finally { fs.closeSync(fd); }
    need(stat.size <= MAX_BYTES);
    const target = path.join(output, `snapshot-${Object.keys(snapshots).length}.sqlite`);
    need(!fs.existsSync(target));
    let source, copied;
    try {
      source = new DatabaseSync(file, { readOnly: true });
      source.prepare('VACUUM INTO ?').run(target);
      fs.chmodSync(target, 0o600);
      direct(target);
      const size = fs.statSync(target).size;
      bytes += size;
      need(size > 0 && bytes <= MAX_BYTES);
      copied = new DatabaseSync(target, { readOnly: true });
      need(copied.prepare('PRAGMA quick_check').all().every(row => Object.values(row)[0] === 'ok'));
      snapshots[file] = target;
    } finally { copied?.close(); source?.close(); }
  }
  for (const root of roots) {
    direct(root);
    need(output !== root && !output.startsWith(root + '/'));
    visit(root, 0);
  }
  return snapshots;
}
module.exports = { snapshot };
if (require.main === module) {
  try {
    const [plan, output, result] = process.argv.slice(2);
    direct(plan);
    need(fs.statSync(plan).size <= 1024 * 1024);
    const mapping = snapshot(JSON.parse(fs.readFileSync(plan, 'utf8')), output);
    need(path.dirname(result) === output);
    fs.writeFileSync(result, JSON.stringify(mapping), { flag: 'wx', mode: 0o600 });
    process.stdout.write('ANDROCLAW_SNAPSHOTTED\n');
  } catch { process.stderr.write('Private SQLite snapshot failed\n'); process.exitCode = 1; }
}
