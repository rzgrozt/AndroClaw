import type { EventFrame } from '@openclaw/gateway-client/browser'

export interface Message {
  id?: string
  role?: string
  content?: unknown
  timestamp?: number
  toolName?: string
  __openclaw?: { id?: string; media?: { fileName?: string; contentType?: string; kind?: string; sizeBytes?: number }[] }
}
export interface AgentEvent { stream?: string; data?: { name?: string; phase?: string } }
export interface ChatHistory {
  messages?: Message[]
  inFlightRun?: { runId: string; text?: string; events?: AgentEvent[] }
}
export interface Conversation {
  sessionKey: string
  messages: Message[]
  stream: string
  runId: string
  tools: string[]
  error: string
  readError: string
}
export const emptyConversation = (sessionKey: string): Conversation => ({ sessionKey, messages: [], stream: '', runId: '', tools: [], error: '', readError: '' })
export function messageText(message: Message | undefined): string {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content)) return message.content.filter(item => item?.type === 'text').map(item => item.text || '').join('\n')
  return ''
}
export function messageTools(message: Message): string[] {
  return Array.isArray(message.content) ? message.content.filter(item => item?.type === 'toolCall' && typeof item.name === 'string').map(item => item.name) : []
}
function toolLine(event: AgentEvent) { return event.stream === 'tool' && event.data?.name ? `${event.data.name} · ${event.data.phase || 'running'}` : '' }
/** A history reply must never overwrite deltas received while that read was in flight. */
export function adoptHistory(state: Conversation, history: ChatHistory, unchangedSinceRead: boolean): Conversation {
  const next = { ...state, messages: history.messages || [], readError: '' }
  if (!unchangedSinceRead) return next
  return { ...next, stream: history.inFlightRun?.text || '', runId: history.inFlightRun?.runId || '',
    tools: (history.inFlightRun?.events || []).map(toolLine).filter(Boolean).slice(-10) }
}
export function projectConversation(state: Conversation, event: EventFrame): Conversation {
  const p = event.payload as { sessionKey?: string; runId?: string; state?: string; message?: Message } & AgentEvent | undefined
  if (p?.sessionKey !== state.sessionKey) return state
  if (event.event === 'chat') {
    // Late final events from a previous turn cannot stop a newer one.
    if (state.runId && p.runId && state.runId !== p.runId) return state
    if (['final', 'error', 'aborted'].includes(p.state || '')) return { ...state, runId: '',
      stream: p.state === 'final' ? messageText(p.message) || state.stream : '',
      error: p.state === 'error' ? 'The model could not finish. Check the conversation and provider before retrying.' : '' }
    if (p.state === 'delta') return { ...state, runId: p.runId || state.runId, stream: messageText(p.message), error: '' }
  }
  if (event.event === 'agent' && toolLine(p)) return { ...state, runId: p.runId || state.runId, tools: [...state.tools.slice(-9), toolLine(p)] }
  return state
}
