import assert from 'node:assert/strict';
import { test } from 'node:test';
import { visibleWorkspacePath, checkedWorkspacePath } from '../../android/www/src/features/workspace/workspacePaths.ts';
import { WorkspaceService } from '../../android/www/src/features/workspace/workspace.service.ts';

test('workspace browsing stays relative and excludes hidden and runtime credential paths', async () => {
  assert.equal(visibleWorkspacePath('reports/Quarterly plan.md'), 'reports/Quarterly plan.md');
  assert.equal(visibleWorkspacePath(''), '');
  const calls = [];
  const client = { request: async (...args) => { calls.push(args); return {}; } };
  const service = new WorkspaceService(client);
  for (const path of ['/data/private', '../outside', 'reports/../secret', 'reports\\secret', '.env', 'nested/.git/config', 'openclaw.json', 'auth-profiles.json', 'key.pem', 'bad\0name']) {
    assert.equal(visibleWorkspacePath(path), null);
    assert.throws(() => checkedWorkspacePath(path));
    assert.throws(() => service.preview('main', path));
  }
  assert.equal(calls.length, 0, 'Rejected paths cannot reach the Gateway');
  await service.preview('main', 'reports/plan.md');
  assert.deepEqual(calls[0], ['agents.workspace.get', { agentId: 'main', path: 'reports/plan.md' }]);
});
