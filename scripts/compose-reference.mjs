#!/usr/bin/env node
// Immutable source/APK inventory. Never derives expected values from the native implementation.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const revision = 'cc65b4d09bb22817e444da6352a95d413ba6d602';
const destination = resolve(root, 'docs/androclaw/compose/reference.json');
const git = (...args) => execFileSync('git', args, { cwd: root });
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const paths = git('ls-tree', '-r', '--name-only', revision, 'android/www/src', 'android/www/package-lock.json', 'android/www/vite.config.ts', 'android/app/src/main/assets/www').toString().trim().split('\n');
const files = Object.fromEntries(paths.map(path => [path, sha256(git('show', `${revision}:${path}`))]));
const fixture = git('show', `${revision}:android/www/src/development/fixtures.ts`).toString();
const scenarios = [...fixture.match(/export const scenarios = \[([^\]]+)\]/s)[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
const reference = {
  revision,
  apk: { path: 'output/v0.2/AndroClaw-0.2.apk', bytes: 9904581, sha256: '9f0fc4bc7a090139629a1d06480dd9945e47234f1cbedfed8ae298d3b3175e07' },
  viewportWidths: [320, 411, 900, 1280], themes: ['light', 'dark'], apiLevels: [24, 30, 31, 36],
  scenarios,
  destinations: ['Assistant', 'Activity', 'Mind', 'Workspace', 'Settings'],
  settingsPanels: ['providers', 'appearance', 'notifications', 'voice', 'privacy', 'runtime', 'storage', 'backup', 'diagnostics', 'tools', 'about'],
  requiredComponents: ['ambient', 'glass', 'typography', 'icons', 'buttons', 'fields', 'switch', 'segmented', 'setting-row', 'cards', 'status', 'dock', 'rail', 'header', 'composer', 'sheet', 'history', 'model-picker', 'confirmation', 'markdown', 'code', 'attachments', 'tools', 'approvals', 'schedule-fields', 'agent-manager', 'skill-catalog', 'provider-sign-in', 'onboarding', 'native-terminal'],
  files,
};
const encoded = JSON.stringify(reference, null, 2) + '\n';
if (process.argv.includes('--write')) {
  if (existsSync(destination)) throw new Error('Reference already exists; refusing to replace frozen expectations');
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, encoded);
} else if (readFileSync(destination, 'utf8') !== encoded) throw new Error('Frozen source reference mismatch');
const apk = resolve(root, reference.apk.path);
if (existsSync(apk) && sha256(readFileSync(apk)) !== reference.apk.sha256) throw new Error('Reference APK digest mismatch');
console.log(`Verified ${paths.length} frozen files and ${scenarios.length} scenarios at ${revision.slice(0, 7)}`);
