/** Read-only payloads verified against OpenClaw v2026.10.2 doctor handlers. */
export interface ConsolidationPhase {
  enabled: boolean
  cron?: string
  managedCronPresent?: boolean
  nextRunAtMs?: number
}
export interface MemoryStatus {
  agentId: string
  provider?: string
  embedding: { ok: boolean; checked?: boolean; error?: string }
  dreaming?: {
    enabled: boolean
    timezone?: string
    phases?: Partial<Record<'light' | 'deep' | 'rem', ConsolidationPhase>>
    promotedTotal?: number
    lastPromotedAt?: string
    storeError?: string
    phaseSignalError?: string
  }
}
export interface ConsolidationDiary {
  agentId: string
  found: boolean
  path: string
  content?: string
  updatedAtMs?: number
}

export function consolidationLabel(status?: MemoryStatus) {
  return status?.dreaming
    ? status.dreaming.enabled
      ? 'Enabled in configuration'
      : 'Disabled in configuration'
    : 'No consolidation configuration reported'
}
