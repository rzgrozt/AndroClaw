import { motion } from 'motion/react'
import {
  Menu,
  Plus,
  ArrowUpRight,
  ArrowDown,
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
import { HistoryDrawer } from '../features/assistant/HistoryDrawer'
import { gateway } from '../lib/gateway'
import { native, transferText } from '../lib/native'
import { messageText, messageTools } from '../lib/conversation'
import { ChatComposer } from './ChatComposer'
import { ApprovalList } from './Approvals'
import { errorText } from './hooks'
import { useAssistantController } from '../features/assistant/useAssistantController'
import { ToolResult } from '../features/assistant/ToolResult'
import { MessageContent } from '../features/assistant/MessageContent'
import { ToolActivity } from '../features/assistant/ToolActivity'
import { MessageActions } from '../features/assistant/MessageActions'
import { useMediaQuery } from '../shared/hooks/useMediaQuery'

export function Assistant() {
  const wide = useMediaQuery('(min-width: 1100px)')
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
    canLoadMore,
    loadMore,
    roster,
    history,
    stream,
    runId,
    models,
    bottom,
    scroller,
    onScroll,
    showLatest,
    jumpToLatest,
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
    <div className={`assistant-layout ${wide ? 'assistant-layout-wide' : ''}`}>
      <HistoryDrawer
        persistent={wide}
        open={drawer}
        onClose={() => setDrawer(false)}
        sessions={roster.data?.sessions || []}
        selected={selected}
        pending={roster.pending}
        error={roster.error || error}
        busy={busy}
        online={connection.status === 'ready'}
        canLoadMore={canLoadMore}
        onLoadMore={loadMore}
        onSelect={choose}
        onCreate={() =>
          void createSession().catch((cause) => setError(errorText(cause)))
        }
        onRename={renameConversation}
        onDelete={() => void deleteConversation()}
      />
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

        <div className="messages" ref={scroller} onScroll={onScroll}>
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
              {message.role === 'toolResult' ? (
                <ToolResult text={messageText(message)} />
              ) : (
                <MessageContent text={messageText(message)} />
              )}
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
                  <MessageActions
                    actions={[
                      {
                        label: 'Retry from here',
                        icon: RotateCcw,
                        disabled:
                          busy || !!runId || connection.status !== 'ready',
                        run: () => void retry(message),
                      },
                    ]}
                  />
                )}
              {message.role === 'assistant' && messageText(message) && (
                <MessageActions
                  actions={[
                    {
                      label: 'Copy',
                      icon: Copy,
                      run: () =>
                        void transferText('copy', messageText(message)).catch(
                          (cause) => setError(errorText(cause)),
                        ),
                    },
                    {
                      label: 'Share',
                      icon: Share2,
                      run: () =>
                        void transferText('share', messageText(message)).catch(
                          (cause) => setError(errorText(cause)),
                        ),
                    },
                    ...(gateway.supported('sessions.fork')
                      ? [
                          {
                            label: 'Regenerate',
                            icon: RotateCcw,
                            disabled:
                              busy || !!runId || connection.status !== 'ready',
                            run: () => {
                              const user = messages
                                .slice(0, index)
                                .reverse()
                                .find((item) => item.role === 'user')
                              if (user) void retry(user)
                            },
                          },
                        ]
                      : []),
                  ]}
                />
              )}
            </motion.article>
          ))}
          <ApprovalList sessionKey={selected || '__no_session__'} />
          <ToolActivity events={history.toolEvents} runId={runId} />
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
          {showLatest && (
            <button className="jump-to-latest secondary" onClick={jumpToLatest}>
              <ArrowDown size={15} aria-hidden="true" />
              Jump to latest
            </button>
          )}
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
              {connection.status !== 'ready' &&
                'Reconnect to see its progress.'}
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
            key={selected}
            sessionKey={selected}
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
    </div>
  )
}
