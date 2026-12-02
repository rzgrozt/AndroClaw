import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseProductRoute, routePath } from '../../android/www/src/app/navigation/routes.ts';

test('nested settings and encoded canonical notification targets round-trip through hash routes', () => {
  for (const route of [
    { destination: 'settings', panel: 'appearance' },
    { destination: 'workspace', section: 'skills' },
    { destination: 'workspace', section: 'plugins' },
    { destination: 'workspace', section: 'files', workspacePath: 'reports/My plan.md', workspaceAgentId: 'research' },
    { destination: 'assistant', sessionKey: 'agent:main:a/b?c#d' },
    { destination: 'activity', jobId: 'task/one', approvalId: 'request?two' },
  ]) {
    const parsed = parseProductRoute('#' + routePath(route));
    for (const [key, value] of Object.entries(route)) assert.equal(parsed[key], value);
  }
});

test('unknown destinations and subpages fail to a usable page; malformed target data cannot become routes', () => {
  assert.equal(parseProductRoute('/mindful').destination, 'assistant');
  assert.equal(parseProductRoute('/settings/unknown').panel, undefined);
  assert.equal(parseProductRoute('/workspace/unknown').section, 'files');
  assert.equal(parseProductRoute('/assistant?session=%00secret').sessionKey, undefined);
  assert.equal(parseProductRoute('/activity?job=' + 'x'.repeat(2049)).jobId, undefined);
});
