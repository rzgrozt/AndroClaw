import type { GatewayClient } from '../../services/gateway/contracts'

export interface HeartbeatEvent {
  ts: number
  status: 'sent' | 'ok-empty' | 'ok-token' | 'skipped' | 'failed'
  preview?: string
  durationMs?: number
  reason?: string
  message?: string
}
export class HeartbeatService {
  private client: GatewayClient
  constructor(client: GatewayClient) {
    this.client = client
  }
  setEnabled(enabled: boolean) {
    return this.client.request<{ ok: boolean; enabled: boolean }>(
      'set-heartbeats',
      { enabled },
    )
  }
}
export function heartbeatLabel(event: HeartbeatEvent | null | undefined) {
  if (!event) return 'No check-in recorded'
  return (
    {
      sent: 'Update delivered',
      'ok-empty': 'Checked · no update',
      'ok-token': 'Checked · no update',
      skipped: 'Skipped',
      failed: 'Check-in failed',
    }[event.status] || event.status
  )
}
