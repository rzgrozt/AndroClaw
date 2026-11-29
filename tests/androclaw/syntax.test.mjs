import assert from 'node:assert/strict';
import { test } from 'node:test';
import { highlightCode } from '../../android/www/src/features/assistant/syntax.ts';

const flatten = nodes => nodes.map(node => node.type === 'text' ? node.value : flatten(node.children || [])).join('');
test('syntax highlighting preserves exact source and emits virtual spans rather than executable HTML', () => {
  for (const [language, source] of [['typescript', 'const value: string = "hello";\n'], ['html', '<img src=x onerror="alert(1)"><script>alert(2)</script>']]) {
    const nodes = highlightCode(source, language);
    assert.ok(nodes); assert.equal(flatten(nodes), source);
    function safe(items) { for (const node of items) { assert.ok(node.type === 'text' || node.tagName === 'span'); if (node.children) safe(node.children); } }
    safe(nodes);
  }
  assert.equal(highlightCode('source', 'unsupported-language'), null);
  assert.equal(highlightCode('x'.repeat(50001), 'typescript'), null);
});
