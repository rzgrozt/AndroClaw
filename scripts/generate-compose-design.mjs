#!/usr/bin/env node
// Imports design data from the frozen React reference; requires npm ci only when regenerating.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const revision = 'cc65b4d09bb22817e444da6352a95d413ba6d602';
const source = path => execFileSync('git', ['show', `${revision}:${path}`], { cwd: root, encoding: 'utf8' });
const target = resolve(root, 'android/app/src/main/java/com/openclaw/android/compose/design/generated/ReferenceDesign.kt');
const css = source('android/www/src/styles/design/tokens.css');
const blocks = [...css.matchAll(/(?:^|\n)(:root(?:\[data-theme="dark"\])?)\s*\{([^}]+)\}/g)];
const themes = blocks.slice(0, 2).map(block => Object.fromEntries([...block[2].matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()])));
const entry = readFileSync(resolve(root, 'android/www/node_modules/lucide-react/dist/esm/lucide-react.mjs'), 'utf8');
const exports = new Map();
for (const match of entry.matchAll(/export \{ ([^}]+) \} from '\.\/(icons\/[^']+)'/g)) {
  for (const item of match[1].split(',')) {
    const name = item.trim().match(/default as (\w+)/)?.[1];
    if (name) exports.set(name, match[2]);
  }
}
const paths = execFileSync('git', ['ls-tree', '-r', '--name-only', revision, 'android/www/src'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
const names = new Set();
for (const path of paths.filter(p => /\.(ts|tsx)$/.test(p))) {
  for (const match of source(path).matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"]/gs)) {
    for (const item of match[1].split(',')) if (item.trim() && !item.trim().startsWith('type ')) names.add(item.trim().split(/\s+as\s+/)[0]);
  }
}
function pathData([tag, a]) {
  if (tag === 'path') return a.d;
  if (tag === 'circle') return `M${a.cx-a.r} ${a.cy}a${a.r} ${a.r} 0 1 0 ${a.r*2} 0a${a.r} ${a.r} 0 1 0 ${-a.r*2} 0`;
  if (tag === 'line') return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
  if (tag === 'polyline' || tag === 'polygon') {
    const points = a.points.trim().split(/[\s,]+/);
    if (points.length % 2) throw new Error('Invalid SVG points');
    return points.reduce((path, point, index) => path + (index % 2 ? ` ${point}` : `${index ? 'L' : 'M'}${point}`), '') + (tag === 'polygon' ? 'Z' : '');
  }
  if (tag === 'rect') {
    const x=Number(a.x||0), y=Number(a.y||0), w=Number(a.width), h=Number(a.height), r=Number(a.rx||0);
    return `M${x+r} ${y}H${x+w-r}Q${x+w} ${y} ${x+w} ${y+r}V${y+h-r}Q${x+w} ${y+h} ${x+w-r} ${y+h}H${x+r}Q${x} ${y+h} ${x} ${y+h-r}V${y+r}Q${x} ${y} ${x+r} ${y}Z`;
  }
  if (tag === 'ellipse') return `M${a.cx-a.rx} ${a.cy}a${a.rx} ${a.ry} 0 1 0 ${a.rx*2} 0a${a.rx} ${a.ry} 0 1 0 ${-a.rx*2} 0`;
  throw new Error(`Unsupported SVG element: ${tag}`);
}
const iconEntries=[];
for (const name of [...names].sort()) {
  const path = exports.get(name);
  if (!path) throw new Error(`Unresolved icon ${name}`);
  const { __iconData } = await import(pathToFileURL(resolve(root, 'android/www/node_modules/lucide-react/dist/esm', path)));
  iconEntries.push(`        ${JSON.stringify(name)} to listOf(${__iconData.node.map(node => JSON.stringify(pathData(node))).join(', ')})`);
}
const entries = values => Object.entries(values).map(([key,value]) => `        ${JSON.stringify(key)} to ${JSON.stringify(value)}`).join(',\n');
const text = `// Generated from ${revision}. Regenerate: node scripts/generate-compose-design.mjs\npackage com.openclaw.android.compose.design\n\ninternal object ReferenceDesign {\n    val light = mapOf(\n${entries(themes[0])},\n    )\n    val dark = light + mapOf(\n${entries(themes[1])},\n    )\n    val icons = mapOf(\n${iconEntries.join(',\n')},\n    )\n}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== text) throw new Error('Generated Compose design is out of date');
} else {
  mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, text);
}
console.log(`Verified ${names.size} original icons and both semantic token themes`);
