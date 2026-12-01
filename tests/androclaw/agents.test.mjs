import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AgentsService } from '../../android/www/src/features/agents/agents.service.ts';
import { AssistantService } from '../../android/www/src/features/assistant/assistant.service.ts';

test('assistant configuration leaves workspace allocation and unrelated settings with OpenClaw', async () => {
  const calls = [];
  const client = { request: async (...args) => { calls.push(args); return { agentId: 'research', key: 'agent:research:test' }; } };
  const agents = new AgentsService(client);
  await agents.create(' Research assistant ', '');
  assert.deepEqual(calls.at(-1), ['agents.create', { name: 'Research assistant' }]);
  await agents.update('research', ' Research ', undefined);
  assert.deepEqual(calls.at(-1), ['agents.update', { agentId: 'research', name: 'Research' }]);
  await agents.update('research', 'Research', '');
  assert.equal(calls.at(-1)[1].model, null, 'Explicit engine-default selection clears an override');
  await agents.update('research', 'Research', 'provider/model');
  assert.equal(calls.at(-1)[1].model, 'provider/model');
  await new AssistantService(client, () => 'creation-id').create('research');
  assert.deepEqual(calls.at(-1), ['sessions.create', { displayName: 'New conversation', agentId: 'research', permissionMode: 'guarded', idempotencyKey: 'creation-id' }]);
});

test('assistant refresh waits for canonical configuration adoption after an acknowledged save', async () => {
  let reads = 0;
  const agents = new AgentsService({ request: async (method, params) => {
    assert.equal(method, 'agents.list');
    assert.deepEqual(params, {});
    reads++;
    return { agents: reads === 1 ? [] : [{ id: 'research', name: 'Research', model: { primary: 'provider/model' } }] };
  } });
  await agents.waitForAgent('research', 'Research', 'provider/model');
  assert.equal(reads, 2);
});
