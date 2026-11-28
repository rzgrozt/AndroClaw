// Official SDK against the isolated emulator's real debug Gateway. Credentials stay in memory.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import WebSocket from '../../android/www/node_modules/ws/wrapper.mjs';
import { GatewayProtocolClient, GatewayBrowserDeviceAuthLifecycle, MIN_CLIENT_PROTOCOL_VERSION, PROTOCOL_VERSION } from '../../android/www/node_modules/@openclaw/gateway-client/dist/browser.mjs';
import { adb, waitDebugApp } from './android-webview.mjs';

export async function connectDebugGateway({ backend = false } = {}) {
  assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'Integration writes are emulator-only');
  const page = await waitDebugApp();
  let connection;
  try { connection = (await page.native('connection')).value; } finally { page.close(); }
  assert.equal(connection?.configured, true);
  const port = adb('forward', 'tcp:0', 'tcp:18789');
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const raw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  const identity = { deviceId: createHash('sha256').update(raw).digest('hex'), publicKey: raw.toString('base64url'), sign: async payload => sign(null, Buffer.from(payload), privateKey).toString('base64url') };
  const auth = new GatewayBrowserDeviceAuthLifecycle({ loadIdentity: async () => identity, tokenStore: { load: () => null, store: () => {}, clear: () => {} } });
  const info = { id: backend ? 'gateway-client' : 'openclaw-control-ui', version: 'androclaw-integration', platform: 'android', mode: backend ? 'backend' : 'webchat' };
  const listeners = new Set();
  let resolve, reject;
  const ready = new Promise((yes, no) => { resolve = yes; reject = no; });
  const client = new GatewayProtocolClient({
    createRequestId: randomUUID,
    createSocket: handlers => {
      const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin: 'https://appassets.androidplatform.net' });
      socket.on('open', handlers.open); socket.on('message', data => handlers.message(data.toString()));
      socket.on('close', (code, reason) => handlers.close(code, reason.toString())); socket.on('error', handlers.error);
      return { isOpen: () => socket.readyState === WebSocket.OPEN, send: data => socket.send(data), close: (code, reason) => socket.close(code, reason) };
    },
    buildConnectPlan: async ({ nonce, challengeTs }) => {
      if (backend) return { params: { minProtocol: MIN_CLIENT_PROTOCOL_VERSION, maxProtocol: PROTOCOL_VERSION, client: info, role: 'operator', scopes: ['operator.read', 'operator.approvals'], auth: { ...(connection.token ? { token: connection.token } : {}), ...(connection.password ? { password: connection.password } : {}) }, caps: ['approvals', 'health-summary'] } };
      const plan = await auth.buildPlan({ client: info, role: 'operator', defaultScopes: ['operator.admin', 'operator.read', 'operator.write', 'operator.approvals', 'operator.pairing'], token: connection.token, password: connection.password, nonce, challengeTs });
      return { ...plan, params: { minProtocol: MIN_CLIENT_PROTOCOL_VERSION, maxProtocol: PROTOCOL_VERSION, client: info, role: plan.role, scopes: plan.scopes, device: plan.device, auth: plan.auth, caps: ['tool-events'] } };
    },
    buildConnectParams: plan => plan.params,
    onHello: hello => resolve(hello), onEvent: event => listeners.forEach(listener => listener(event)),
    onConnectError: error => { if (error.code && !['UNAVAILABLE', 'ECONNRESET', 'ECONNREFUSED'].includes(error.code)) reject(new Error(`Gateway handshake failed: ${error.code}`)); },
    resolveClose: () => ({ retry: true, notify: true }), handshake: { mode: 'require-challenge', timeoutMs: 15000 },
    reconnect: { initialMs: 500, multiplier: 1.5, maxMs: 5000 },
  });
  const timer = setTimeout(() => reject(new Error('Gateway integration handshake timed out')), 90000);
  try {
    client.start(); const hello = await ready;
    return { hello, request: (method, params = {}) => client.request(method, params),
      on: listener => { listeners.add(listener); return () => listeners.delete(listener); },
      close: () => { client.stop(); adb('forward', '--remove', `tcp:${port}`); } };
  } catch (error) { client.stop(); adb('forward', '--remove', `tcp:${port}`); throw error; }
  finally { clearTimeout(timer); }
}
