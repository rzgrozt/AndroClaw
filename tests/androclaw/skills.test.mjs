import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waitForSkillPreference } from '../../android/www/src/features/skills/skills.service.ts';

test('skill preference rereads survive delayed canonical config adoption and stay scoped', async () => {
  const signal = new AbortController().signal;
  const calls = [];
  await waitForSkillPreference({ request: async (method, params, options) => {
    calls.push({ method, params });
    assert.equal(options.signal, signal);
    return { skills: [{ skillKey: 'canonical-skill', disabled: calls.length > 1 }] };
  } }, 'research', 'canonical-skill', false, signal);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], { method: 'skills.status', params: { agentId: 'research' } });
  const aborted = new AbortController(); aborted.abort();
  await assert.rejects(waitForSkillPreference({ request: async () => assert.fail('Stale owner must not read') }, 'other', 'canonical-skill', true, aborted.signal), { name: 'AbortError' });
});
