import { gateway } from './gateway'

export interface Approval {
  id: string
  request?: { command?: string; cwd?: string; sessionKey?: string; runId?: string; allowedDecisions?: string[]; warningText?: string }
  expiresAtMs?: number
}
type Change = { id: string; approval?: Approval }
let snapshot: { items: Approval[]; error: string } = { items: [], error: '' }
const listeners = new Set<() => void>()
let generation = 0
let replay: Change[] | null = null
const emit = () => listeners.forEach(listener => listener())
function publish(items: Approval[], error = '') {
  snapshot = { items: items.filter(item => !item.expiresAtMs || item.expiresAtMs > Date.now()), error }; emit()
}
function apply(items: Approval[], change: Change) {
  return [...items.filter(item => item.id !== change.id), ...(change.approval ? [change.approval] : [])]
}
async function refresh() {
  const request = ++generation
  if (!gateway.supported('exec.approval.list')) { publish([], 'This engine cannot restore pending command approvals.'); return }
  const changes: Change[] = []
  replay = changes
  try {
    const items = await gateway.request<Approval[]>('exec.approval.list', {})
    if (request === generation) publish(changes.reduce(apply, items))
  } catch {
    if (request === generation) publish(snapshot.items, 'Pending approvals could not be refreshed. Reconnect before making a decision.')
  } finally { if (request === generation) replay = null }
}
gateway.on(event => {
  if (event.event === 'androclaw.reconnected' || event.event === 'androclaw.gap') { void refresh(); return }
  if (!['exec.approval.requested', 'exec.approval.resolved'].includes(event.event)) return
  const payload = event.payload as Approval | undefined
  if (!payload?.id) return
  const change = { id: payload.id, ...(event.event === 'exec.approval.requested' ? { approval: payload } : {}) }
  replay?.push(change)
  publish(apply(snapshot.items, change))
})
export const approvals = {
  snapshot: () => snapshot,
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    const timer = window.setInterval(() => {
      if (snapshot.items.some(item => item.expiresAtMs && item.expiresAtMs <= Date.now())) publish(snapshot.items, snapshot.error)
    }, 1000)
    return () => { listeners.delete(listener); window.clearInterval(timer) }
  },
  refresh,
  resolve: async (approval: Approval, decision: 'allow-once' | 'deny') => {
    if (snapshot.error || gateway.status !== 'ready') throw new Error('Reconnect and refresh approvals before making a decision.')
    if (approval.expiresAtMs && approval.expiresAtMs <= Date.now()) { publish(snapshot.items); throw new Error('This request has expired.') }
    await gateway.request('exec.approval.resolve', { id: approval.id, decision })
    publish(snapshot.items.filter(item => item.id !== approval.id))
  },
}
