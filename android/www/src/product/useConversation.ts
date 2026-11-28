import { useEffect, useState } from 'react'
import { gateway } from '../lib/gateway'
import { adoptHistory, emptyConversation, projectConversation, type ChatHistory } from '../lib/conversation'
import { errorText, useGateway } from './hooks'

export function useConversation(sessionKey: string, revision: number) {
  const connection = useGateway()
  const [state, setState] = useState(() => emptyConversation(sessionKey))
  const [loadedOwner, setLoadedOwner] = useState('')
  const owner = `${connection.epoch}:${sessionKey}`
  useEffect(() => {
    if (!sessionKey || connection.status !== 'ready' || !connection.supported('sessions.messages.subscribe')) return
    const epoch = connection.epoch
    const params = { key: sessionKey, subscriptionId: crypto.randomUUID() }
    let current = true
    void gateway.request('sessions.messages.subscribe', params).catch(() => {
      if (current) setState(previous => previous.sessionKey === sessionKey ? { ...previous, readError: 'Live history could not be subscribed. Reconnect to refresh the conversation.' } : previous)
    })
    return () => {
      current = false
      if (gateway.status === 'ready' && gateway.epoch === epoch) void gateway.request('sessions.messages.unsubscribe', params).catch(() => {})
    }
  }, [sessionKey, connection, connection.status, connection.epoch])
  useEffect(() => {
    if (!sessionKey || connection.status !== 'ready') return
    let current = true
    let reads = 0
    let events = 0
    const owned = (previous: typeof state) => previous.sessionKey === sessionKey ? previous : emptyConversation(sessionKey)
    const load = () => {
      const read = ++reads
      const atStart = events
      void gateway.request<ChatHistory>('chat.history', { sessionKey, limit: 200 }).then(history => {
        if (current && read === reads) { setState(previous => adoptHistory(owned(previous), history, events === atStart)); setLoadedOwner(owner) }
      }).catch(error => {
        if (current && read === reads) { setState(previous => ({ ...owned(previous), readError: errorText(error) })); setLoadedOwner(owner) }
      })
    }
    const stop = gateway.on(event => {
      const payload = event.payload as { sessionKey?: string; key?: string; state?: string } | undefined
      if (event.event === 'androclaw.gap') { load(); return }
      if ((payload?.sessionKey || payload?.key) !== sessionKey) return
      if (event.event === 'chat' || event.event === 'agent') {
        events++
        setState(previous => projectConversation(owned(previous), event))
        if (event.event === 'chat' && ['final', 'error', 'aborted'].includes(payload?.state || '')) load()
      }
      if (event.event === 'session.message') load()
    })
    load()
    return () => { current = false; stop() }
  }, [sessionKey, revision, connection, connection.status, connection.epoch, owner])
  const visible = state.sessionKey === sessionKey ? state : emptyConversation(sessionKey)
  return {
    ...visible, loading: !!sessionKey && connection.status === 'ready' && loadedOwner !== owner && !visible.messages.length && !visible.stream && !visible.runId && !visible.readError, error: visible.error || visible.readError,
    trackRun: (owner: string, runId: string) => setState(previous => ({ ...(previous.sessionKey === owner ? previous : emptyConversation(owner)), runId, error: '' })),
  }
}
