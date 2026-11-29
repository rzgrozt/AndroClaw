import { motion } from 'motion/react'
import {
  Menu,
  Plus,
  MessageCircle,
  ArrowUpRight,
  Compass,
  CalendarDays,
  Lightbulb,
  Copy,
  Share2,
  RotateCcw,
  File,
  Sparkles,
} from 'lucide-react'
import { AssistantOrb } from './ui/Primitives'
import { Sheet } from './ui/Sheet'
import { gateway } from '../lib/gateway'
import { native } from '../lib/native'
import { messageText, messageTools } from '../lib/conversation'
import { ChatComposer } from './ChatComposer'
import { ApprovalList } from './Approvals'
import { errorText } from './hooks'
import { useAssistantController } from '../features/assistant/useAssistantController'
import { MessageContent } from '../features/assistant/MessageContent'

export function Assistant() {
  const {
    connection,
    selected,
    drawer,
    setDrawer,
    draft,
    drafts,
    busy,
    error,
    setError,
    rename,
    setRename,
    renaming,
    setRenaming,
    roster,
    history,
    stream,
    runId,
    tools,
    models,
    bottom,
    scroller,
    follow,
    session,
    choose,
    createSession,
    send,
    retry,
    renameConversation,
    stop,
    deleteConversation,
    updateDraft,
    messages,
  } = useAssistantController()
  return (
    <section className="assistant-screen" aria-label="Assistant">
      <header className="conversation-header glass-chrome">
        <button
          className="icon-button"
          aria-label="Conversation history"
          onClick={() => setDrawer(true)}
        >
          <Menu size={20} />
        </button>
        <div className="conversation-title">
          <strong>
            {session?.label ||
              session?.displayName ||
              session?.derivedTitle ||
              'AndroClaw'}
          </strong>
          <span>
            <i
              className={`status-dot ${connection.status === 'ready' ? 'good' : ''}`}
            />
            {connection.status === 'ready'
              ? 'Connected'
              : connection.status === 'connecting'
                ? 'Connecting'
                : 'Offline'}
          </span>
        </div>
        <button
          className="icon-button"
          aria-label="New conversation"
          disabled={connection.status !== 'ready'}
          onClick={() =>
            void createSession().catch((e) => setError(errorText(e)))
          }
        >
          <Plus size={22} />
        </button>
      </header>
      <Sheet
        open={drawer}
        onClose={() => setDrawer(false)}
        title="Your conversations"
        closeLabel="Close history"
        className="history-sheet"
        side
      >
        <button
          className="primary wide"
          onClick={() =>
            void createSession().catch((e) => setError(errorText(e)))
          }
        >
          <span>New conversation</span>
          <Plus size={17} />
        </button>
        {roster.error && <p className="error">{roster.error}</p>}
        {roster.pending && (
          <div className="inline-status" role="status">
            <span className="spinner" />
            Loading conversations…
          </div>
        )}
        {roster.data?.sessions.length === 0 && (
          <p className="fine-print">
            Your conversations will appear here. Start with a fresh thought.
          </p>
        )}
        <div className="session-list">
          {roster.data?.sessions.map((item) => (
            <button
              key={item.key}
              className={item.key === selected ? 'selected' : ''}
              onClick={() => choose(item.key)}
            >
              <MessageCircle size={17} aria-hidden="true" />
              <span>
                <b>
                  {item.label ||
                    item.displayName ||
                    item.derivedTitle ||
                    'Conversation'}
                </b>
                {item.updatedAt && (
                  <small>{new Date(item.updatedAt).toLocaleDateString()}</small>
                )}
              </span>
            </button>
          ))}
        </div>
        {selected && (
          <>
            <button
              className="text-button"
              onClick={() => {
                setRename(session?.label || session?.displayName || '')
                setRenaming(true)
              }}
            >
              Rename conversation
            </button>
            <button
              className="text-button danger"
              onClick={() => void deleteConversation()}
            >
              Delete conversation
            </button>
          </>
        )}
        {renaming && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void renameConversation().then((ok) => {
                if (ok) setRenaming(false)
              })
            }}
          >
            <label>
              Conversation name
              <input
                value={rename}
                maxLength={200}
                onChange={(e) => setRename(e.target.value)}
                required
              />
            </label>
            <button className="primary" type="submit">
              Save name
            </button>
          </form>
        )}
      </Sheet>
      <div
        className="messages"
        ref={scroller}
        onScroll={() => {
          const box = scroller.current
          if (box)
            follow.current =
              box.scrollHeight - box.scrollTop - box.clientHeight < 100
        }}
      >
        {history.loading && (
          <div className="conversation-loading" role="status">
            <span className="spinner" />
            Loading this conversation…
          </div>
        )}
        {messages.length === 0 && !stream && !history.loading && (
          <div className="chat-empty">
            <AssistantOrb />
            <p className="eyebrow">YOUR SPACE TO THINK</p>
            <h1>
              How can I<br />
              <span>help you today?</span>
            </h1>
            <p>
              Bring a question, an idea, or something
              <br />
              you’d like to move forward.
            </p>
            <div className="suggestions">
              {[
                { text: 'Help me think through a decision', icon: Lightbulb },
                { text: 'Plan a calmer week', icon: Compass },
                { text: 'Set up a daily briefing', icon: CalendarDays },
              ].map(({ text, icon: Icon }) => (
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  key={text}
                  onClick={() =>
                    updateDraft(selected, (value) => ({ ...value, text }))
                  }
                >
                  <span>
                    <Icon size={17} />
                    {text}
                  </span>
                  <ArrowUpRight className="suggestion-arrow" size={15} />
                </motion.button>
              ))}
            </div>
          </div>
        )}
        {selected && history.error && (
          <p className="error" role="alert">
            {history.error}
          </p>
        )}
        {messages.map((message, index) => (
          <motion.article
            initial={
              index === messages.length - 1 ? { opacity: 0, y: 6 } : false
            }
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            key={message.__openclaw?.id || message.id || index}
            className={`message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}
          >
            <p className="message-author">
              {message.role !== 'user' && (
                <Sparkles size={11} aria-hidden="true" />
              )}
              {message.role === 'user'
                ? 'You'
                : message.role === 'toolResult'
                  ? message.toolName || 'Tool result'
                  : 'AndroClaw'}
            </p>
            <MessageContent text={messageText(message)} />
            {messageTools(message).map((tool, i) => (
              <p key={i} className="message-tool">
                ⌘ {tool}
              </p>
            ))}
            {message.__openclaw?.media?.map((file, i) => (
              <p key={i} className="message-file">
                <File size={13} aria-hidden="true" />{' '}
                {file.fileName ||
                  (file.kind === 'image' ? 'Image attachment' : 'Attachment')}
                {file.sizeBytes !== undefined && (
                  <small> · {Math.ceil(file.sizeBytes / 1024)} KB</small>
                )}
              </p>
            ))}
            {message.role === 'user' &&
              message.__openclaw?.id &&
              gateway.supported('sessions.fork') && (
                <div className="message-actions">
                  <button
                    disabled={busy || !!runId || connection.status !== 'ready'}
                    onClick={() => void retry(message)}
                  >
                    <RotateCcw size={12} />
                    Retry from here
                  </button>
                </div>
              )}
            {message.role === 'assistant' && messageText(message) && (
              <div className="message-actions">
                <button
                  onClick={() =>
                    void native('copy', { text: messageText(message) }).catch(
                      (e) => setError(errorText(e)),
                    )
                  }
                >
                  <Copy size={13} />
                  Copy
                </button>
                <button
                  onClick={() =>
                    void native('share', { text: messageText(message) }).catch(
                      (e) => setError(errorText(e)),
                    )
                  }
                >
                  <Share2 size={13} />
                  Share
                </button>
                {gateway.supported('sessions.fork') && (
                  <button
                    disabled={busy || !!runId || connection.status !== 'ready'}
                    onClick={() => {
                      const user = messages
                        .slice(0, index)
                        .reverse()
                        .find((item) => item.role === 'user')
                      if (user) void retry(user)
                    }}
                  >
                    <RotateCcw size={13} />
                    Regenerate
                  </button>
                )}
              </div>
            )}
          </motion.article>
        ))}
        <ApprovalList sessionKey={selected || '__no_session__'} />
        {tools.length > 0 && (
          <div className="tool-trace" aria-live="polite">
            {tools.map((tool, index) => (
              <p key={index}>⌘ {tool}</p>
            ))}
          </div>
        )}
        {stream && (
          <article className="message assistant-message">
            <p className="message-author">
              <Sparkles size={11} />
              AndroClaw
            </p>
            <MessageContent text={stream} streaming />
          </article>
        )}
        <div ref={bottom} />
      </div>
      <div className="composer-area">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {drafts.notice(selected) && (
          <p className="fine-print" role="status">
            {drafts.notice(selected)}
          </p>
        )}
        {runId && !stream && (
          <p className="fine-print" role="status">
            Your assistant is working.{' '}
            {connection.status !== 'ready' && 'Reconnect to see its progress.'}
          </p>
        )}
        {connection.status !== 'ready' && (
          <div className="offline-note">
            <span className="status-dot" />
            Your assistant is{' '}
            {connection.status === 'connecting'
              ? 'connecting'
              : 'offline'}.{' '}
            <button
              onClick={() =>
                void native('start')
                  .then(() => gateway.connect())
                  .catch((e) => setError(errorText(e)))
              }
            >
              Reconnect
            </button>
          </div>
        )}
        <ChatComposer
          draft={draft}
          change={(update) => updateDraft(selected, update)}
          busy={busy}
          online={connection.status === 'ready'}
          runId={runId}
          send={() => void send()}
          stop={() => void stop()}
          models={models.data?.models || []}
          modelsPending={models.pending}
          modelsError={models.error}
          model={
            draft.model ??
            (session?.modelProvider && session?.model
              ? `${session.modelProvider}/${session.model}`
              : '')
          }
          changeModel={(model) =>
            updateDraft(selected, (value) => ({ ...value, model }))
          }
          modelDisabled={connection.status !== 'ready' || !!runId}
          otherDraftBytes={drafts.otherAttachmentBytes(selected)}
        />
      </div>
    </section>
  )
}
