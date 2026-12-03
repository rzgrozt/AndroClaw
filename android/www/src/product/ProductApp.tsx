import { transitions } from '../lib/motion'
import { useEffect, useState } from 'react'
import { MotionConfig } from 'motion/react'
import { bridge } from '../lib/bridge'
import { gateway } from '../lib/gateway'
import { native } from '../lib/native'
import { useAppearance } from '../lib/appearance'
import { useRoute } from '../lib/router'
import { Onboarding } from './Onboarding'
import { ConfirmationHost } from './ui/ConfirmationHost'
import { AppShell } from '../app/AppShell'
import { routePath } from '../app/navigation/routes'
import '../styles/product.css'

export function ProductApp() {
  const { navigate } = useRoute()
  const appearance = useAppearance()
  const [onboarded, setOnboarded] = useState(() => {
    const status = bridge.callJson<{ platformInstalled?: boolean }>('getSetupStatus')
    return !!status?.platformInstalled && localStorage.getItem('androclaw.onboarded') === '1'
  })
  useEffect(() => {
    if (onboarded) void gateway.connect()
    return () => gateway.disconnect()
  }, [onboarded])
  useEffect(() => {
    const apply = () => { void native('appearance', { theme: localStorage.getItem('androclaw.theme') || 'system' }).catch(() => {}) }
    const system = matchMedia('(prefers-color-scheme: dark)')
    apply(); system.addEventListener('change', apply); window.addEventListener('androclaw:appearance', apply)
    return () => { system.removeEventListener('change', apply); window.removeEventListener('androclaw:appearance', apply) }
  }, [])
  useEffect(() => {
    if (!onboarded) return
    let current = true
    const open = () => { void native<{ route?: { destination: string; sessionKey?: string; jobId?: string; approvalId?: string } }>('consumeNotificationRoute').then(({ route }) => {
      if (!current || !route) return
      if (route.destination !== 'assistant' && route.destination !== 'activity') return
      navigate(routePath({ destination: route.destination, sessionKey: route.sessionKey, jobId: route.jobId, approvalId: route.approvalId }))
    }).catch(() => {}) }
    open(); window.addEventListener('native:notification_route', open)
    return () => { current = false; window.removeEventListener('native:notification_route', open) }
  }, [onboarded, navigate])
  useEffect(() => {
    if (!onboarded) return
    let current = true, wasBusy = false, receivedEvent = false
    const changed = (value: { busy?: boolean; changeId?: string }) => {
      if (!current) return
      if (value.busy) { wasBusy = true; gateway.disconnect(); return }
      const newPair = !!value.changeId && localStorage.getItem('androclaw.lastRuntimeChange') !== value.changeId
      if (newPair) {
        for (const key of Object.keys(localStorage)) if (key.startsWith('androclaw.token.')) localStorage.removeItem(key)
        localStorage.setItem('androclaw.lastRuntimeChange', value.changeId!)
      }
      if (wasBusy || newPair) {
        wasBusy = false
        // A fresh Gateway epoch reloads canonical history and subscriptions; unsent drafts are retained.
        gateway.disconnect(); void gateway.connect()
      }
    }
    const event = (value: Event) => { receivedEvent = true; changed((value as CustomEvent).detail) }
    void native<{ busy?: boolean; changeId?: string }>('runtimeChangeStatus').then(value => { if (!receivedEvent) changed(value) }).catch(() => {})
    window.addEventListener('native:runtime_change', event)
    return () => { current = false; window.removeEventListener('native:runtime_change', event) }
  }, [onboarded])
  useEffect(() => {
    if (!onboarded) return
    let current = true
    const restored = (value: { restoreId?: string }) => {
      if (!current || !value.restoreId || localStorage.getItem('androclaw.lastRestoreId') === value.restoreId) return
      gateway.disconnect()
      for (const key of Object.keys(localStorage)) if (key.startsWith('androclaw.token.')) localStorage.removeItem(key)
      localStorage.removeItem('androclaw.selectedSession')
      localStorage.removeItem('androclaw.drafts.v1')
      localStorage.setItem('androclaw.lastRestoreId', value.restoreId)
      window.location.hash = '#/assistant'
      window.location.reload()
    }
    const event = (value: Event) => restored((value as CustomEvent<{ restoreId?: string }>).detail)
    void native<{ restoreId?: string }>('backupStatus').then(restored).catch(() => {})
    window.addEventListener('native:backup_state', event)
    return () => { current = false; window.removeEventListener('native:backup_state', event) }
  }, [onboarded])
  return <MotionConfig reducedMotion={appearance.reduceMotion ? 'always' : 'user'} transition={transitions.standard}>
    <div className="androclaw"><div className="ambient-layer" aria-hidden="true" />
      {!onboarded ? <Onboarding onComplete={() => { localStorage.setItem('androclaw.onboarded', '1'); setOnboarded(true); navigate('/assistant') }} /> : <AppShell />}
      <div className="overlay-layer" /><ConfirmationHost />
    </div>
  </MotionConfig>
}
