import { useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { confirmAction } from '../../lib/confirmAction'
import { errorText, useGateway, useResource } from '../../product/hooks'
import {
  BrowserService,
  type BrowserStatus,
  type BrowserTab,
} from './browser.service'

const service = new BrowserService(gateway)
export function useBrowserController() {
  const connection = useGateway()
  const [revision, setRevision] = useState(0)
  const resource = useResource<BrowserStatus>(
    'browser.request',
    { target: 'host', method: 'GET', path: '/', timeoutMs: 10_000 },
    revision,
  )
  const tabs = useResource<{ running: boolean; tabs: BrowserTab[] }>(
    'browser.request',
    {
      target: 'host',
      method: 'GET',
      path: '/tabs',
      query: { profile: resource.data?.profile },
      timeoutMs: 10_000,
    },
    revision,
    { enabled: !!resource.data?.running && !resource.error },
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  async function control(action: 'start' | 'stop') {
    if (pending.current || !resource.data?.profile) return
    const profile = resource.data.profile
    if (
      action === 'stop' &&
      !(await confirmAction({
        title: 'Stop the agent browser?',
        description:
          'Browser tasks using this profile can be interrupted. This does not close AndroClaw.',
        confirmLabel: 'Stop browser',
      }))
    )
      return
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await service.control(action, profile)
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
    tabs,
    busy,
    error,
    control,
    refresh: () => setRevision((value) => value + 1),
  }
}
