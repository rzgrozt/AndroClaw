import type { GatewayClient } from '../../services/gateway/contracts'

export interface ChannelAccount {
  accountId: string
  name?: string
  enabled?: boolean
  configured?: boolean
  linked?: boolean
  running?: boolean
  connected?: boolean
  lastError?: string | null
  lastInboundAt?: number | null
  lastOutboundAt?: number | null
  dmPolicy?: string
}
export interface ChannelStatus {
  channelOrder: string[]
  channelLabels: Record<string, string>
  channelAccounts: Record<string, ChannelAccount[]>
  partial?: boolean
  statusIssues?: {
    channel: string
    accountId: string
    kind: string
    message: string
    fix?: string
  }[]
}
export type ChannelAction = 'start' | 'stop' | 'logout'
export class IntegrationsService {
  private client: GatewayClient
  constructor(client: GatewayClient) {
    this.client = client
  }
  account(action: ChannelAction, channel: string, accountId: string) {
    return this.client.request(`channels.${action}`, { channel, accountId })
  }
}

export function channelState(account: ChannelAccount): string {
  if (account.lastError) return 'Needs attention'
  if (account.enabled === false) return 'Disabled'
  if (account.connected === true) return 'Connected'
  if (account.running === true) return 'Running · connection not confirmed'
  if (account.linked === false) return 'Sign-in required'
  if (account.configured === false) return 'Not configured'
  if (account.configured === true || account.linked === true)
    return 'Configured · disconnected'
  return 'No connection state reported'
}
