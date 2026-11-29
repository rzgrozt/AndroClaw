import type { GatewayClient } from '../../services/gateway/contracts'

export interface BrowserStatus {
  enabled: boolean
  running: boolean
  profile: string
  driver?: string
  detectedBrowser?: string | null
  chosenBrowser?: string | null
  detectError?: string | null
  attachOnly?: boolean
}
export interface BrowserTab {
  targetId: string
  title?: string
  url?: string
  type?: string
}
export class BrowserService {
  private client: GatewayClient
  constructor(client: GatewayClient) {
    this.client = client
  }
  control(action: 'start' | 'stop', profile: string) {
    return this.client.request('browser.request', {
      target: 'host',
      method: 'POST',
      path: `/${action}`,
      query: { profile },
      timeoutMs: 20_000,
    })
  }
}
/** Browser page metadata is text, never executable content or a privileged iframe. */
export function browserPageAddress(value = ''): string {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol)
      ? `${url.protocol}//${url.host}${url.pathname}`
      : url.protocol === 'about:' && url.pathname === 'blank'
        ? 'about:blank'
        : 'Internal browser page'
  } catch {
    return 'Address unavailable'
  }
}
