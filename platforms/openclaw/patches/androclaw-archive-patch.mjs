#!/usr/bin/env node
/** Exact-version, preflighted Android adaptation. Run while the engine is stopped. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { androidBoundaryHelpers } from './android-private-boundary.mjs';
import { archivePublicationFallback } from './archive-publication-fallback.mjs';

const marker = '\n/* ANDROCLAW_ARCHIVE_NOREPLACE_V1 */\n';
const nativeImport = 'import { stageFileInDirectory as __androclawStageArchiveFile } from "@openclaw/fs-safe/advanced";\n';
const targetVersion = '2026.10.2';
const targets = [
  {
    file: 'dist/session-accessor.sqlite-archive-artifact-kIblIqSS.mjs',
    sha256: '5d376a5e6bc0a3fdfad8694578c574c4dbc1f5a51ebe134739627dd24b03a961',
    replacements: [
      ['function publishEncodedSessionTranscriptArchive(params) {', 'async function publishEncodedSessionTranscriptArchive(params) {', 1],
      ['if (!hasErrnoCode(error, "EEXIST")) throw error;\n\t} finally {\n\t\tfs.rmSync(tempPath, { force: true });', 'if (!hasErrnoCode(error, "EEXIST")) await __androclawPublishArchive(error, tempPath, archivePath, archiveDirectory);\n\t} finally {\n\t\tfs.rmSync(tempPath, { force: true });', 1],
    ],
    helper: true,
  },
  {
    file: 'dist/config/sessions/session-accessor.sqlite-archive.worker.js',
    sha256: '08206fe1f346a444301fa65f8634791736fbbabeb03e118010f1c2c0471c964f',
    replacements: [
      ['function publishTranscriptArchiveInWorker(plan, env) {', 'async function publishTranscriptArchiveInWorker(plan, env) {', 1],
      ['archivedPath: publishEncodedSessionTranscriptArchive({', 'archivedPath: await publishEncodedSessionTranscriptArchive({', 1],
      ['function runPublishWorkerPort(port, plans) {', 'async function runPublishWorkerPort(port, plans) {', 1],
      ['const results = plans.map((plan) => publishTranscriptArchiveInWorker(plan));', 'const results = await Promise.all(plans.map((plan) => publishTranscriptArchiveInWorker(plan)));', 1],
      ['results: plans.map((plan) => publishTranscriptArchiveInWorker(plan, env))', 'results: await Promise.all(plans.map((plan) => publishTranscriptArchiveInWorker(plan, env)))', 1],
      ['\t\trunPublishWorkerPort(parentPort, plans);', '\t\tawait runPublishWorkerPort(parentPort, plans);', 1],
    ],
  },
  {
    file: 'dist/session-cold-storage-worker-Be-n2wuH.mjs',
    sha256: '9c8fb305d8a7087ee3aa514daf69c4d8b72827f889b520e74206aee1c53e20a3',
    replacements: [['\tpublishEncodedSessionTranscriptArchive({', '\tawait publishEncodedSessionTranscriptArchive({', 2]],
  },
];
const digest = value => createHash('sha256').update(value).digest('hex');
function replaceExact(text, before, after, count) {
  if (text.split(before).length - 1 !== count) throw new Error('Archive adaptation target drift');
  return text.replaceAll(before, after);
}

export function planArchivePatch(root) {
  const metadata = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (metadata.name !== 'openclaw') throw new Error('Not an OpenClaw installation');
  if (metadata.version !== targetVersion) return [];
  const require = createRequire(path.join(root, 'package.json'));
  const advanced = require.resolve('@openclaw/fs-safe/advanced');
  const safe = JSON.parse(fs.readFileSync(path.join(path.dirname(advanced), '..', 'package.json'), 'utf8'));
  if (safe.name !== '@openclaw/fs-safe' || safe.version !== '0.24.2') throw new Error('Unverified archive publication dependency');
  return targets.map(target => {
    const file = path.join(root, target.file);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Archive bundle must be a regular file');
    const before = fs.readFileSync(file, 'utf8');
    const patched = before.includes(marker);
    let original = patched ? before.slice(0, before.indexOf(marker)) : before;
    if (patched) {
      if (target.helper) {
        if (!original.startsWith(nativeImport)) throw new Error('Archive adaptation import drift');
        original = original.slice(nativeImport.length);
      }
      for (const [oldText, newText, count] of [...target.replacements].reverse()) original = replaceExact(original, newText, oldText, count);
    }
    if (digest(original) !== target.sha256) throw new Error(`Unverified archive bundle: ${target.file}`);
    let after = original;
    for (const [oldText, newText, count] of target.replacements) after = replaceExact(after, oldText, newText, count);
    after = (target.helper ? nativeImport : '') + after + marker + (target.helper ? androidBoundaryHelpers + archivePublicationFallback : '');
    return { file, before, after, mode: stat.mode & 0o777 };
  });
}

export function applyArchivePatch(root, check = false) {
  const plans = planArchivePatch(path.resolve(root)); // Validate every bundle before modifying any file.
  const changed = plans.filter(plan => plan.before !== plan.after);
  if (!check) {
    for (const plan of changed) {
      const temporary = `${plan.file}.androclaw-archive-${process.pid}.tmp`;
      let fd;
      try {
        fd = fs.openSync(temporary, 'wx', plan.mode);
        fs.writeFileSync(fd, plan.after);
        fs.fsyncSync(fd);
        fs.closeSync(fd); fd = undefined;
        fs.renameSync(temporary, plan.file);
      } finally {
        if (fd !== undefined) fs.closeSync(fd);
        fs.rmSync(temporary, { force: true });
      }
    }
  }
  return { supported: plans.length > 0, targets: plans.length, changed: changed.length, clean: !check || changed.length === 0 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    const root = args.find(arg => !arg.startsWith('--'));
    if (!root) throw new Error('OpenClaw package directory is required');
    const check = args.includes('--check');
    const result = applyArchivePatch(root, check);
    console.log(JSON.stringify({ adaptation: 'archive-noreplace-v1', ...result }));
    if (check && result.changed) process.exitCode = 2;
  } catch {
    console.error('Archive adaptation refused: version, dependency, source or filesystem validation failed. Keep the engine stopped and retry the supported installer.');
    process.exitCode = 1;
  }
}
