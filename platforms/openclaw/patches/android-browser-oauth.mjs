// Pinned Android transport adaptation. OAuth state, PKCE, tokens and authority stay owned by OpenClaw.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { androidBoundaryHelpers } from './android-private-boundary.mjs';

export const browserOAuthHelpers = String.raw`
function __androclawBrowserCallbackOrigin(browser, signal) {
  try {
    if (signal?.aborted || browser?.origin !== 'https://appassets.androidplatform.net' ||
        browser.isLocalClient !== true || browser.requestHost !== '127.0.0.1:18789') return;
    const state = process.env.ANDROCLAW_PRIVATE_STATE;
    if (!state?.endsWith('/home/.openclaw')) return;
    const actual = process.getBuiltinModule('fs').realpathSync.native(state);
    if (!__androclawPrivateBoundary(actual)) return;
    // The system browser reaches OpenClaw's existing state-validated callback, never the APK asset origin.
    return { origin: 'http://127.0.0.1:18789', signal };
  } catch { return; }
}
`;
const marker = '\n/* ANDROCLAW_BROWSER_OAUTH_V1 */\n';
const originalEntry = 'function resolveBrowserAuthOrigin(browser, signal) {';
const adaptedEntry = originalEntry + '\n\tconst androidOrigin = __androclawBrowserCallbackOrigin(browser, signal);\n\tif (androidOrigin) return androidOrigin;';
const sourceHash = 'aabd5942a7fad2cdfb75e8eac6fa4005e3aa1d56ec38b9460418f01f472df93b';
const bundle = 'dist/provider-browser-auth-WgSgTn1j.mjs';
function need(value) { if (!value) throw new Error('Browser callback compatibility could not be verified'); }
export function applyBrowserOAuthPatch(root, check = false) {
  root = path.resolve(root);
  need(fs.realpathSync(root) === root);
  const manifest = path.join(root, 'package.json');
  need(fs.lstatSync(manifest).isFile() && fs.realpathSync(manifest) === manifest && fs.statSync(manifest).size <= 1024 * 1024);
  const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  need(pkg.name === 'openclaw' && pkg.version === '2026.10.2');
  const file = path.join(root, bundle), info = fs.lstatSync(file);
  need(info.isFile() && !info.isSymbolicLink() && fs.realpathSync(file) === file && info.size <= 64 * 1024);
  const before = fs.readFileSync(file, 'utf8');
  let original = before;
  if (before.includes(marker)) {
    original = before.slice(0, before.indexOf(marker));
    need(original.split(adaptedEntry).length === 2);
    original = original.replace(adaptedEntry, originalEntry);
  }
  need(createHash('sha256').update(original).digest('hex') === sourceHash);
  need(original.split(originalEntry).length === 2);
  const after = original.replace(originalEntry, adaptedEntry) + marker + androidBoundaryHelpers + browserOAuthHelpers;
  const changed = before !== after;
  if (changed && !check) {
    const temporary = file + '.androclaw-oauth-' + process.pid + '.tmp';
    let fd;
    try {
      fd = fs.openSync(temporary, 'wx', info.mode & 0o777);
      fs.writeFileSync(fd, after); fs.fsyncSync(fd); fs.closeSync(fd); fd = undefined;
      fs.renameSync(temporary, file);
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
      fs.rmSync(temporary, { force: true });
    }
  }
  return { adaptation: 'android-browser-oauth-v1', supported: true, changed, clean: !check || !changed };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    need(args.length === 1 || args.length === 2 && args[1] === '--check');
    const result = applyBrowserOAuthPatch(args[0], args[1] === '--check');
    process.stdout.write(JSON.stringify(result) + '\n');
    if (!result.clean) process.exitCode = 2;
  } catch { process.stderr.write('Browser callback compatibility refused. Repair the supported runtime.\n'); process.exitCode = 1; }
}
