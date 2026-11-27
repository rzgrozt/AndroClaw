import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { gateway } from '../lib/gateway'
import { native } from '../lib/native'
import { bridge } from '../lib/bridge'
import { useGateway, useResource, errorText, type Model } from './hooks'

interface Session { key: string; label?: string; displayName?: string; derivedTitle?: string; updatedAt?: number; model?: string; modelProvider?: string }
interface Message { id?: string; role?: string; content?: unknown; timestamp?: number; toolName?: string }
function messageText(message: Message | undefined): string {
  if (!message) return ''
  if (typeof message.content === 'string') return message.content
  if (Array.isArray(message.content)) return message.content.filter(item => item?.type === 'text').map(item => item.text || '').join('\n')
  return ''
}
export function Assistant() {
  const connection = useGateway()
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState(() => localStorage.getItem('androclaw.selectedSession') || '')
  const [drawer, setDrawer] = useState(false)
  const [text, setText] = useState('')
  const [stream, setStream] = useState('')
  const [runId, setRunId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tools, setTools] = useState<string[]>([])
  const [rename, setRename] = useState('')
  const [renaming, setRenaming] = useState(false)
  const roster = useResource<{ sessions: Session[] }>('sessions.list', { limit: 100 }, revision)
  const history = useResource<{ messages?: Message[]; runId?: string }>('chat.history', { sessionKey: selected || 'agent:main:main', limit: 200 }, revision)
  const models = useResource<{ models: Model[] }>('models.list', {}, revision)
  const bottom = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const pending = useRef<{ session: string; text: string; key: string } | null>(null)
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const session = roster.data?.sessions.find(item => item.key === selected)

  useEffect(() => gateway.on(event => {
    const p = event.payload as { sessionKey?: string; runId?: string; state?: string; message?: Message; stream?: string; data?: { name?: string; phase?: string } } | undefined
    if (event.event === 'androclaw.reconnected' || event.event === 'androclaw.gap') { setRevision(value => value + 1); return }
    if (p?.sessionKey !== selectedRef.current) return
    if (event.event === 'chat') {
      if (p.runId) setRunId(p.runId)
      if (p.state === 'delta') setStream(messageText(p.message))
      if (['final', 'error', 'aborted'].includes(p.state || '')) {
        setRunId(''); setRevision(value => value + 1)
        if (p.state === 'error') setError('The model could not finish. Check the conversation and provider status before retrying.')
      }
    }
    if (event.event === 'agent' && p.stream === 'tool' && p.data?.name) setTools(previous => [...previous.slice(-9), `${p.data!.name} · ${p.data!.phase || 'running'}`])
  }), [])
  useEffect(() => {
    if (history.data) setStream('')
  }, [history.data])
  useEffect(() => { if (follow.current) bottom.current?.scrollIntoView({ block: 'end' }) }, [history.data, stream, tools])
  function choose(key: string) {
    selectedRef.current = key; setSelected(key); setStream(''); setRunId(''); setTools([]); setDrawer(false); setError('')
    localStorage.setItem('androclaw.selectedSession', key)
  }
  async function createSession(): Promise<string> {
    const created = await gateway.request<{ key: string }>('sessions.create', { displayName: 'New conversation', agentId: 'main', permissionMode: 'guarded', idempotencyKey: crypto.randomUUID() })
    choose(created.key); setRevision(value => value + 1); return created.key
  }
  async function send() {
    const message = text.trim()
    if (!message || busy || connection.status !== 'ready') return
    setBusy(true); setError(''); follow.current = true
    try {
      const key = selected || await createSession()
      if (!pending.current || pending.current.session !== key || pending.current.text !== message) pending.current = { session: key, text: message, key: crypto.randomUUID() }
      const sent = await gateway.request<{ runId?: string }>('chat.send', { sessionKey: key, message, idempotencyKey: pending.current.key })
      if (selectedRef.current === key) { setText(''); setRunId(sent.runId || ''); setRevision(value => value + 1) }
      pending.current = null
    } catch (e) { setError(`${errorText(e)} Reconnect to check delivery before retrying.`) } finally { setBusy(false) }
  }
  async function mutate(method: string, params: Record<string, unknown>) {
    setError('')
    try { await gateway.request(method, params); setRevision(value => value + 1); return true } catch (e) { setError(errorText(e)); return false }
  }
  const messages = selected ? history.data?.messages || [] : []
  return <section className="assistant-screen">
    <header className="conversation-header">
      <button className="icon-button" aria-label="Conversation history" onClick={() => setDrawer(true)}>☰</button>
      <div className="conversation-title"><strong>{session?.displayName || session?.label || session?.derivedTitle || 'Your assistant'}</strong><span><i className={`status-dot ${connection.status === 'ready' ? 'good' : ''}`} />{connection.status === 'ready' ? 'Here with you' : connection.status === 'connecting' ? 'Connecting' : 'Offline'}</span></div>
      <button className="icon-button" aria-label="New conversation" disabled={connection.status !== 'ready'} onClick={() => void createSession().catch(e => setError(errorText(e)))}>＋</button>
    </header>
    {drawer && <div className="sheet-backdrop" onClick={() => setDrawer(false)}><aside className="history-sheet" aria-label="Conversation history" onClick={e => e.stopPropagation()}>
      <div className="section-heading"><h2>Your conversations</h2><button className="icon-button" aria-label="Close history" onClick={() => setDrawer(false)}>×</button></div>
      <button className="secondary wide" onClick={() => void createSession().catch(e => setError(errorText(e)))}>＋ New conversation</button>
      {roster.error && <p className="error">{roster.error}</p>}
      {roster.data?.sessions.length === 0 && <p className="muted">A fresh page. Your conversations will live here.</p>}
      <div className="session-list">{roster.data?.sessions.map(item => <button key={item.key} className={item.key === selected ? 'selected' : ''} onClick={() => choose(item.key)}><b>{item.displayName || item.label || item.derivedTitle || 'Conversation'}</b>{item.updatedAt && <small>{new Date(item.updatedAt).toLocaleDateString()}</small>}</button>)}</div>
      {selected && <><button className="text-button" onClick={() => { setRename(session?.displayName || session?.label || ''); setRenaming(true) }}>Rename conversation</button><button className="text-button danger" onClick={() => { if (window.confirm('Delete this conversation and its transcript from OpenClaw?')) void mutate('sessions.delete', { key: selected, deleteTranscript: true }).then(ok => { if (ok) choose('') }) }}>Delete conversation</button></>}
      {renaming && <form onSubmit={e => { e.preventDefault(); void mutate('sessions.patch', { key: selected, label: rename.trim() }).then(ok => { if (ok) setRenaming(false) }) }}><label>Conversation name<input value={rename} maxLength={200} onChange={e => setRename(e.target.value)} required /></label><button className="primary" type="submit">Save name</button></form>}
    </aside></div>}
    <div className="messages" ref={scroller} onScroll={() => { const box = scroller.current; if (box) follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 100 }}>
      {messages.length === 0 && !stream && <div className="chat-empty"><div className="assistant-seal" aria-hidden="true">a<span>✳</span></div><p className="eyebrow">A CLEARER DAY STARTS HERE</p><h1>What is on<br /><em>your mind?</em></h1><p>Bring a question, an unfinished thought,<br />or something you would like a hand with.</p><div className="suggestions">{['Help me think through a decision', 'Plan a calmer week', 'Set up a daily briefing'].map(prompt => <button key={prompt} onClick={() => setText(prompt)}>{prompt}<span>↗</span></button>)}</div></div>}
      {selected && history.error && <p className="error" role="alert">{history.error}</p>}
      {messages.map((message, index) => <article key={message.id || index} className={`message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}>
        <p className="message-author">{message.role === 'user' ? 'You' : message.role === 'toolResult' ? message.toolName || 'Tool result' : 'AndroClaw'}</p>
        <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <button className="inline-link" onClick={() => href && bridge.call('openUrl', href)}>{children} ↗</button>, img: ({ alt }) => <span>[Image: {alt || 'attachment'}]</span> }}>{messageText(message)}</Markdown></div>
        {message.role === 'assistant' && messageText(message) && <div className="message-actions"><button onClick={() => void native('copy', { text: messageText(message) }).catch(e => setError(errorText(e)))}>Copy</button><button onClick={() => void native('share', { text: messageText(message) }).catch(e => setError(errorText(e)))}>Share</button></div>}
      </article>)}
      {tools.length > 0 && <div className="tool-trace" aria-live="polite">{tools.map((tool, index) => <p key={index}>⌘ {tool}</p>)}</div>}
      {stream && <article className="message assistant-message"><p className="message-author">AndroClaw</p><div className="markdown"><Markdown remarkPlugins={[remarkGfm]}>{stream}</Markdown><span className="stream-caret" /></div></article>}
      <div ref={bottom} />
    </div>
    <div className="composer-area">
      {error && <p className="error" role="alert">{error}</p>}
      {connection.status !== 'ready' && <div className="offline-note">Your local assistant is {connection.status === 'connecting' ? 'connecting' : 'offline'}. <button onClick={() => void native('start').then(() => gateway.connect()).catch(e => setError(errorText(e)))}>Reconnect</button></div>}
      <form className="composer" onSubmit={e => { e.preventDefault(); void send() }}>
        <textarea aria-label="Message your assistant" placeholder="A thought, a question, a little help…" value={text} rows={2} maxLength={100_000} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } }} />
        <div className="composer-controls"><select aria-label="Conversation model" value={session?.modelProvider && session?.model ? `${session.modelProvider}/${session.model}` : ''} disabled={!selected || connection.status !== 'ready'} onChange={e => void mutate('sessions.patch', { key: selected, model: e.target.value })}><option value="">Default model</option>{models.data?.models.map(item => <option key={`${item.provider}/${item.id}`} value={`${item.provider}/${item.id}`}>{item.name || item.id}</option>)}</select>{runId ? <button className="send-button" aria-label="Stop generation" type="button" onClick={() => void mutate('chat.abort', { sessionKey: selected, runId })}>■</button> : <button className="send-button" type="submit" aria-label="Send message" disabled={busy || !text.trim() || connection.status !== 'ready'}>↑</button>}</div>
      </form>
      <p className="composer-caption">Your workspace stays here. Your chosen model does the thinking.</p>
    </div>
  </section>
}
