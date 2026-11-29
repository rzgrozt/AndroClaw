import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AssistantService } from '../../android/www/src/features/assistant/assistant.service.ts';

test('uncertain delivery retries once with the same key, independent of other sessions and changed drafts', async () => {
  const calls = [];
  let fail = true, sequence = 0;
  const service = new AssistantService({ request: async (method, params) => {
    calls.push({ method, params });
    if (fail) throw Error('Disconnected before acknowledgement');
    return { runId: 'canonical-run' };
  } }, () => `delivery-${++sequence}`);
  const draft = { text: ' Hello ', attachments: [] };
  await assert.rejects(service.send('a', draft));
  fail = false;
  await service.send('b', draft);
  assert.equal((await service.send('a', draft)).runId, 'canonical-run');
  assert.equal(calls[0].params.idempotencyKey, calls[2].params.idempotencyKey);
  assert.notEqual(calls[0].params.idempotencyKey, calls[1].params.idempotencyKey);
  await service.send('a', { ...draft, text: 'Changed' });
  assert.notEqual(calls[2].params.idempotencyKey, calls[3].params.idempotencyKey);
  assert.equal(calls[0].params.message, 'Hello');
  const recreated = new AssistantService({ request: async (method, params) => { calls.push({ method, params }); return {}; } });
  await recreated.send('a', { ...draft, deliveryId: 'persisted-delivery' });
  assert.equal(calls.at(-1).params.idempotencyKey, 'persisted-delivery');
});

test('branching cannot deliver until guarded permissions are applied; explicit default resets use null', async () => {
  const calls = [];
  let rejectGuard = true;
  const service = new AssistantService({ request: async (method, params) => {
    calls.push({ method, params });
    if (method === 'sessions.fork') return { sessionKey: 'branch', editorText: 'Retry this' };
    if (params.permissionMode && rejectGuard) throw Error('Guard refused');
    return {};
  } });
  await assert.rejects(service.fork('source', 'entry'), /Guard refused/);
  assert.equal(calls.some(call => call.method === 'chat.send'), false);
  rejectGuard = false;
  const fork = await service.fork('source', 'entry');
  await service.send(fork.key, fork.draft, true);
  assert.equal(calls.at(-1).params.expectedPermissionMode, 'guarded');
  await service.setModel('branch', '');
  assert.deepEqual(calls.at(-1), { method: 'sessions.patch', params: { key: 'branch', model: null } });
});
