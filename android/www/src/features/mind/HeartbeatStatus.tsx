import { useEffect, useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { confirmAction } from '../../lib/confirmAction'
import { usePageActive } from '../../app/lifecycle/PageActivity'
import { errorText, useGateway, useResource } from '../../product/hooks'
import {
  HeartbeatService,
  heartbeatLabel,
  type HeartbeatEvent,
} from './heartbeat.service'

const service = new HeartbeatService(gateway)
export function HeartbeatStatus() {
  const connection = useGateway()
  const active = usePageActive()
  const [revision, setRevision] = useState(0)
  const resource = useResource<HeartbeatEvent | null>(
    'last-heartbeat',
    {},
    revision,
  )
  const [ack, setAck] = useState<{ epoch: number; enabled: boolean } | null>(
    null,
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  useEffect(() => {
    if (!active) return
    return gateway.on((event) => {
      if (event.event === 'heartbeat') setRevision((value) => value + 1)
    })
  }, [active])
  if (!connection.supported('last-heartbeat')) return null
  const event = resource.data
  const enabled = ack?.epoch === connection.epoch ? ack.enabled : undefined
  async function setEnabled(next: boolean) {
    if (pending.current) return
    if (
      !(await confirmAction({
        title: next
          ? 'Enable background check-ins?'
          : 'Pause background check-ins?',
        description: next
          ? 'Configured check-ins for all assistants can use your selected model and connected channels. This control applies to the current assistant runtime.'
          : 'Pause periodic check-ins for all assistants for this assistant runtime.',
        confirmLabel: next ? 'Enable check-ins' : 'Pause check-ins',
      }))
    )
      return
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    const epoch = connection.epoch
    try {
      const result = await service.setEnabled(next)
      if (result.ok !== true || typeof result.enabled !== 'boolean')
        throw new Error('The engine did not confirm this change.')
      if (epoch === connection.epoch) setAck({ epoch, enabled: result.enabled })
    } catch (cause) {
      if (epoch === connection.epoch) setError(errorText(cause))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <details className="surface-panel heartbeat-status">
      <summary>
        <b>Background check-ins</b>
        <small>
          {resource.pending
            ? 'Reading status…'
            : resource.error
              ? 'Status unavailable'
              : heartbeatLabel(event)}
        </small>
      </summary>
      <p className="fine-print">
        Latest periodic check-in reported by OpenClaw across assistants.
      </p>
      {resource.error && (
        <p className="error" role="alert">
          {resource.error}
        </p>
      )}
      {!resource.pending && !resource.error && !event && (
        <p className="fine-print">
          No check-in has been reported since the assistant runtime started.
        </p>
      )}
      {event && (
        <>
          <p>
            <time>{new Date(event.ts).toLocaleString()}</time>
            {typeof event.durationMs === 'number' && (
              <span> · {(event.durationMs / 1000).toFixed(1)} seconds</span>
            )}
          </p>
          {(event.message || event.reason) && (
            <p className={event.status === 'failed' ? 'error' : 'fine-print'}>
              {event.message || event.reason}
            </p>
          )}
          {event.preview && (
            <details>
              <summary>Recorded update</summary>
              <p className="selectable">{event.preview}</p>
            </details>
          )}
        </>
      )}
      {enabled !== undefined && (
        <p className="notice" role="status">
          Last confirmed request:{' '}
          {enabled ? 'enable check-ins' : 'pause check-ins'} for this assistant
          runtime.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button
          className="text-button"
          disabled={resource.pending || busy || connection.status !== 'ready'}
          onClick={() => setRevision((value) => value + 1)}
        >
          Refresh check-in status
        </button>
        {connection.supported('set-heartbeats') && (
          <>
            <button
              className="text-button"
              disabled={busy || connection.status !== 'ready'}
              onClick={() => void setEnabled(false)}
            >
              Pause check-ins
            </button>
            <button
              className="text-button"
              disabled={busy || connection.status !== 'ready'}
              onClick={() => void setEnabled(true)}
            >
              Enable check-ins
            </button>
          </>
        )}
      </div>
      <p className="fine-print">
        The engine retains the latest event only. Recurrence and delivery
        settings come from its heartbeat configuration.
      </p>
    </details>
  )
}
