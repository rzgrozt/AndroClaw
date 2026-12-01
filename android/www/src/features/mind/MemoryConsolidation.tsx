import { MessageContent } from '../assistant/MessageContent'
import { consolidationLabel } from './memory-status.service'
import { useMemoryStatusController } from './useMemoryStatusController'

export function MemoryConsolidation({ agentId }: { agentId: string }) {
  const c = useMemoryStatusController(agentId)
  if (!c.connection.supported('doctor.memory.status')) return null
  const status = c.status.data
  const dreaming = status?.dreaming
  const diary = c.diary.data
  const content = diary?.content || ''
  return (
    <details
      className="surface-panel memory-consolidation"
      open={c.open}
      onToggle={(event) => c.setOpen(event.currentTarget.open)}
    >
      <summary>
        <b>Memory consolidation</b>
        <small>
          {c.open
            ? c.status.pending
              ? 'Reading status…'
              : c.status.error
                ? 'Status unavailable'
                : consolidationLabel(status)
            : 'Configuration and recorded history'}
        </small>
      </summary>
      <p className="fine-print">
        Reported settings and records for this assistant. Enabled settings do
        not mean work is currently running.
      </p>
      {c.status.error && (
        <p className="error" role="alert">
          {c.status.error}
        </p>
      )}
      {status && (
        <>
          <p>{consolidationLabel(status)}</p>
          {status.provider && (
            <p className="fine-print">Memory provider: {status.provider}</p>
          )}
          <p className="fine-print">
            Search availability:{' '}
            {status.embedding.checked === false
              ? 'not checked during this refresh'
              : status.embedding.ok
                ? 'available'
                : status.embedding.error || 'not confirmed'}
          </p>
          {dreaming?.timezone && (
            <p className="fine-print">Schedule timezone: {dreaming.timezone}</p>
          )}
          {dreaming?.phases && (
            <div className="settings-list">
              {(['light', 'deep', 'rem'] as const).map((key) => {
                const phase = dreaming.phases?.[key]
                if (!phase) return null
                return (
                  <div className="list-item" key={key}>
                    <h3>
                      {
                        {
                          light: 'Light consolidation',
                          deep: 'Long-term consolidation',
                          rem: 'Pattern review',
                        }[key]
                      }
                    </h3>
                    <p>
                      {phase.enabled ? 'Enabled' : 'Disabled'}
                      {phase.cron && (
                        <>
                          {' '}
                          · <code>{phase.cron}</code>
                        </>
                      )}
                    </p>
                    <p className="fine-print">
                      {phase.managedCronPresent
                        ? 'Managed schedule reported'
                        : 'No managed schedule reported'}
                      {typeof phase.nextRunAtMs === 'number' && (
                        <>
                          {' '}
                          · Next scheduled run:{' '}
                          <time>
                            {new Date(phase.nextRunAtMs).toLocaleString()}
                          </time>
                        </>
                      )}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
          {typeof dreaming?.promotedTotal === 'number' && (
            <p className="fine-print">
              Recorded promotions: {dreaming.promotedTotal}
            </p>
          )}
          {dreaming?.lastPromotedAt && (
            <p className="fine-print">
              Last recorded promotion: {dreaming.lastPromotedAt}
            </p>
          )}
          {(dreaming?.storeError || dreaming?.phaseSignalError) && (
            <p className="error" role="alert">
              Some consolidation records could not be read.
            </p>
          )}
        </>
      )}
      {c.connection.supported('doctor.memory.dreamDiary') && (
        <details
          open={c.diaryOpen}
          onToggle={(event) => {
            event.stopPropagation()
            c.setDiaryOpen(event.currentTarget.open)
          }}
        >
          <summary>Recorded consolidation diary</summary>
          {c.diary.pending && <p role="status">Reading diary…</p>}
          {c.diary.error && (
            <p className="error" role="alert">
              {c.diary.error}
            </p>
          )}
          {diary &&
            (diary.found ? (
              <>
                {typeof diary.updatedAtMs === 'number' && (
                  <p className="fine-print">
                    Updated{' '}
                    <time>{new Date(diary.updatedAtMs).toLocaleString()}</time>
                  </p>
                )}
                {content.length > 50_000 && (
                  <p className="fine-print">
                    Showing the first 50,000 characters. Open the canonical
                    diary in Workspace to inspect the full file.
                  </p>
                )}
                {content ? (
                  <MessageContent text={content.slice(0, 50_000)} />
                ) : (
                  <p>The recorded diary is empty.</p>
                )}
              </>
            ) : (
              <p className="fine-print">
                No consolidation diary reported for this assistant.
              </p>
            ))}
        </details>
      )}
      <button
        className="text-button"
        disabled={
          c.status.pending || c.diary.pending || c.connection.status !== 'ready'
        }
        onClick={c.refresh}
      >
        Refresh memory status
      </button>
    </details>
  )
}
