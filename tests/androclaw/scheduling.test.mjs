import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSchedule, draftFromSchedule, newScheduleDraft, scheduleLabel } from '../../android/www/src/features/activity/schedule.ts';
import { ActivityService } from '../../android/www/src/features/activity/activity.service.ts';

test('schedule forms express canonical recurrence and explicit timezone without a frontend scheduler', () => {
  const draft = { ...newScheduleDraft(), timezone: 'Europe/Istanbul', clock: '08:45' };
  for (const [change, expr] of [
    [{ repeat: 'daily' }, '45 8 * * *'],
    [{ repeat: 'weekly', weekdays: [2] }, '45 8 * * 2'],
    [{ repeat: 'weekdays', weekdays: [5, 1, 3, 1] }, '45 8 * * 1,3,5'],
    [{ repeat: 'monthly', monthDay: 31 }, '45 8 31 * *'],
    [{ repeat: 'cron', expression: '0 */2 * * 1-5' }, '0 */2 * * 1-5'],
  ]) {
    const schedule = buildSchedule({ ...draft, ...change });
    assert.deepEqual(schedule, { kind: 'cron', expr, tz: 'Europe/Istanbul' });
    assert.match(scheduleLabel(schedule), /Europe\/Istanbul/);
    assert.deepEqual(buildSchedule(draftFromSchedule(schedule)), schedule);
  }
  assert.deepEqual(buildSchedule({ ...draft, repeat: 'interval', interval: 2, intervalUnit: 'hours' }), { kind: 'every', everyMs: 7200000 });
  assert.throws(() => buildSchedule({ ...draft, repeat: 'once', once: 'invalid' }));
  assert.throws(() => buildSchedule({ ...draft, repeat: 'daily', timezone: 'Invalid/Timezone' }));
  assert.throws(() => buildSchedule({ ...draft, repeat: 'weekdays', weekdays: [] }));
});

test('editing patches only intended job fields and retains the canonical revision guard', async () => {
  const calls = [];
  const service = new ActivityService({ request: async (...args) => { calls.push(args); return {}; } });
  const schedule = { kind: 'cron', expr: '0 9 * * 1-5', tz: 'UTC', staggerMs: 30000 };
  const job = { id: 'canonical-job', name: 'Existing', configRevision: 'revision-7', schedule };
  await service.update(job, ' Updated ', undefined, schedule);
  assert.deepEqual(calls[0], ['cron.update', { id: job.id, expectedConfigRevision: 'revision-7', patch: { name: 'Updated', schedule } }]);
  await service.update(job, 'Updated', ' New instructions ', schedule);
  assert.deepEqual(calls[1][1].patch.payload, { kind: 'agentTurn', message: 'New instructions' });
  await service.create(' New task ', ' Instructions ', schedule);
  assert.equal(calls[2][0], 'cron.add');
  assert.deepEqual(calls[2][1].payload, { kind: 'agentTurn', message: 'Instructions' });
  assert.equal(calls[2][1].delivery.mode, 'none');
});
