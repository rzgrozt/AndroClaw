import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BrowserService, browserPageAddress } from '../../android/www/src/features/browser/browser.service.ts';
import { IntegrationsService, channelState } from '../../android/www/src/features/integrations/integrations.service.ts';

test('browser presentation keeps page metadata inert and controls only the existing local host API', async () => {
  assert.equal(browserPageAddress('https://user:secret@example.com/report?token=secret#private'), 'https://example.com/report');
  assert.equal(browserPageAddress('javascript:alert(1)'), 'Internal browser page');
  assert.equal(browserPageAddress('file:///data/private'), 'Internal browser page');
  const calls = [];
  const service = new BrowserService({ request: async (...args) => { calls.push(args); return {}; } });
  await service.control('start', 'profile-one');
  await service.control('stop', 'profile-one');
  assert.deepEqual(calls.map(call=>call[1]), ['start', 'stop'].map(action=>({ target: 'host', method: 'POST', path: `/${action}`, query: { profile: 'profile-one' }, timeoutMs: 20000 })));
});

test('channel status distinguishes an active plugin from a confirmed connection and account actions stay scoped', async () => {
  assert.equal(channelState({ accountId: 'one', running: true }), 'Running · connection not confirmed');
  assert.equal(channelState({ accountId: 'one', configured: true }), 'Configured · disconnected');
  assert.equal(channelState({ accountId: 'one', connected: true }), 'Connected');
  assert.equal(channelState({ accountId: 'one', lastError: 'Connection failed', connected: true }), 'Needs attention');
  const calls = [];
  const service = new IntegrationsService({ request: async (...args) => { calls.push(args); return {}; } });
  await service.account('stop', 'channel-one', 'account-one');
  assert.deepEqual(calls, [['channels.stop', { channel: 'channel-one', accountId: 'account-one' }]]);
});
