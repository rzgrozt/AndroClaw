// Read-only protocol probe against an explicitly supplied, isolated test state directory.
// Never reads a user's default OpenClaw state or provider credentials.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import WebSocket from '../../android/www/node_modules/ws/wrapper.mjs';
import { GatewayProtocolClient, GatewayBrowserDeviceAuthLifecycle, MIN_CLIENT_PROTOCOL_VERSION, PROTOCOL_VERSION } from '../../android/www/node_modules/@openclaw/gateway-client/dist/browser.mjs';
const dir = process.argv[2];
if (!dir?.startsWith('/tmp/androclaw-')) throw new Error('An isolated /tmp/androclaw-* fixture is required');
const port = Number(process.argv[3] || 18789);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('A valid loopback port is required');
const cfg = JSON.parse(readFileSync(`${dir}/openclaw.json`, 'utf8'));
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const raw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
const identity = { deviceId: createHash('sha256').update(raw).digest('hex'), publicKey: raw.toString('base64url'), sign: async payload => sign(null, Buffer.from(payload), privateKey).toString('base64url') };
const auth = new GatewayBrowserDeviceAuthLifecycle({ loadIdentity: async () => identity, tokenStore: { load: () => null, store: () => {}, clear: () => {} } });
const info = { id: 'openclaw-control-ui', version: 'androclaw-probe', platform: 'android', mode: 'webchat' };
let resolveHello, rejectHello;
const hello = new Promise((resolve, reject) => { resolveHello = resolve; rejectHello = reject });
const client = new GatewayProtocolClient({
  createRequestId: randomUUID,
  createSocket: h => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`, { origin: 'https://appassets.androidplatform.net' });
    ws.on('open', h.open); ws.on('message', data => h.message(data.toString()));
    ws.on('close', (code, reason) => h.close(code, reason.toString())); ws.on('error', h.error);
    return { isOpen: () => ws.readyState === WebSocket.OPEN, send: data => ws.send(data), close: (code, reason) => ws.close(code, reason) };
  },
  buildConnectPlan: async ({ nonce, challengeTs }) => {
    const plan = await auth.buildPlan({ client: info, role: 'operator', defaultScopes: ['operator.admin','operator.read','operator.write','operator.approvals','operator.pairing'], token: cfg.gateway.auth.token, nonce, challengeTs });
    return { ...plan, params: { minProtocol: MIN_CLIENT_PROTOCOL_VERSION, maxProtocol: PROTOCOL_VERSION, client: info, role: plan.role, scopes: plan.scopes, device: plan.device, auth: plan.auth } };
  },
  buildConnectParams: plan => plan.params,
  onHello: resolveHello, onConnectError: rejectHello,
  resolveClose: () => ({ retry: false, notify: true }),
  handshake: { mode: 'require-challenge', timeoutMs: 15_000 }, reconnect: { initialMs: 800, multiplier: 1.7, maxMs: 15_000 },
});
const timer = setTimeout(() => { client.stop(); rejectHello(new Error('Gateway handshake timed out')) }, 20_000);
try {
  client.start();
  const response = await hello;
  console.log('Authenticated protocol:', response.protocol);
  console.log('Methods:', response.features.methods.filter(x => /chat\.|sessions\.|cron\.|automation|memory|agents\.files|skills\.|models\./.test(x)).join(', '));
  for (const [method, params] of [['health', {}], ['sessions.list', {}], ['models.list', {}], ['models.authStatus', {}], ['agents.files.list', { agentId: 'main' }], ['cron.list', {}]]) {
    if (!response.features.methods.includes(method)) { console.log(method, 'unavailable'); continue; }
    try {
      const value = await client.request(method, params);
      writeFileSync(`${dir}/probe-${method}.json`, JSON.stringify(value, null, 2), { mode: 0o600 });
      console.log(method, 'OK', value && typeof value === 'object' ? Object.keys(value).join(', ') : typeof value);
    } catch (error) { console.log(method, 'ERROR', error.message); }
  }
} finally { clearTimeout(timer); client.stop(); }
