// Strictly isolated runtime fixture; never bundled into the app or registered as a provider.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.join(process.env.TMPDIR, 'androclaw-fs-fixture-' + process.pid);
let operation = '';
try {
  operation = 'mkdir'; fs.mkdirSync(root, { mode: 0o700 });
  operation = 'write'; fs.writeFileSync(path.join(root, 'a'), 'private fixture', { mode: 0o600 });
  operation = 'read'; assert.equal(fs.readFileSync(path.join(root, 'a'), 'utf8'), 'private fixture');
  operation = 'access'; fs.accessSync(path.join(root, 'a'), fs.constants.R_OK | fs.constants.W_OK);
  operation = 'access-ENOENT'; assert.throws(() => fs.accessSync(path.join(root, 'missing')), { code: 'ENOENT' });
  operation = 'chmod'; fs.chmodSync(path.join(root, 'a'), 0o400);
  operation = 'access-EACCES'; assert.throws(() => fs.accessSync(path.join(root, 'a'), fs.constants.X_OK), { code: 'EACCES' });
  operation = 'rename'; fs.renameSync(path.join(root, 'a'), path.join(root, 'b'));
  operation = 'symlink'; fs.symlinkSync('b', path.join(root, 'sym'));
  operation = 'readlink'; assert.equal(fs.readlinkSync(path.join(root, 'sym')), 'b');
  operation = 'readlink-ENOENT'; assert.throws(() => fs.readlinkSync(path.join(root, 'missing')), { code: 'ENOENT' });
  operation = 'readlink-EINVAL'; assert.throws(() => fs.readlinkSync(path.join(root, 'b')), { code: 'EINVAL' });
  operation = 'native-libc'; assert.equal(require('./libc.node').check(root), true);
  operation = 'child-spawn';
  const child = require('node:child_process').spawnSync('node', ['-e', 'process.stdout.write("child-ok")'], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr); assert.equal(child.stdout, 'child-ok');
  operation = 'unlink'; fs.unlinkSync(path.join(root, 'sym')); fs.unlinkSync(path.join(root, 'b'));
  operation = 'rmdir'; fs.rmdirSync(root);
  console.log(JSON.stringify({ ok: true, tests: ['mkdir', 'write', 'read', 'access', 'ENOENT', 'chmod', 'EACCES', 'rename', 'symlink', 'readlink', 'readlink-ENOENT', 'readlink-EINVAL', 'native-libc', 'child-spawn', 'unlink', 'rmdir'] }));
} catch (error) { console.error(JSON.stringify({ ok: false, operation, code: error.code, message: error.message })); process.exitCode = 1; }
