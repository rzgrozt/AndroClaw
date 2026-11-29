import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Menu, Plus, MessageCircle, ArrowUpRight, Compass, CalendarDays, Lightbulb, Copy, Share2, RotateCcw, File, Sparkles } from 'lucide-react'
import { AssistantOrb } from './ui/Primitives'
import { Sheet } from './ui/Sheet'
import { confirmAction } from '../lib/confirmAction'
import { gateway } from '../lib/gateway'
import { native } from '../lib/native'
import { emptyDraft, type Draft } from '../lib/attachments'
import { messageText, messageTools, type Message } from '../lib/conversation'
import { ChatComposer } from './ChatComposer'
import { ApprovalList } from './Approvals'
import { useConversation } from './useConversation'
import { useGateway, useResource, errorText, type Model } from './hooks'
import { AssistantService, type Session } from '../features/assistant/assistant.service'
import { DraftRepository } from '../state/drafts/draftRepository'
import { MessageContent } from '../features/assistant/MessageContent'
import { useRoute } from '../lib/router'
import { parseProductRoute } from '../app/navigation/routes'

const assistantService = new AssistantService(gateway)
export function Assistant() {
  const connection = useGateway()
  const { path } = useRoute()
  const targetSession = parseProductRoute(path).sessionKey
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState(() => localStorage.getItem('androclaw.selectedSession') || '')
  const [drawer, setDrawer] = useState(false)
  const [drafts] = useState(() => new DraftRepository(localStorage))
  const [draft, setDraft] = useState<Draft>(() => drafts.get(selected))
  const draftRef = useRef(draft)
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
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const session = roster.data?.sessions.find(item => item.key === selected)

  useEffect(() => gateway.on(event => {
    if (['androclaw.reconnected', 'sessions.changed'].includes(event.event)) setRevision(value => value + 1)
  }), [])
  useEffect(() => { if (follow.current) bottom.current?.scrollIntoView({ block: 'end' }) }, [history.messages, stream, tools])
  function updateDraft(owner: string, update: (draft: Draft) => Draft) {
    const previous = owner === selectedRef.current ? draftRef.current : drafts.get(owner)
    let next = update(previous)
    if (next.text !== previous.text || next.attachments.map(file => file.id).join() !== previous.attachments.map(file => file.id).join()) {
      next = { ...next, deliveryId: undefined }
    }
    drafts.set(owner, next)
    if (owner === selectedRef.current) {
      draftRef.current = next; setDraft(next)
    }
  }
  const choose = useCallback((key: string, suppliedDraft?: Draft) => {
    const next = suppliedDraft || drafts.get(key)
    if (suppliedDraft) drafts.set(key, next)
    draftRef.current = next; setDraft(next)
    selectedRef.current = key; setSelected(key); setDrawer(false); setError('')
    localStorage.setItem('androclaw.selectedSession', key)
  }, [drafts])
  useEffect(() => {
    if (targetSession) { choose(targetSession); follow.current = true; setRevision(value => value + 1) }
  }, [targetSession, choose])
  useEffect(() => {
    const listener = (event: Event) => { const key = (event as CustomEvent<string>).detail; if (typeof key === 'string' && key.length <= 2048) { choose(key); follow.current = true; setRevision(value => value + 1) } }
    window.addEventListener('androclaw:selectSession', listener)
    return () => window.removeEventListener('androclaw:selectSession', listener)
  }, [choose])
  async function createSession(initialDraft?: Draft): Promise<string> {
    const created = await assistantService.create()
    const movingNewDraft = !!initialDraft && !selectedRef.current
    choose(created.key, initialDraft)
    if (movingNewDraft) drafts.remove('')
    setRevision(value => value + 1); return created.key
  }
  async function deliver(key: string, outgoing: Draft, guarded = false) {
    if (outgoing.model !== undefined) await assistantService.setModel(key, outgoing.model)
    const sent = await assistantService.send(key, outgoing, guarded)
    updateDraft(key, current => current === outgoing ? emptyDraft() : current)
    if (selectedRef.current === key) { history.trackRun(key, sent.runId || ''); setRevision(value => value + 1) }
  }
  async function send() {
    let outgoing = draftRef.current
    const message = outgoing.text.trim()
    if ((!message && !outgoing.attachments.length) || busy || runId || connection.status !== 'ready') return
    if (drafts.needsAttachments(selectedRef.current)) {
      setError('Select the original attachments again before sending, or clear this draft to write a new message.'); return
    }
    if (!outgoing.deliveryId) {
      updateDraft(selectedRef.current, current => ({ ...current, deliveryId: crypto.randomUUID() }))
      outgoing = draftRef.current
    }
    setBusy(true); setError(''); follow.current = true
    try {
      const key = selectedRef.current || await createSession(outgoing)
      await deliver(key, outgoing)
      if (!selected) drafts.remove('')
    } catch (e) { setError(`${errorText(e)} Reconnect to check delivery before retrying.`) } finally { setBusy(false) }
  }
  async function retry(user: Message) {
    const entryId = user.__openclaw?.id
    if (!entryId || busy || runId || connection.status !== 'ready') return
    const owner = selectedRef.current
    setBusy(true); setError('')
    try {
      const fork = await assistantService.fork(owner, entryId)
      const initial = fork.draft
      setRevision(value => value + 1)
      if (selectedRef.current !== owner) { drafts.set(fork.key, initial); return }
      choose(fork.key, initial)
      // Files not supplied by the engine must be explicitly selected again, never silently omitted.
      if ((user.__openclaw?.media?.length || 0) > initial.attachments.length) {
        setError('This retry opens a new conversation. Select the original files again before sending.'); return
      }
      if (!initial.text.trim() && !initial.attachments.length) { setError('Add a message or reselect its attachments to retry.'); return }
      await deliver(fork.key, initial, true)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function mutate(action: () => Promise<unknown>) {
    setError('')
    try { await action(); setRevision(value => value + 1); return true } catch (e) { setError(errorText(e)); return false }
  }
  async function deleteConversation() {
    const owner = selectedRef.current
    if (!await confirmAction({ title: 'Delete this conversation?', description: 'The conversation and its transcript will be removed from OpenClaw. This cannot be undone.', confirmLabel: 'Delete conversation', destructive: true })) return
    if (await mutate(() => assistantService.remove(owner))) {
      if (selectedRef.current === owner) choose('')
      drafts.remove(owner)
    }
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
      {selected && <><button className="text-button" onClick={() => { setRename(session?.label || session?.displayName || ''); setRenaming(true) }}>Rename conversation</button><button className="text-button danger" onClick={() => void deleteConversation()}>Delete conversation</button></>}
      {renaming && <form onSubmit={e => { e.preventDefault(); void mutate(() => assistantService.rename(selected, rename)).then(ok => { if (ok) setRenaming(false) }) }}><label>Conversation name<input value={rename} maxLength={200} onChange={e => setRename(e.target.value)} required /></label><button className="primary" type="submit">Save name</button></form>}
    </Sheet>
    <div className="messages" ref={scroller} onScroll={() => { const box = scroller.current; if (box) follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 100 }}>
      {history.loading && <div className="conversation-loading" role="status"><span className="spinner" />Loading this conversation…</div>}
      {messages.length === 0 && !stream && !history.loading && <div className="chat-empty"><AssistantOrb /><p className="eyebrow">YOUR SPACE TO THINK</p><h1>How can I<br /><span>help you today?</span></h1><p>Bring a question, an idea, or something<br />you’d like to move forward.</p><div className="suggestions">{[{ text: 'Help me think through a decision', icon: Lightbulb }, { text: 'Plan a calmer week', icon: Compass }, { text: 'Set up a daily briefing', icon: CalendarDays }].map(({ text, icon: Icon }) => <motion.button whileTap={{ scale: .98 }} key={text} onClick={() => updateDraft(selected, value => ({ ...value, text }))}><span><Icon size={17} />{text}</span><ArrowUpRight className="suggestion-arrow" size={15} /></motion.button>)}</div></div>}
      {selected && history.error && <p className="error" role="alert">{history.error}</p>}
      {messages.map((message, index) => <motion.article initial={index === messages.length - 1 ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }} key={message.__openclaw?.id || message.id || index} className={`message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}>
        <p className="message-author">{message.role !== 'user' && <Sparkles size={11} aria-hidden="true" />}{message.role === 'user' ? 'You' : message.role === 'toolResult' ? message.toolName || 'Tool result' : 'AndroClaw'}</p>
        <MessageContent text={messageText(message)} />
        {messageTools(message).map((tool, i) => <p key={i} className="message-tool">⌘ {tool}</p>)}
        {message.__openclaw?.media?.map((file, i) => <p key={i} className="message-file"><File size={13} aria-hidden="true" /> {file.fileName || (file.kind === 'image' ? 'Image attachment' : 'Attachment')}{file.sizeBytes !== undefined && <small> · {Math.ceil(file.sizeBytes / 1024)} KB</small>}</p>)}
        {message.role === 'user' && message.__openclaw?.id && gateway.supported('sessions.fork') && <div className="message-actions"><button disabled={busy || !!runId || connection.status !== 'ready'} onClick={() => void retry(message)}><RotateCcw size={12} />Retry from here</button></div>}
        {message.role === 'assistant' && messageText(message) && <div className="message-actions"><button onClick={() => void native('copy', { text: messageText(message) }).catch(e => setError(errorText(e)))}><Copy size={13} />Copy</button><button onClick={() => void native('share', { text: messageText(message) }).catch(e => setError(errorText(e)))}><Share2 size={13} />Share</button>{gateway.supported('sessions.fork') && <button disabled={busy || !!runId || connection.status !== 'ready'} onClick={() => { const user = messages.slice(0, index).reverse().find(item => item.role === 'user'); if (user) void retry(user) }}><RotateCcw size={13} />Regenerate</button>}</div>}
      </motion.article>)}
      <ApprovalList sessionKey={selected || '__no_session__'} />
      {tools.length > 0 && <div className="tool-trace" aria-live="polite">{tools.map((tool, index) => <p key={index}>⌘ {tool}</p>)}</div>}
      {stream && <article className="message assistant-message"><p className="message-author"><Sparkles size={11} />AndroClaw</p><MessageContent text={stream} streaming /></article>}
      <div ref={bottom} />
    </div>
    <div className="composer-area">
      {error && <p className="error" role="alert">{error}</p>}
      {drafts.notice(selected) && <p className="fine-print" role="status">{drafts.notice(selected)}</p>}
      {runId && !stream && <p className="fine-print" role="status">Your assistant is working. {connection.status !== 'ready' && 'Reconnect to see its progress.'}</p>}
      {connection.status !== 'ready' && <div className="offline-note"><span className="status-dot" />Your assistant is {connection.status === 'connecting' ? 'connecting' : 'offline'}. <button onClick={() => void native('start').then(() => gateway.connect()).catch(e => setError(errorText(e)))}>Reconnect</button></div>}
      <ChatComposer draft={draft} change={update => updateDraft(selected, update)} busy={busy} online={connection.status === 'ready'}
        runId={runId} send={() => void send()} stop={() => void mutate(() => assistantService.stop(selected, runId))}
        models={models.data?.models || []} modelsPending={models.pending} modelsError={models.error}
        model={draft.model ?? (session?.modelProvider && session?.model ? `${session.modelProvider}/${session.model}` : '')}
        changeModel={model => updateDraft(selected, value => ({ ...value, model }))} modelDisabled={connection.status !== 'ready' || !!runId}
        otherDraftBytes={drafts.otherAttachmentBytes(selected)} />
    </div>
  </section>
}
