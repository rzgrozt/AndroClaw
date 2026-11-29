import assert from 'node:assert/strict';
import { test } from 'node:test';
import { externalMessageLink } from '../../android/www/src/features/assistant/messageLinks.ts';

test('streaming and canonical messages share the existing native HTTPS-only link boundary', () => {
  assert.equal(externalMessageLink('https://example.org/reference?q=one#two'), 'https://example.org/reference?q=one#two');
  for (const url of ['javascript:alert(1)', 'file:///data/private', 'content://private', 'intent://app', '//example.org', 'http://example.org', 'https://user:secret@example.org', '/local/page']) {
    assert.equal(externalMessageLink(url), '', url);
  }
});
