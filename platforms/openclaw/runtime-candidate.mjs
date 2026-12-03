// Candidate preparation only. No live engine, Node distribution or canonical state is replaced here.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MAX_ARCHIVE = 512 * 1024 * 1024;
const MAX_OUTPUT = 512 * 1024;
const release = /^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}(?:-[A-Za-z0-9.-]{1,32})?$/;
function need(value, message = 'Candidate verification failed') { if (!value) throw new Error(message); }
export function validatePolicy(policy) {
  need(policy?.schemaVersion === 1 && [policy.engine, policy.node].every(value => typeof value === 'string' && release.exec(value)?.[0] === value), 'Invalid signed runtime policy');
  need(/^sha512-[A-Za-z0-9+/]{86}==$/.test(policy.engineIntegrity), 'Missing engine artifact integrity');
  need(policy.nodeSha256 && Object.keys(policy.nodeSha256).sort().join(',') === 'arm64,x64');
  for (const value of Object.values(policy.nodeSha256)) need(typeof value === 'string' && /^[a-f0-9]{64}$/.test(value));
  return policy;
}
function direct(file) { need(fs.realpathSync(file) === file, 'Candidate path must be canonical'); }
function directory(file) {
  if (!fs.existsSync(file)) fs.mkdirSync(file, { mode: 0o700 });
  direct(file);
  const info = fs.lstatSync(file);
  need(info.isDirectory() && info.uid === process.getuid() && (info.mode & 0o077) === 0, 'Candidate directory is not private');
}
function regular(file) {
  direct(file);
  const info = fs.lstatSync(file);
  need(info.isFile() && !info.isSymbolicLink());
  return info;
}
function syncDirectory(file) { const fd = fs.openSync(file, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }
function writePrivate(file, bytes, mode = 0o600) {
  const fd = fs.openSync(file, 'wx', mode);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  syncDirectory(path.dirname(file));
}
function expectedDigest(expected) {
  if (/^sha512-[A-Za-z0-9+/]{86}==$/.test(expected)) return ['sha512', Buffer.from(expected.slice(7), 'base64')];
  if (/^[a-f0-9]{64}$/.test(expected)) return ['sha256', Buffer.from(expected, 'hex')];
  throw new Error('Unsupported artifact integrity');
}
export function verifyBytes(bytes, expected) {
  const [algorithm, want] = expectedDigest(expected);
  const actual = createHash(algorithm).update(bytes).digest();
  need(actual.length === want.length && timingSafeEqual(actual, want), 'Artifact digest mismatch');
}
async function verifyFile(file, expected) {
  const info = regular(file);
  need(info.size > 0 && info.size <= MAX_ARCHIVE, 'Artifact size is invalid');
  const [algorithm, want] = expectedDigest(expected), hash = createHash(algorithm);
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  const actual = hash.digest();
  need(actual.length === want.length && timingSafeEqual(actual, want), 'Artifact digest mismatch');
}
export async function downloadArtifact(url, file, expected, { signal, progress = () => {} } = {}) {
  expectedDigest(expected);
  const location = new URL(url);
  need(location.protocol === 'https:' && !location.username && !location.password && !location.port && !location.search && !location.hash);
  need(location.hostname === 'nodejs.org' || location.hostname === 'registry.npmjs.org', 'Unapproved artifact host');
  if (fs.existsSync(file)) { await verifyFile(file, expected); return; }
  const partial = file + '.part';
  if (fs.existsSync(partial)) { regular(partial); fs.unlinkSync(partial); }
  const deadline = AbortSignal.timeout(600000);
  const response = await fetch(url, { redirect: 'error', signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
  need(response.ok && response.body, 'Artifact download failed');
  const declared = Number(response.headers.get('content-length')) || undefined;
  need(!declared || declared <= MAX_ARCHIVE, 'Artifact is too large');
  const fd = fs.openSync(partial, 'wx', 0o600);
  let received = 0, last = 0;
  try {
    for await (const value of response.body) {
      signal?.throwIfAborted();
      received += value.byteLength;
      need(received <= MAX_ARCHIVE, 'Artifact is too large');
      // Handle short filesystem writes instead of assuming the buffer was persisted whole.
      const chunk = Buffer.from(value);
      for (let offset = 0; offset < chunk.length;) { const written = fs.writeSync(fd, chunk, offset, chunk.length - offset); need(written > 0); offset += written; }
      if (Date.now() - last > 500) { progress({ received, total: declared }); last = Date.now(); }
    }
    need(!declared || received === declared, 'Artifact download was incomplete');
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  await verifyFile(partial, expected);
  need(!fs.existsSync(file));
  fs.renameSync(partial, file);
  syncDirectory(path.dirname(file));
}
export function runCandidate(executable, args, { env, cwd, signal, timeout = 600000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { env, cwd, signal, timeout, killSignal: 'SIGTERM', stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = [], stderr = [];
    let size = 0, overflow = false;
    function collect(destination, chunk) {
      size += chunk.length;
      if (size > MAX_OUTPUT) { overflow = true; child.kill('SIGKILL'); return; }
      destination.push(chunk);
    }
    child.stdout.on('data', chunk => collect(stdout, chunk));
    child.stderr.on('data', chunk => collect(stderr, chunk));
    child.on('error', reject);
    child.on('close', (code, killed) => {
      if (code !== 0 || killed || overflow) {
        const error = new Error('Candidate command did not complete');
        // Private diagnostics only. The CLI never emits this output to the product bridge.
        error.detail = { code, signal: killed, overflow, stderr: Buffer.concat(stderr).toString() };
        reject(error);
      } else resolve(Buffer.concat(stdout).toString());
    });
  });
}
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
export function candidateEnvironment(source, home, node) {
  const env = {};
  for (const key of ['PATH', 'PREFIX', 'LD_LIBRARY_PATH', 'SSL_CERT_FILE', 'CURL_CA_BUNDLE', 'GIT_SSL_CAINFO', 'LANG', 'LC_ALL', 'ANDROID_ROOT', 'ANDROCLAW_ANDROID_APP', 'OA_APP_RUN_TOKEN', 'FS_SAFE_NATIVE_MODE', 'FS_SAFE_TEST_NO_OPENAT2']) {
    if (source[key] !== undefined) env[key] = source[key];
  }
  Object.assign(env, {
    HOME: home, OPENCLAW_HOME: home, OPENCLAW_STATE_DIR: path.join(home, '.openclaw'), OPENCLAW_CONFIG_PATH: path.join(home, '.openclaw/openclaw.json'),
    TMPDIR: path.join(home, 'tmp'), PATH: path.dirname(node) + (source.PATH ? path.delimiter + source.PATH : ''),
    npm_config_cache: path.join(home, 'npm-cache'), npm_config_userconfig: path.join(home, 'user-npmrc'), npm_config_globalconfig: path.join(home, 'global-npmrc'),
    npm_config_ignore_scripts: 'true', npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false',
    GIT_CONFIG_GLOBAL: path.join(home, 'empty-gitconfig'), GIT_CONFIG_SYSTEM: path.join(home, 'empty-gitconfig'), OPENCLAW_NO_AUTO_UPDATE: '1', FS_SAFE_TEST_NO_OPENAT2: source.FS_SAFE_TEST_NO_OPENAT2 || '1',
  });
  return env;
}
function nodeWrapper(filesDir, nodeRoot, android) {
  const binary = path.join(nodeRoot, 'bin/node.real');
  if (!android) return '#!/bin/sh\nexec ' + quote(binary) + ' "$@"\n';
  const prefix = path.join(filesDir, 'usr'), glibc = path.join(prefix, 'glibc/lib');
  const loader = path.join(glibc, process.arch === 'arm64' ? 'ld-linux-aarch64.so.1' : 'ld-linux-x86-64.so.2');
  regular(loader);
  const compat = path.join(filesDir, 'home/.openclaw-android/lib/glibc-compat.js');
  regular(compat);
  return '#!' + path.join(prefix, 'bin/bash') + '\nexport NODE_OPTIONS=' + quote('-r ' + compat) + '\nexec env -u LD_PRELOAD ' + quote(loader) + ' --library-path ' + quote(glibc) + ' ' + quote(binary) + ' "$@"\n';
}
export async function verifyInventory(engine) {
  const file = path.join(engine, 'dist/postinstall-content-inventory.json');
  need(regular(file).size <= 8 * 1024 * 1024);
  const inventory = JSON.parse(fs.readFileSync(file, 'utf8'));
  need(Array.isArray(inventory) && inventory.length > 0 && inventory.length <= 100000);
  const seen = new Set();
  for (const entry of inventory) {
    need(entry && typeof entry.path === 'string' && entry.path.length <= 4096 && !entry.path.includes('\\') && !/[\x00-\x1f\x7f]/.test(entry.path));
    need(!path.isAbsolute(entry.path) && entry.path.split('/').every(part => part && part !== '.' && part !== '..'));
    need(!seen.has(entry.path)); seen.add(entry.path);
    need(typeof entry.sha256 === 'string' && /^[a-f0-9]{64}$/.test(entry.sha256) && Number.isSafeInteger(entry.size) && entry.size >= 0);
    const target = path.join(engine, entry.path), info = regular(target);
    need(info.size === entry.size, 'Candidate inventory size mismatch');
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(target)) hash.update(chunk);
    need(hash.digest('hex') === entry.sha256, 'Candidate inventory mismatch');
  }
  return inventory.length;
}
export async function prepareCandidate(filesDir, policy, { signal, progress = () => {}, sourceEnv = process.env, tar = 'tar', adapt } = {}) {
  validatePolicy(policy);
  filesDir = path.resolve(filesDir); direct(filesDir);
  const android = sourceEnv.ANDROCLAW_ANDROID_APP === '1';
  if (android) need(sourceEnv.ANDROID_ROOT === '/system' && /^\/data\/(?:user\/\d+|data)\/com\.androclaw\.android(?:\.debug)?\/files$/.test(filesDir));
  need(process.arch === 'arm64' || process.arch === 'x64', 'Unsupported runtime architecture');
  const work = path.join(filesDir, '.androclaw-runtime-change'), incoming = path.join(work, 'incoming');
  directory(work); directory(incoming);
  for (const name of ['engine', 'node']) need(!fs.existsSync(path.join(incoming, name)), 'Candidate staging is not empty');
  const downloads = path.join(work, 'downloads'); directory(downloads);
  const scratch = path.join(work, 'prepare');
  if (fs.existsSync(scratch)) { direct(scratch); fs.rmSync(scratch, { recursive: true }); }
  directory(scratch);
  const home = path.join(scratch, 'home'); directory(home); directory(path.join(home, 'tmp'));
  for (const name of ['user-npmrc', 'global-npmrc', 'empty-gitconfig']) writePrivate(path.join(home, name), '');
  const nodeRoot = path.join(incoming, 'node'); directory(nodeRoot);
  const nodeArchive = path.join(downloads, `node-${policy.node}-${process.arch}.tar.xz`);
  progress({ stage: 'download_node' });
  await downloadArtifact(`https://nodejs.org/dist/v${policy.node}/node-v${policy.node}-linux-${process.arch}.tar.xz`, nodeArchive, policy.nodeSha256[process.arch], { signal, progress });
  progress({ stage: 'extract_node' });
  await runCandidate(tar, ['-xJf', nodeArchive, '--strip-components=1', '--no-same-owner', '--no-same-permissions', '-C', nodeRoot], { signal, env: sourceEnv, cwd: scratch });
  const binary = path.join(nodeRoot, 'bin/node'); regular(binary);
  need(!fs.existsSync(binary + '.real')); fs.renameSync(binary, binary + '.real');
  writePrivate(binary, nodeWrapper(filesDir, nodeRoot, android), 0o700);
  const env = candidateEnvironment(sourceEnv, home, binary);
  const run = args => runCandidate(binary, args, { env, cwd: home, signal });
  need((await run(['--version'])).trim() === 'v' + policy.node, 'Candidate Node version mismatch');
  const archive = path.join(downloads, `openclaw-${policy.engine}.tgz`);
  progress({ stage: 'download_engine' });
  await downloadArtifact(`https://registry.npmjs.org/openclaw/-/openclaw-${policy.engine}.tgz`, archive, policy.engineIntegrity, { signal, progress });
  const prefix = path.join(scratch, 'package'); directory(prefix);
  const npm = path.join(nodeRoot, 'lib/node_modules/npm/bin/npm-cli.js'); regular(npm);
  progress({ stage: 'install_engine' });
  await run([npm, 'install', '--global', '--prefix', prefix, '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org', archive]);
  const engine = path.join(prefix, 'lib/node_modules/openclaw'); direct(engine);
  const metadata = JSON.parse(fs.readFileSync(path.join(engine, 'package.json'), 'utf8'));
  need(metadata.name === 'openclaw' && metadata.version === policy.engine, 'Candidate engine version mismatch');
  progress({ stage: 'postinstall' });
  await runCandidate(binary, [path.join(engine, 'scripts/postinstall-bundled-plugins.mjs')], { env, cwd: engine, signal });
  progress({ stage: 'verify_inventory' });
  const inventoryEntries = await verifyInventory(engine);
  if (android) need(typeof adapt === 'function', 'Android candidate adaptation is required');
  if (adapt) { progress({ stage: 'adapt_engine' }); await adapt({ engine, node: binary, env, signal, run: args => runCandidate(binary, args, { env, cwd: home, signal }) }); }
  const cliVersion = (await run([path.join(engine, 'openclaw.mjs'), '--version'])).trim();
  need(cliVersion.length <= 1024 && cliVersion.split(/\s+/).includes(policy.engine), 'Candidate CLI version mismatch');
  const destination = path.join(incoming, 'engine'); need(!fs.existsSync(destination));
  fs.renameSync(engine, destination); syncDirectory(path.dirname(engine)); syncDirectory(incoming);
  need((await run([path.join(destination, 'openclaw.mjs'), '--version'])).trim().split(/\s+/).includes(policy.engine), 'Relocated candidate CLI version mismatch');
  progress({ stage: 'candidate_prepared' });
  return { engine: policy.engine, node: policy.node, inventoryEntries, engineRoot: destination, nodeRoot };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const abort = new AbortController();
  process.once('SIGTERM', () => abort.abort()); process.once('SIGINT', () => abort.abort());
  try {
    const filesDir = path.resolve(process.argv[2] || '');
    const helpers = path.join(filesDir, '.androclaw-runtime-change/helpers');
    const policy = JSON.parse(fs.readFileSync(path.join(helpers, 'runtime-policy.json'), 'utf8'));
    let current = {};
    function progress(value) {
      current = value.stage ? value : { ...current, ...value };
      const file = path.join(filesDir, '.androclaw-runtime-change/progress.json');
      const temporary = file + '.tmp';
      fs.writeFileSync(temporary, JSON.stringify(current), { mode: 0o600 });
      fs.renameSync(temporary, file);
    }
    const result = await prepareCandidate(filesDir, policy, {
      signal: abort.signal,
      tar: path.join(filesDir, 'usr/bin/tar'),
      progress,
      adapt: async ({ engine, node, env, signal, run }) => {
        const bash = path.join(filesDir, 'usr/bin/bash');
        await runCandidate(bash, [path.join(helpers, 'openclaw-patch-hardlink.sh'), engine], { env: { ...env, OA_OPENCLAW_DIR: engine }, cwd: helpers, signal });
        await run([path.join(helpers, 'androclaw-archive-patch.mjs'), engine]);
        await run([path.join(helpers, 'android-browser-oauth.mjs'), engine]);
        const browserCheck = JSON.parse(await run([path.join(helpers, 'android-browser-oauth.mjs'), engine, '--check']));
        need(browserCheck.adaptation === 'android-browser-oauth-v1' && browserCheck.supported === true && browserCheck.clean === true);
        const check = JSON.parse(await run([path.join(helpers, 'androclaw-archive-patch.mjs'), engine, '--check']));
        need(check.supported === true && check.clean === true && check.targets === 3 && check.changed === 0);
        await runCandidate(bash, [path.join(helpers, 'openclaw-patch-hardlink.sh'), engine, '--check'], { env: { ...env, OA_OPENCLAW_DIR: engine }, cwd: helpers, signal });
      },
    });
    process.stdout.write(JSON.stringify(result) + '\n');
  } catch {
    process.stderr.write('Candidate preparation failed; live runtime and state were not replaced.\n');
    process.exitCode = 1;
  }
}
