/** Official OpenClaw wire client, reconnect policy and device-token lifecycle. MIT upstream. */
import {
  GatewayProtocolClient, GatewayBrowserDeviceAuthLifecycle, GatewayChatStreamProjection,
  MIN_CLIENT_PROTOCOL_VERSION, PROTOCOL_VERSION,
  type ConnectParams, type EventFrame, type GatewayBrowserDeviceIdentity,
} from '@openclaw/gateway-client/browser'
import { getPublicKeyAsync, signAsync } from '@noble/ed25519'
import { native } from './native'

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function decode(value: string): Uint8Array {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
}
async function identity(): Promise<GatewayBrowserDeviceIdentity> {
  const storageKey = 'androclaw.device.private.v1'
  let privateKey = localStorage.getItem(storageKey)
  if (!privateKey) {
    privateKey = base64url(crypto.getRandomValues(new Uint8Array(32)))
    localStorage.setItem(storageKey, privateKey)
  }
  const key = decode(privateKey)
  const pub = await getPublicKeyAsync(key)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pub as BufferSource))
  return { deviceId: Array.from(digest, n => n.toString(16).padStart(2, '0')).join(''),
    publicKey: base64url(pub), sign: async payload => base64url(await signAsync(new TextEncoder().encode(payload), key)) }
}
export type GatewayStatus = 'offline' | 'connecting' | 'ready' | 'error'
type Listener = (event: EventFrame) => void

class AssistantGateway {
  status: GatewayStatus = 'offline'
  error = ''
  epoch = 0
  policy: { maxPayload?: number; attachments?: { maxBytes: number; maxImageBytes: number } } = {}
  private chatStreams = new GatewayChatStreamProjection()
  methods = new Set<string>()
  private client: GatewayProtocolClient<Awaited<ReturnType<GatewayBrowserDeviceAuthLifecycle['buildPlan']>> & { params: ConnectParams }> | null = null
  private listeners = new Set<Listener>()
  private generation = 0

  private changed() { window.dispatchEvent(new Event('androclaw:gateway')) }
  on(listener: Listener): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  supported(method: string): boolean { return this.methods.has(method) }
  async connect() {
    const generation = ++this.generation
    this.client?.stop()
    this.status = 'connecting'; this.error = ''; this.changed()
    try {
      const connection = await native<{ configured: boolean; token?: string; password?: string }>('connection')
      if (generation !== this.generation) return
      if (!connection.configured || (!connection.token && !connection.password)) { this.status = 'offline'; this.changed(); return }
      const lifecycle = new GatewayBrowserDeviceAuthLifecycle({ loadIdentity: identity,
        tokenStore: {
          load: ({ deviceId }) => { const value = localStorage.getItem(`androclaw.token.${deviceId}`); return value ? JSON.parse(value) : null },
          store: value => { localStorage.setItem(`androclaw.token.${value.deviceId}`, JSON.stringify({ token: value.token, scopes: value.scopes })) },
          clear: ({ deviceId }) => { localStorage.removeItem(`androclaw.token.${deviceId}`) },
        } })
      const clientInfo: ConnectParams['client'] = { id: 'openclaw-control-ui', version: 'androclaw-0.1.1', platform: 'android', mode: 'webchat', deviceFamily: 'Android' }
      this.client = new GatewayProtocolClient({
        createRequestId: () => crypto.randomUUID(),
        createSocket: handlers => {
          this.status = 'connecting'; this.chatStreams.clear(); this.changed()
          const socket = new WebSocket('ws://127.0.0.1:18789')
          socket.onopen = () => handlers.open()
          socket.onmessage = event => { if (typeof event.data === 'string') handlers.message(event.data) }
          socket.onclose = event => handlers.close(event.code, event.reason)
          socket.onerror = () => handlers.error(new Error('The local Gateway is not reachable.'))
          return { isOpen: () => socket.readyState === WebSocket.OPEN, send: data => socket.send(data), close: (code, reason) => socket.close(code, reason) }
        },
        buildConnectPlan: async ({ nonce, challengeTs, assertCurrent }) => {
          const plan = await lifecycle.buildPlan({ client: clientInfo, role: 'operator',
            defaultScopes: ['operator.admin', 'operator.read', 'operator.write', 'operator.approvals', 'operator.pairing'],
            token: connection.token, password: connection.password, nonce, challengeTs })
          assertCurrent()
          return { ...plan, params: { minProtocol: MIN_CLIENT_PROTOCOL_VERSION, maxProtocol: PROTOCOL_VERSION,
            client: clientInfo, role: plan.role, scopes: plan.scopes, device: plan.device, auth: plan.auth,
            caps: ['tool-events', 'approvals'] } }
        },
        buildConnectParams: plan => plan.params,
        onConnectHello: (hello, context) => lifecycle.acceptHello(hello, context.plan),
        onHello: hello => {
          this.policy = hello.policy
          this.epoch++; this.status = 'ready'; this.error = ''; this.methods = new Set(hello.features.methods); this.changed()
          this.listeners.forEach(listener => listener({ type: 'event', event: 'androclaw.reconnected', payload: {} }))
        },
        onEvent: event => {
          const projected = this.chatStreams.project(event)
          if (projected.missingBaseline) this.listeners.forEach(listener => listener({ type: 'event', event: 'androclaw.gap', payload: {} }))
          this.listeners.forEach(listener => listener(projected.event))
        },
        onGap: () => this.listeners.forEach(listener => listener({ type: 'event', event: 'androclaw.gap', payload: {} })),
        onConnectError: () => { this.status = 'error'; this.error = 'The local Gateway could not finish connecting. Check runtime status and retry.'; this.changed() },
        resolveClose: () => ({ retry: true, notify: true }),
        onClose: () => { this.status = 'offline'; this.changed() },
        handshake: { mode: 'require-challenge', timeoutMs: 15_000 },
        reconnect: { initialMs: 800, multiplier: 1.7, maxMs: 15_000 },
        requestTimeoutMs: 30_000,
      })
      this.client.start()
    } catch (error) {
      if (generation !== this.generation) return
      this.status = 'error'; this.error = error instanceof Error ? error.message : 'Cannot connect to the assistant.'; this.changed()
    }
  }
  request<T = unknown>(method: string, params: unknown = {}, options?: { timeoutMs?: number | null; signal?: AbortSignal }): Promise<T> {
    if (!this.client?.connected) return Promise.reject(new Error('The assistant is offline. Start the runtime and retry.'))
    if (this.policy.maxPayload && new TextEncoder().encode(JSON.stringify({ type: 'req', id: '0'.repeat(64), method, params })).byteLength > this.policy.maxPayload) {
      return Promise.reject(new Error('This request exceeds the Gateway message limit. Remove an attachment or use a smaller file.'))
    }
    return this.client.request<T>(method, params, options)
  }
  disconnect() { this.generation++; this.client?.stop(); this.client = null; this.status = 'offline'; this.changed() }
}
export const gateway = new AssistantGateway()
