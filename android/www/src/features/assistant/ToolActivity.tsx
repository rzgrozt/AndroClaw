import {
  Wrench,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Circle,
} from 'lucide-react'
import type { ToolExecution } from '../../lib/conversation'

/** Only observed engine tool events; no inferred stages or model reasoning. */
export function ToolActivity({
  events,
  runId,
}: {
  events: ToolExecution[]
  runId: string
}) {
  if (!events.length) return null
  return (
    <details className="execution-card">
      <summary>
        <Wrench size={17} aria-hidden="true" />
        <span>
          Tool activity
          <small>
            {events.length} observed tool{' '}
            {events.length === 1 ? 'entry' : 'entries'}
          </small>
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <ol>
        {events.map((event) => {
          const failed = event.isError === true || event.phase === 'error'
          const succeeded = event.phase === 'end' && event.isError === false
          const Icon = failed ? CircleAlert : succeeded ? CircleCheck : Circle
          return (
            <li key={event.key} className={failed ? 'execution-failed' : ''}>
              <Icon size={16} aria-hidden="true" />
              <span>
                <b>{event.name}</b>
                <small>
                  {failed
                    ? 'Reported an error'
                    : event.phase === 'start'
                      ? 'Started'
                      : event.phase === 'end'
                        ? 'Finished'
                        : event.phase === 'event'
                          ? 'Event received'
                          : event.phase}
                </small>
              </span>
            </li>
          )
        })}
      </ol>
      {runId && (
        <p className="execution-reference">
          Run <code>{runId}</code>
        </p>
      )}
    </details>
  )
}
