import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capabilityGroups, completeReview, installReviewReady, credentialOwned, mutationNotice, PluginActionError, PluginsService } from '../../android/www/src/features/plugins/plugins.service.ts';
import { createPluginOperations } from '../../android/www/src/features/plugins/plugins.operations.ts';

const path = ['plugins', 'entries', 'calendar', 'config', 'apiKey'];
function review(extra = {}) {
  return {
    ok: true, plugin: { id: 'calendar', name: 'Calendar', version: '1.2.3', installed: true, enabled: false },
    declared: { ...Object.fromEntries(capabilityGroups.map(key => [key, []])), tools: ['calendar.lookup'], channels: ['calendar-channel'], providers: ['calendar-provider'] },
    reviewToken: 'fixture-review-token', source: { kind: 'clawhub', packageName: 'publisher/calendar', integrity: 'sha512-fixture-integrity' },
    trust: { disposition: 'clean' }, credentials: [{ path, label: 'Calendar key', status: 'missing' }], ...extra,
  };
}
function remoteReview(extra = {}) {
  return review({ source: { kind: 'clawhub', packageName: 'publisher/calendar' }, reviewToken: undefined, declaredSurfaceStatus: 'partial', catalog: { detail: { selectedRelease: { version: '1.2.3' }, downloadability: { status: 'unknown' } } }, ...extra });
}
const applied = (plugin = review().plugin) => ({ ok: true, plugin, restartRequired: false, runtime: { operationId: 'fixture-operation', generation: 2, pluginIds: ['calendar'] } });
function client(handler) {
  const calls = [];
  return { calls, request: async (method, params, options) => { calls.push({ method, params, options }); return handler(method, params, options); } };
}

test('only a complete current reviewed surface can authorize activation or installation', () => {
  assert.equal(completeReview(review()), true);
  for (const data of [{ reviewToken: undefined }, { declaredSurfaceStatus: 'partial' }, { trust: { disposition: 'blocked' } }, { trust: { pending: true } }, { trust: { stale: true } }, { declared: {} }]) assert.equal(completeReview(review(data)), false);
});

test('activation preserves allowlist policy and sends only the explicit current consent token', async () => {
  const rpc = client(() => applied({ ...review().plugin, enabled: true }));
  const service = new PluginsService(rpc);
  await assert.rejects(service.setEnabled(review(), true, false), PluginActionError);
  assert.equal(rpc.calls.length, 0);
  await service.setEnabled(review(), true, true);
  assert.deepEqual(rpc.calls[0].params, { pluginId: 'calendar', enabled: true, allowlistPolicy: 'preserve', acknowledgeCapabilities: { reviewToken: 'fixture-review-token' } });
  assert.equal(rpc.calls[0].method, 'plugins.setEnabled');
});

test('revoking an installed plugin remains possible when its capability review is incomplete', async () => {
  const rpc = client(() => applied());
  await new PluginsService(rpc).setEnabled(review({ reviewToken: undefined }), false, false);
  assert.equal(rpc.calls[0].params.enabled, false);
  assert.equal('acknowledgeCapabilities' in rpc.calls[0].params, false);
});

test('registry installation pins the inspected source and release without counterfeit capability consent', async () => {
  const rpc = client(method => method === 'plugins.list' ? { plugins: [] } : applied());
  await new PluginsService(rpc).install({ source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3' }, remoteReview(), true, false);
  assert.deepEqual(rpc.calls[1].params, { source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3', expectedPluginId: 'calendar', enable: false, mode: 'install' });
  assert.equal(rpc.calls[1].options.timeoutMs, 300000);
});

test('update mode comes from fresh canonical installed state rather than remote inspection defaults', async () => {
  const rpc = client(method => method === 'plugins.list' ? { plugins: [{ id: 'calendar', installed: true }] } : applied());
  await new PluginsService(rpc).install({ source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3' }, remoteReview({ plugin: { ...review().plugin, installed: false } }), true, false);
  assert.equal(rpc.calls[1].params.mode, 'update');
});

test('changed release identity, missing consent and blocked trust cannot reach an install mutation', async () => {
  const rpc = client(() => assert.fail('Must not mutate'));
  const service = new PluginsService(rpc);
  for (const [target, data, ack] of [
    [{ source: 'clawhub', packageName: 'other/package', version: '1.2.3' }, review(), true],
    [{ source: 'clawhub', packageName: 'publisher/calendar', version: '9.0.0' }, review(), true],
    [{ source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3' }, review(), false],
    [{ source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3' }, review({ trust: { disposition: 'blocked' } }), true],
  ]) await assert.rejects(service.install(target, data, ack, true), PluginActionError);
  assert.equal(rpc.calls.length, 0);
});

test('package policy acknowledgements are never silently supplied', async () => {
  const rpc = client(method => method === 'plugins.list' ? { plugins: [] } : applied());
  const target = { source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3' };
  const inspected = remoteReview({ trust: { disposition: 'review-required' } });
  await assert.rejects(new PluginsService(rpc).install(target, inspected, true, false), /policy findings/);
  assert.equal(rpc.calls.length, 0);
  await new PluginsService(rpc).install(target, inspected, true, true);
  assert.equal(rpc.calls[1].params.acknowledgeInstallPolicyWarning, true);
  assert.equal('force' in rpc.calls[1].params, false);
});

test('official catalog installs use the canonical official source and pin it', async () => {
  const rpc = client(method => method === 'plugins.list' ? { plugins: [] } : applied());
  await new PluginsService(rpc).install({ pluginId: 'calendar' }, review({ source: { kind: 'official-catalog' } }), true, false);
  assert.equal(rpc.calls[1].params.source, 'official');
  assert.equal(rpc.calls[1].params.pin, true);
  assert.equal('spec' in rpc.calls[1].params, false);
});

test('missing or mismatched runtime receipts never become a success notice', async () => {
  for (const result of [{ ok: true }, { ...applied(), runtime: undefined }, { ...applied(), runtime: { operationId: 'x', generation: -1, pluginIds: ['calendar'] } }, { ...applied(), runtime: { operationId: 'x', generation: 1, pluginIds: 'calendar' } }, { ...applied(), runtime: { operationId: 'x', generation: 1, pluginIds: ['other'] } }, applied({ ...review().plugin, enabled: true })]) {
    await assert.rejects(new PluginsService(client(() => result)).setEnabled(review(), false, false), PluginActionError);
  }
  assert.match(mutationNotice({ ...applied(), restartRequired: true }), /Restart/);
});

test('removal preserves the explicit file choice and validates the removed canonical identity', async () => {
  const rpc = client(() => ({ ...applied(), pluginId: 'calendar' }));
  await new PluginsService(rpc).uninstall(review(), true);
  assert.deepEqual(rpc.calls[0].params, { pluginId: 'calendar', keepFiles: true });
  await assert.rejects(new PluginsService(client(() => ({ ...applied(), pluginId: 'other' }))).uninstall(review(), false), PluginActionError);
});

test('credential edits stay within declared plugin, channel and provider namespaces', () => {
  assert.equal(credentialOwned(review(), path), true);
  assert.equal(credentialOwned(review(), ['channels', 'calendar-channel', 'botToken']), true);
  assert.equal(credentialOwned(review(), ['models', 'providers', 'calendar-provider', 'apiKey']), true);
  for (const segments of [['plugins', 'entries', 'other', 'config', 'apiKey'], ['tools', 'exec', 'security'], ['channels', 'other', 'token'], ['models', 'providers', 'other', 'key'], ['plugins', 'entries', 'calendar', 'config', '__proto__'], ['plugins', 'entries', 'calendar', 'config', 0]]) assert.equal(credentialOwned(review(), segments), false);
});

function credentialClient(extra = {}) {
  return client(method => {
    if (method === 'plugins.inspect') return extra.review || review();
    if (method === 'config.get') return { hash: 'fixture-config-revision' };
    if (method === 'plugins.credentials.inspect') return { baseHash: extra.baseHash || 'fixture-config-revision', credential: { kind: extra.kind || 'missing' } };
    if (method === 'config.patch') return { ok: true };
    assert.fail('Unexpected method');
  });
}

test('saving a credential verifies declaration and revision without revealing or copying other configuration', async () => {
  const rpc = credentialClient();
  await new PluginsService(rpc).saveCredential(review(), review().credentials[0], 'fixture-credential');
  assert.deepEqual(rpc.calls.map(call => call.method), ['plugins.inspect', 'config.get', 'plugins.credentials.inspect', 'config.patch']);
  assert.deepEqual(rpc.calls[2].params, { pluginId: 'calendar', path, baseHash: 'fixture-config-revision', reveal: false });
  assert.deepEqual(JSON.parse(rpc.calls[3].params.raw), { plugins: { entries: { calendar: { config: { apiKey: 'fixture-credential' } } } } });
  assert.equal(rpc.calls[3].params.baseHash, 'fixture-config-revision');
});

test('environment variables and secret references cannot be overwritten or removed by credential forms', async () => {
  for (const kind of ['environment', 'reference']) {
    const rpc = credentialClient({ kind });
    await assert.rejects(new PluginsService(rpc).saveCredential(review(), review().credentials[0], 'fixture'), /environment variable or secret reference/);
    assert.equal(rpc.calls.some(call => call.method === 'config.patch'), false);
  }
});

test('stale revisions and changed credential declarations fail before configuration writes', async () => {
  for (const rpc of [credentialClient({ baseHash: 'changed' }), credentialClient({ review: review({ credentials: [] }) }), credentialClient({ review: review({ trust: { disposition: 'blocked' } }) })]) {
    await assert.rejects(new PluginsService(rpc).saveCredential(review(), review().credentials[0], 'fixture'), PluginActionError);
    assert.equal(rpc.calls.some(call => call.method === 'config.patch'), false);
  }
});

test('only a confirmed inline credential can be removed with a scoped null patch', async () => {
  const rpc = credentialClient({ kind: 'literal' });
  await new PluginsService(rpc).saveCredential(review(), review().credentials[0], null);
  assert.equal(JSON.parse(rpc.calls.at(-1).params.raw).plugins.entries.calendar.config.apiKey, null);
  const missing = credentialClient();
  await assert.rejects(new PluginsService(missing).saveCredential(review(), review().credentials[0], null), /no saved inline credential/);
  assert.equal(missing.calls.some(call => call.method === 'config.patch'), false);
});

test('operations survive view remounts, prevent duplicates and never retry an uncertain mutation', async () => {
  const operations = createPluginOperations();
  let finish, calls = 0;
  const first = operations.perform('Installing…', () => { calls++; return new Promise(resolve => { finish = resolve; }); });
  assert.equal(operations.snapshot().busy, true);
  assert.equal(await operations.perform('Duplicate', async () => assert.fail()), false);
  finish('Applied'); await first;
  assert.equal(calls, 1); assert.equal(operations.snapshot().revision, 1);
  assert.equal(await operations.perform('Unknown result', async () => { throw Error('CANARY_NEVER_DISPLAY'); }), false);
  assert.equal(operations.snapshot().error.includes('CANARY_NEVER_DISPLAY'), false);
  assert.match(operations.snapshot().error, /No automatic retry/);
});

test('partial registry summaries authorize a source-reviewed install but never counterfeit installed capability consent', async () => {
  const target = { source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3' };
  const inspected = remoteReview();
  assert.equal(completeReview(inspected), false);
  assert.equal(installReviewReady(target, inspected), true);
  const rpc = client(method => method === 'plugins.list' ? { plugins: [] } : applied());
  await new PluginsService(rpc).install(target, inspected, true, false);
  assert.equal('acknowledgeCapabilities' in rpc.calls[1].params, false);
  assert.equal(rpc.calls[1].params.version, '1.2.3');
  assert.equal(installReviewReady(target, remoteReview({ catalog: { detail: { downloadability: { status: 'unavailable' } } } })), false);
});

test('artifact integrity remains an install precondition when the engine provides it', async () => {
  const rpc = client(method => method === 'plugins.list' ? { plugins: [] } : applied());
  await new PluginsService(rpc).install({ source: 'clawhub', packageName: 'publisher/calendar', version: '1.2.3' }, review(), true, false);
  assert.equal(rpc.calls[1].params.expectedIntegrity, 'sha512-fixture-integrity');
});
