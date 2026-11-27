// Runs only the installer's read-only completeness function under the real application sandbox.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const packageRoot = path.join(process.env.PREFIX, 'lib/node_modules/openclaw');
const source = fs.readFileSync(path.join(process.env.HOME, '.openclaw-android/post-setup.sh'), 'utf8');
const start = source.indexOf('oa_openclaw_incomplete() {');
const end = source.indexOf('# ─── end openclaw complete check', start);
if (start < 0 || end < 0) throw new Error('Unrecognized installer check boundary');
let check = source.slice(start, end);
check = check.replace('case "$out" in MISSING*)', 'printf "INVENTORY: %s\\n" "$out" >&2\n    case "$out" in MISSING*)');
check = check.replace('[ "$rc" -ne 0 ] || return 1', 'printf "VERSION EXIT: %s\\n%s\\n" "$rc" "$out" >&2\n        [ "$rc" -ne 0 ] || return 1');
const result = spawnSync('bash', ['-c', `${check}\noa_openclaw_incomplete "$1" fresh\nresult=$?\n[ "$result" = 1 ]`, 'install-check', packageRoot], { encoding: 'utf8', timeout: 4000 });
console.log(JSON.stringify({ ok: result.status === 0, tests: ['installer-completeness'], status: result.status, output: result.stderr }));
process.exitCode = result.status === 0 ? 0 : 1;
