import { useCallback, useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { motion } from 'motion/react'
import { Menu, Plus, MessageCircle, ArrowUpRight, Compass, CalendarDays, Lightbulb, Copy, Share2, RotateCcw, File, Sparkles } from 'lucide-react'
import { AssistantOrb } from './ui/Primitives'
import { Sheet } from './ui/Sheet'
import { confirmAction } from '../lib/confirmAction'
import { gateway } from '../lib/gateway'
import { native } from '../lib/native'
import { bridge } from '../lib/bridge'
import { attachmentWire, emptyDraft, restoreAttachments, type Draft } from '../lib/attachments'
import { messageText, messageTools, type Message } from '../lib/conversation'
import { ChatComposer } from './ChatComposer'
import { ApprovalList } from './Approvals'
import { useConversation } from './useConversation'
import { useGateway, useResource, errorText, type Model } from './hooks'

interface Session { key: string; label?: string; displayName?: string; derivedTitle?: string; updatedAt?: number; model?: string; modelProvider?: string }
export function Assistant() {
  const connection = useGateway()
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState(() => localStorage.getItem('androclaw.selectedSession') || '')
  const [drawer, setDrawer] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const draftRef = useRef(draft)
  const drafts = useRef(new Map<string, Draft>())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rename, setRename] = useState('')
  const [renaming, setRenaming] = useState(false)
  const roster = useResource<{ sessions: Session[] }>('sessions.list', { limit: 100 }, revision)
  const history = useConversation(selected, revision)
  const { stream, runId, tools } = history
  const models = useResource<{ models: Model[] }>('models.list', {}, revision)
  const bottom = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const pending = useRef(new Map<string, { signature: string; key: string }>())
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const session = roster.data?.sessions.find(item => item.key === selected)

  useEffect(() => gateway.on(event => {
    if (['androclaw.reconnected', 'sessions.changed'].includes(event.event)) setRevision(value => value + 1)
  }), [])
  useEffect(() => { if (follow.current) bottom.current?.scrollIntoView({ block: 'end' }) }, [history.messages, stream, tools])
  function updateDraft(owner: string, update: (draft: Draft) => Draft) {
    if (owner === selectedRef.current) {
      const next = update(draftRef.current); draftRef.current = next; setDraft(next)
    } else drafts.current.set(owner, update(drafts.current.get(owner) || emptyDraft()))
  }
  const choose = useCallback((key: string, suppliedDraft?: Draft) => {
    drafts.current.set(selectedRef.current, draftRef.current)
    const next = suppliedDraft || drafts.current.get(key) || emptyDraft()
    draftRef.current = next; setDraft(next)
    selectedRef.current = key; setSelected(key); setDrawer(false); setError('')
    localStorage.setItem('androclaw.selectedSession', key)
  }, [])
  useEffect(() => {
    const listener = (event: Event) => { const key = (event as CustomEvent<string>).detail; if (typeof key === 'string' && key.length <= 2048) { choose(key); follow.current = true; setRevision(value => value + 1) } }
    window.addEventListener('androclaw:selectSession', listener)
    return () => window.removeEventListener('androclaw:selectSession', listener)
  }, [choose])
  async function createSession(initialDraft?: Draft): Promise<string> {
    const created = await gateway.request<{ key: string }>('sessions.create', { displayName: 'New conversation', agentId: 'main', permissionMode: 'guarded', idempotencyKey: crypto.randomUUID() })
    choose(created.key, initialDraft); setRevision(value => value + 1); return created.key
  }
  async function deliver(key: string, outgoing: Draft, guarded = false) {
    const message = outgoing.text.trim()
    const signature = JSON.stringify({ message, files: outgoing.attachments.map(file => file.id) })
    const saved = pending.current.get(key)
    const delivery = saved?.signature === signature ? saved : { signature, key: crypto.randomUUID() }
    pending.current.set(key, delivery)
    const sent = await gateway.request<{ runId?: string }>('chat.send', { sessionKey: key, message, idempotencyKey: delivery.key,
      ...(guarded ? { expectedPermissionMode: 'guarded' } : {}), ...(outgoing.attachments.length ? { attachments: outgoing.attachments.map(attachmentWire) } : {}) })
    pending.current.delete(key)
    updateDraft(key, current => current === outgoing ? emptyDraft() : current)
    if (selectedRef.current === key) { history.trackRun(key, sent.runId || ''); setRevision(value => value + 1) }
  }
  async function send() {
    const outgoing = draftRef.current
    const message = outgoing.text.trim()
    if ((!message && !outgoing.attachments.length) || busy || connection.status !== 'ready') return
    setBusy(true); setError(''); follow.current = true
    try {
      const key = selectedRef.current || await createSession(outgoing)
      await deliver(key, outgoing)
    } catch (e) { setError(`${errorText(e)} Reconnect to check delivery before retrying.`) } finally { setBusy(false) }
  }
  async function retry(user: Message) {
    const entryId = user.__openclaw?.id
    if (!entryId || busy || runId || connection.status !== 'ready') return
    const owner = selectedRef.current
    setBusy(true); setError('')
    try {
      const fork = await gateway.request<{ sessionKey: string; editorText?: string; editorAttachments?: { mimeType: string; data: string }[] }>('sessions.fork', { sessionKey: owner, entryId })
      // Forks do not inherit the source session's permission mode on every engine release.
      await gateway.request('sessions.patch', { key: fork.sessionKey, permissionMode: 'guarded' })
      const initial = { text: fork.editorText || '', attachments: restoreAttachments(fork.editorAttachments || []) }
      setRevision(value => value + 1)
      if (selectedRef.current !== owner) { drafts.current.set(fork.sessionKey, initial); return }
      choose(fork.sessionKey, initial)
      // Files not supplied by the engine must be explicitly selected again, never silently omitted.
      if ((user.__openclaw?.media?.length || 0) > initial.attachments.length) {
        setError('This retry opens a new conversation. Select the original files again before sending.'); return
      }
      if (!initial.text.trim() && !initial.attachments.length) { setError('Add a message or reselect its attachments to retry.'); return }
      await deliver(fork.sessionKey, initial, true)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function mutate(method: string, params: Record<string, unknown>) {
    setError('')
    try { await gateway.request(method, params); setRevision(value => value + 1); return true } catch (e) { setError(errorText(e)); return false }
  }
  const messages = selected ? history.messages : []
  return <section className="assistant-screen" aria-label="Assistant">
    <header className="conversation-header glass-chrome">
      <button className="icon-button" aria-label="Conversation history" onClick={() => setDrawer(true)}><Menu size={20} /></button>
      <div className="conversation-title"><strong>{session?.label || session?.displayName || session?.derivedTitle || 'AndroClaw'}</strong><span><i className={`status-dot ${connection.status === 'ready' ? 'good' : ''}`} />{connection.status === 'ready' ? 'Connected' : connection.status === 'connecting' ? 'Connecting' : 'Offline'}</span></div>
      <button className="icon-button" aria-label="New conversation" disabled={connection.status !== 'ready'} onClick={() => void createSession().catch(e => setError(errorText(e)))}><Plus size={22} /></button>
    </header>
    <Sheet open={drawer} onClose={() => setDrawer(false)} title="Your conversations" closeLabel="Close history" className="history-sheet" side>
      <button className="primary wide" onClick={() => void createSession().catch(e => setError(errorText(e)))}><span>New conversation</span><Plus size={17} /></button>
      {roster.error && <p className="error">{roster.error}</p>}
      {roster.pending && <div className="inline-status" role="status"><span className="spinner" />Loading conversations…</div>}
      {roster.data?.sessions.length === 0 && <p className="fine-print">Your conversations will appear here. Start with a fresh thought.</p>}
      <div className="session-list">{roster.data?.sessions.map(item => <button key={item.key} className={item.key === selected ? 'selected' : ''} onClick={() => choose(item.key)}><MessageCircle size={17} aria-hidden="true" /><span><b>{item.label || item.displayName || item.derivedTitle || 'Conversation'}</b>{item.updatedAt && <small>{new Date(item.updatedAt).toLocaleDateString()}</small>}</span></button>)}</div>
      {selected && <><button className="text-button" onClick={() => { setRename(session?.label || session?.displayName || ''); setRenaming(true) }}>Rename conversation</button><button className="text-button danger" onClick={async () => { if (await confirmAction({ title: 'Delete this conversation?', description: 'The conversation and its transcript will be removed from OpenClaw. This cannot be undone.', confirmLabel: 'Delete conversation', destructive: true })) void mutate('sessions.delete', { key: selected, deleteTranscript: true }).then(ok => { if (ok) choose('') }) }}>Delete conversation</button></>}
      {renaming && <form onSubmit={e => { e.preventDefault(); void mutate('sessions.patch', { key: selected, label: rename.trim() }).then(ok => { if (ok) setRenaming(false) }) }}><label>Conversation name<input value={rename} maxLength={200} onChange={e => setRename(e.target.value)} required /></label><button className="primary" type="submit">Save name</button></form>}
    </Sheet>
    <div className="messages" ref={scroller} onScroll={() => { const box = scroller.current; if (box) follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 100 }}>
      {history.loading && <div className="conversation-loading" role="status"><span className="spinner" />Loading this conversation…</div>}
      {messages.length === 0 && !stream && !history.loading && <div className="chat-empty"><AssistantOrb /><p className="eyebrow">YOUR SPACE TO THINK</p><h1>How can I<br /><span>help you today?</span></h1><p>Bring a question, an idea, or something<br />you’d like to move forward.</p><div className="suggestions">{[{ text: 'Help me think through a decision', icon: Lightbulb }, { text: 'Plan a calmer week', icon: Compass }, { text: 'Set up a daily briefing', icon: CalendarDays }].map(({ text, icon: Icon }) => <motion.button whileTap={{ scale: .98 }} key={text} onClick={() => updateDraft(selected, value => ({ ...value, text }))}><span><Icon size={17} />{text}</span><ArrowUpRight className="suggestion-arrow" size={15} /></motion.button>)}</div></div>}
      {selected && history.error && <p className="error" role="alert">{history.error}</p>}
      {messages.map((message, index) => <motion.article initial={index === messages.length - 1 ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }} key={message.__openclaw?.id || message.id || index} className={`message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}>
        <p className="message-author">{message.role !== 'user' && <Sparkles size={11} aria-hidden="true" />}{message.role === 'user' ? 'You' : message.role === 'toolResult' ? message.toolName || 'Tool result' : 'AndroClaw'}</p>
        <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <button className="inline-link" onClick={() => href && bridge.call('openUrl', href)}>{children} ↗</button>, img: ({ alt }) => <span>[Image: {alt || 'attachment'}]</span> }}>{messageText(message)}</Markdown></div>
        {messageTools(message).map((tool, i) => <p key={i} className="message-tool">⌘ {tool}</p>)}
        {message.__openclaw?.media?.map((file, i) => <p key={i} className="message-file"><File size={13} aria-hidden="true" /> {file.fileName || (file.kind === 'image' ? 'Image attachment' : 'Attachment')}{file.sizeBytes !== undefined && <small> · {Math.ceil(file.sizeBytes / 1024)} KB</small>}</p>)}
        {message.role === 'user' && message.__openclaw?.id && gateway.supported('sessions.fork') && <div className="message-actions"><button disabled={busy || !!runId || connection.status !== 'ready'} onClick={() => void retry(message)}><RotateCcw size={12} />Retry from here</button></div>}
        {message.role === 'assistant' && messageText(message) && <div className="message-actions"><button onClick={() => void native('copy', { text: messageText(message) }).catch(e => setError(errorText(e)))}><Copy size={13} />Copy</button><button onClick={() => void native('share', { text: messageText(message) }).catch(e => setError(errorText(e)))}><Share2 size={13} />Share</button>{gateway.supported('sessions.fork') && <button disabled={busy || !!runId || connection.status !== 'ready'} onClick={() => { const user = messages.slice(0, index).reverse().find(item => item.role === 'user'); if (user) void retry(user) }}><RotateCcw size={13} />Regenerate</button>}</div>}
      </motion.article>)}
      <ApprovalList sessionKey={selected || '__no_session__'} />
      {tools.length > 0 && <div className="tool-trace" aria-live="polite">{tools.map((tool, index) => <p key={index}>⌘ {tool}</p>)}</div>}
      {stream && <article className="message assistant-message"><p className="message-author"><Sparkles size={11} />AndroClaw</p><div className="markdown"><Markdown remarkPlugins={[remarkGfm]}>{stream}</Markdown><span className="stream-caret" /></div></article>}
      <div ref={bottom} />
    </div>
    <div className="composer-area">
      {error && <p className="error" role="alert">{error}</p>}
      {runId && !stream && <p className="fine-print" role="status">Your assistant is working. {connection.status !== 'ready' && 'Reconnect to see its progress.'}</p>}
      {connection.status !== 'ready' && <div className="offline-note"><span className="status-dot" />Your assistant is {connection.status === 'connecting' ? 'connecting' : 'offline'}. <button onClick={() => void native('start').then(() => gateway.connect()).catch(e => setError(errorText(e)))}>Reconnect</button></div>}
      <ChatComposer draft={draft} change={update => updateDraft(selected, update)} busy={busy} online={connection.status === 'ready'}
        runId={runId} send={() => void send()} stop={() => void mutate('chat.abort', { sessionKey: selected, runId })}
        models={models.data?.models || []} model={session?.modelProvider && session?.model ? `${session.modelProvider}/${session.model}` : ''}
        changeModel={model => void mutate('sessions.patch', { key: selected, model })} modelDisabled={!selected || connection.status !== 'ready'}
        otherDraftBytes={[...drafts.current.entries()].filter(([key]) => key !== selected).reduce((sum, [, value]) => sum + value.attachments.reduce((size, file) => size + file.sizeBytes, 0), 0)} />
    </div>
  </section>
}
