import { useMemo, useState } from 'react'
import { MessageCircle, Plus, Search } from 'lucide-react'
import { Sheet } from '../../product/ui/Sheet'
import type { Session } from './assistant.service'

interface Props {
  persistent?: boolean
  open: boolean
  onClose(): void
  sessions: Session[]
  selected: string
  pending: boolean
  error?: string
  busy: boolean
  online: boolean
  canLoadMore: boolean
  onLoadMore(): void
  onSelect(key: string): void
  onCreate(): void
  onRename(label: string): Promise<boolean>
  onDelete(): void
}
const title = (session: Session) =>
  session.label || session.displayName || session.derivedTitle || 'Conversation'

export function HistoryDrawer(props: Props) {
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState('')
  const groups = useMemo(() => {
    const today = new Date().toDateString()
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const grouped: Record<string, Session[]> = {
      Today: [],
      Yesterday: [],
      Earlier: [],
    }
    for (const session of [...props.sessions].sort(
      (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
    )) {
      if (!title(session).toLowerCase().includes(query.toLowerCase())) continue
      const day = new Date(session.updatedAt || 0).toDateString()
      grouped[
        day === today
          ? 'Today'
          : day === yesterday.toDateString()
            ? 'Yesterday'
            : 'Earlier'
      ].push(session)
    }
    return Object.entries(grouped).filter(([, sessions]) => sessions.length)
  }, [props.sessions, query])
  const selected = props.sessions.find(
    (session) => session.key === props.selected,
  )
  const content = (
    <>
      <button
        className="primary wide"
        disabled={!props.online || props.busy}
        onClick={props.onCreate}
      >
        <span>New conversation</span>
        <Plus size={17} />
      </button>
      <label className="search-field history-search">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search conversations"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a conversation"
        />
      </label>
      {props.error && (
        <p className="error" role="alert">
          {props.error}
        </p>
      )}
      {props.pending && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          Loading conversations…
        </p>
      )}
      {!props.pending && !props.error && !groups.length && (
        <p className="fine-print">
          {query
            ? 'No matching conversations in the loaded history.'
            : 'Your conversations will appear here.'}
        </p>
      )}
      <div className="session-list">
        {groups.map(([label, sessions]) => (
          <section key={label}>
            <h3 className="history-group-label">{label}</h3>
            {sessions.map((session) => (
              <button
                key={session.key}
                className={session.key === props.selected ? 'selected' : ''}
                aria-current={
                  session.key === props.selected ? 'true' : undefined
                }
                onClick={() => {
                  setRenaming(false)
                  props.onSelect(session.key)
                }}
              >
                <MessageCircle size={17} aria-hidden="true" />
                <span>
                  <b>{title(session)}</b>
                  {session.updatedAt && (
                    <small>
                      {new Date(session.updatedAt).toLocaleDateString()}
                    </small>
                  )}
                </span>
              </button>
            ))}
          </section>
        ))}
      </div>
      {props.canLoadMore && (
        <button
          className="secondary wide"
          disabled={props.pending || !props.online}
          onClick={props.onLoadMore}
        >
          Load more conversations
        </button>
      )}
      {props.selected && (
        <div className="button-row">
          <button
            className="text-button"
            disabled={props.busy || !props.online}
            onClick={() => {
              setName(selected ? title(selected) : '')
              setRenaming(true)
            }}
          >
            Rename conversation
          </button>
          <button
            className="text-button danger"
            disabled={props.busy || !props.online}
            onClick={props.onDelete}
          >
            Delete conversation
          </button>
        </div>
      )}
      {renaming && (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (await props.onRename(name)) setRenaming(false)
          }}
        >
          <label>
            Conversation name
            <input
              value={name}
              maxLength={200}
              disabled={props.busy}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <button
            className="primary"
            type="submit"
            disabled={props.busy || !name.trim()}
          >
            Save name
          </button>
        </form>
      )}
    </>
  )
  return props.persistent ? (
    <aside className="history-panel" aria-label="Conversation history">
      <h2>Your conversations</h2>
      {content}
    </aside>
  ) : (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title="Your conversations"
      closeLabel="Close history"
      className="history-sheet"
      side
    >
      {content}
    </Sheet>
  )
}
