#!/usr/bin/env node
/** Android adaptation of the exact 2026.11.10 release. Candidate-only until smoke admission. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { androidBoundaryHelpers as helpers } from './android-private-boundary.mjs';
const args = process.argv.slice(2);
const check = args.includes('--check');
const root = path.resolve(args.find(arg => !arg.startsWith('--')) || '');
const metadata = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (metadata.name !== 'openclaw' || metadata.version !== '2026.11.10') throw new Error('Only the inspected OpenClaw 2026.11.10 candidate is accepted');
const require = createRequire(path.join(root, 'package.json'));
const safeEntry = require.resolve('@openclaw/fs-safe');
const safeRoot = path.dirname(path.dirname(safeEntry));
const safeMeta = JSON.parse(fs.readFileSync(path.join(safeRoot, 'package.json'), 'utf8'));
if (safeMeta.version !== '0.27.1') throw new Error('Unverified fs-safe dependency version');
const files = [];
function walk(directory) {
  for (const name of fs.readdirSync(directory)) {
    const full = path.join(directory, name); const stat = fs.lstatSync(full);
    if (stat.isDirectory()) walk(full);
    else if (stat.isFile() && /\.(?:mjs|js)$/.test(name) && !name.endsWith('.d.js')) files.push(full);
  }
}
walk(path.join(root, 'dist')); walk(path.join(safeRoot, 'dist'));

const plans = [];
const counts = { namespaceFiles: 0, tempFiles: 0, nativeCopyFiles: 0, hardlinkClassifier: 0, changed: 0, problems: 0 };
const problems = [];
const namespaceNeedle = String.raw`.readlinkSync(` + '`/proc/self/ns/pid`' + String.raw`).match(/^pid:\[(\d+)\]$/u)?.[1]`;
for (const file of files) {
  const before = fs.readFileSync(file, 'utf8');
  let text = before; let inject = false;
  const patched = text.includes('ANDROCLAW_PRIVATE_BOUNDARY_V1');
  if (text.includes('function readGatewayLockProcessNamespace(')) {
    counts.namespaceFiles++;
    if (!patched) {
      const needle = [namespaceNeedle, namespaceNeedle.replaceAll("`", '"'), namespaceNeedle.replaceAll("`", "'")].find(value => text.includes(value));
      const index = needle ? text.indexOf(needle) : -1;
      if (index < 0) problems.push(`${path.relative(root, file)}: namespace expression drift`);
      else {
        const object = /[\w$]+$/.exec(text.slice(0, index))?.[0];
        if (!object) problems.push(`${file}: namespace object missing`);
        else {
          const expression = object + needle;
          text = text.replace(expression, `__androclawPidNamespace(()=>${expression})`);
          inject = true;
        }
      }
    }
  }
  if (text.includes('function assertSafeTempAncestors(')) {
    counts.tempFiles++;
    if (!patched) {
      const start = text.indexOf('function assertSafeTempAncestors(');
      const end = text.indexOf('function resolvePreferredOpenClawTmpDir(', start);
      const body = end < 0 ? '' : text.slice(start, end);
      const loop = /for\s*\(\s*let\s+([\w$]+)\s*=\s*([\w$]+)\.dirname\(([\w$]+)\);\s*;\s*\1\s*=\s*\2\.dirname\(\1\)\s*\)\s*\{\s*(?:const|let)\s+([\w$]+)\s*=\s*([\w$]+)\(\1\);/;
      if (!loop.test(body)) problems.push(`${path.relative(root, file)}: temp ancestor loop drift`);
      else {
        const replacement = body.replace(loop, (match, directory, _path, _resolved, stat) => `${match}if(__androclawPrivateBoundary(${directory},${stat}))return;`);
        text = text.slice(0, start) + replacement + text.slice(end);
        inject = true;
      }
    }
  }
  if (text.includes('native file cloning is unsupported') || text.includes('native file copy failed')) {
    counts.nativeCopyFiles++;
    // Only the unsupported reflink fallback is widened. COPYFILE_EXCL and EEXIST remain intact.
    text = text.replace(/\b([\w$]+)\s*===\s*(["'`])ENOTSUP\2\s*&&\s*([\w$]+)\.clone\s*!==\s*(["'`])always\4/g,
      (_match, code, _quote, input) => `(${code} === "ENOTSUP" || ${code} === "EACCES") && ${input}.clone !== "always"`);
    text = text.replace(/(NATIVE_COPY_FALLBACK_CODES\s*=\s*new Set\(\[)([^\]]+)(\]\))/g, (match, open, body, close) => body.includes('EACCES') ? match : `${open}${body},"EACCES"${close}`);
    text = text.replace(/\[([^\]]{1,200})\](\.includes\([\w$]+\.errorCode\))/g, (match, body, tail) => {
      const codes = [...body.matchAll(/["'`]([A-Z_]+)["'`]/g)].map(item => item[1]);
      if (!['ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EXDEV', 'EINVAL'].every(code => codes.includes(code)) || codes.includes('EACCES')) return match;
      return `[${body},"EACCES"]${tail}`;
    });
  }
  if (text.includes('HARDLINK_FALLBACK_CODES')) {
    counts.hardlinkClassifier++;
    const match = /HARDLINK_FALLBACK_CODES\s*=\s*new Set\(\[([^\]]+)\]\)/.exec(text);
    if (match && !match[1].includes('EACCES')) problems.push(`${file}: hardlink fallback lacks EACCES`);
  }
  if (patched) text = text.slice(0, text.indexOf('/* ANDROCLAW_PRIVATE_BOUNDARY_V1:')).trimEnd() + '\n' + helpers.trim() + '\n';
  else if (inject) text = text.trimEnd() + '\n' + helpers.trim() + '\n';
  if (text !== before) plans.push({ file, text, originalSha256: createHash('sha256').update(before).digest('hex'), adaptedSha256: createHash('sha256').update(text).digest('hex') });
}
const expected = { namespaceFiles: 17, tempFiles: 33, nativeCopyFiles: 5, hardlinkClassifier: 3 };
for (const [key, value] of Object.entries(expected)) if (counts[key] !== value) problems.push(`${key}: release expected ${value}, found ${counts[key]}`);
counts.changed = plans.length; counts.problems = problems.length;
if (problems.length) {
  console.error(JSON.stringify({ counts, problems }, null, 2)); process.exit(2);
}
if (!check) for (const plan of plans) fs.writeFileSync(plan.file, plan.text);
console.log(JSON.stringify({ mode: check ? 'check' : 'apply', release: metadata.version, fsSafe: safeMeta.version, counts,
  files: plans.map(({ file, originalSha256, adaptedSha256 }) => ({ file: path.relative(root, file), originalSha256, adaptedSha256 })) }, null, 2));
if (check && plans.length) process.exitCode = 3;
