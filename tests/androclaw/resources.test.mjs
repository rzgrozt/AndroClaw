import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resourceView } from '../../android/www/src/state/resources/resourceView.ts';

test('resource states distinguish failed unavailable and offline information from empty data', () => {
  assert.equal(resourceView({}, 'a', 0, { status: 'ready' }, true, true).status, 'loading');
  assert.equal(resourceView({ owner: 'a', revision: 0, data: [] }, 'a', 0, { status: 'ready' }, true, true).status, 'ready');
  const failed = resourceView({ owner: 'a', revision: 0, error: 'Read failed' }, 'a', 0, { status: 'ready' }, true, true);
  assert.equal(failed.status, 'error'); assert.equal(failed.data, undefined);
  const offline = resourceView({}, 'a', 0, { status: 'offline' }, true, true);
  assert.equal(offline.pending, false); assert.match(offline.error, /Reconnect/);
  assert.equal(resourceView({}, 'a', 0, { status: 'ready' }, true, false).status, 'unavailable');
});

test('cached projections remain scoped to their owner and hidden pages do not show active loading', () => {
  const cached = { owner: 'epoch-1:agent-a', revision: 0, data: ['Agent A'] };
  const refresh = resourceView(cached, cached.owner, 1, { status: 'ready' }, true, true);
  assert.deepEqual(refresh.data, ['Agent A']); assert.equal(refresh.refreshing, true);
  assert.equal(resourceView(cached, 'epoch-1:agent-b', 0, { status: 'ready' }, true, true).data, undefined);
  assert.equal(resourceView(cached, 'epoch-2:agent-a', 0, { status: 'offline' }, true, true).data, undefined);
  assert.equal(resourceView(cached, cached.owner, 0, { status: 'ready' }, false, true).status, 'idle');
});
