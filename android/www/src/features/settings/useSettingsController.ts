import { useEffect, useRef, useState } from 'react'
import { native, type RuntimeState } from '../../lib/native'
import { gateway } from '../../lib/gateway'
import { useBackHandler } from '../../lib/backNavigation'
import { useRoute } from '../../lib/router'
import {
  parseProductRoute,
  routePath,
  settingsPanels,
} from '../../app/navigation/routes'
import { usePageActive } from '../../app/lifecycle/PageActivity'
import { errorText } from '../../product/hooks'

export function useSettingsController() {
  const [runtime, setRuntime] = useState<RuntimeState | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const reads = useRef(0)
  const { path, navigate } = useRoute()
  const active = usePageActive()
  const panel = parseProductRoute(path).panel || ''
  const setPanel = (value: string) =>
    navigate(
      routePath({
        destination: 'settings',
        panel: settingsPanels.find((panel) => panel === value),
      }),
    )
  useBackHandler(!!panel && active, () => setPanel(''))
  useEffect(() => {
    if (!active) return
    let current = true
    let reading = false
    const refresh = async () => {
      if (reading || pending.current) return
      reading = true
      const generation = reads.current
      try {
        const value = await native<RuntimeState>('runtime')
        if (current && generation === reads.current) setRuntime(value)
      } catch (error) {
        if (current && generation === reads.current) setError(errorText(error))
      } finally { reading = false }
    }
    void refresh()
    const timer = setInterval(() => void refresh(), 5_000)
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [active])
  async function update(operation: string, args = {}) {
    if (pending.current) return
    pending.current = true
    reads.current++
    setBusy(true)
    setError('')
    try {
      await native(operation, args)
      if (operation === 'start') await gateway.connect()
      if (operation === 'pause') gateway.disconnect()
      setRuntime(await native<RuntimeState>('runtime'))
    } catch (e) {
      setError(errorText(e))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  function open(value: string) {
    setError('')
    setPanel(value)
  }
  const phase = runtime?.state.phase
  return { runtime, error, busy, panel, setPanel, update, open, phase }
}
