import { useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { confirmAction } from '../../lib/confirmAction'
import { errorText, useGateway, useResource } from '../../product/hooks'
import {
  IntegrationsService,
  type ChannelAction,
  type ChannelStatus,
} from './integrations.service'

const service = new IntegrationsService(gateway)
export function useIntegrationsController() {
  const connection = useGateway()
  const [revision, setRevision] = useState(0)
  const [probe, setProbe] = useState(false)
  const resource = useResource<ChannelStatus>(
    'channels.status',
    { probe, timeoutMs: 10_000 },
    revision,
  )
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function act(
    action: ChannelAction,
    channel: string,
    accountId: string,
  ) {
    if (pending.current) return
    if (
      action !== 'start' &&
      !(await confirmAction({
        title:
          action === 'logout'
            ? 'Sign out this connection?'
            : 'Pause this connection?',
        description:
          action === 'logout'
            ? 'OpenClaw will sign out this channel account. You may need the channel plugin’s authentication flow to reconnect. Service-side authorization may remain.'
            : 'This channel will stop receiving tasks until it is resumed. Running conversations may be affected.',
        confirmLabel: action === 'logout' ? 'Sign out' : 'Pause connection',
        destructive: action === 'logout',
      }))
    )
      return
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await service.account(action, channel, accountId)
      setRevision((value) => value + 1)
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return {
    connection,
    resource,
    busy,
    error,
    act,
    refresh: () => {
      setProbe(true)
      setRevision((value) => value + 1)
    },
  }
}
