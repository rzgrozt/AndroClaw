import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HeartbeatService, heartbeatLabel } from '../../android/www/src/features/mind/heartbeat.service.ts';

test('background check-ins retain canonical event meaning and process-scoped control packets', async () => {
  assert.equal(heartbeatLabel(null), 'No check-in recorded');
  assert.equal(heartbeatLabel({ status: 'ok-empty' }), 'Checked · no update');
  assert.equal(heartbeatLabel({ status: 'failed' }), 'Check-in failed');
  const calls = [];
  const service = new HeartbeatService({ request: async (...args) => { calls.push(args); return { ok: true, enabled: args[1].enabled }; } });
  assert.deepEqual(await service.setEnabled(false), { ok: true, enabled: false });
  assert.deepEqual(await service.setEnabled(true), { ok: true, enabled: true });
  assert.deepEqual(calls, [['set-heartbeats', { enabled: false }], ['set-heartbeats', { enabled: true }]]);
});
