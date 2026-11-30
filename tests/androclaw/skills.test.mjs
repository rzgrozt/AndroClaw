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

test('shared pending requests prevent duplicate operations across catalog mounts', async () => {
  const { createSkillOperations } = await import('../../android/www/src/features/skills/skills.operations.ts');
  const operations = createSkillOperations();
  let finish;
  const first = operations.perform('Installing declared dependencies', () => new Promise(resolve=>{ finish=resolve; }));
  assert.equal(operations.snapshot().busy, true);
  assert.equal(await operations.perform('Duplicate', async()=>assert.fail('Must not start a second operation')), false);
  finish('Installer completed; readiness is canonical.');
  assert.equal(await first, true);
  assert.equal(operations.snapshot().busy, false);
  assert.equal(operations.snapshot().revision, 1);
  assert.equal(await operations.perform('Unavailable', async()=>{ throw Error('Installer unavailable'); }), false);
  assert.match(operations.snapshot().error, /Installer unavailable/);
});

test('dependency installation retains the advertised installer and engine policy', async () => {
  const { installSkillDependencies } = await import('../../android/www/src/features/skills/skills.service.ts');
  const calls = [];
  await installSkillDependencies({ request: async (...args)=>{ calls.push(args); return { ok: true }; } }, 'research', 'declared-skill', 'node-installer');
  assert.deepEqual(calls, [['skills.install', { agentId: 'research', name: 'declared-skill', installId: 'node-installer', timeoutMs: 180000 }, { timeoutMs: 190000 }]]);
});
