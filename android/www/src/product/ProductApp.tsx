import { transitions } from '../lib/motion'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { MessageCircle, Activity as ActivityIcon, BrainCircuit, SlidersHorizontal } from 'lucide-react'
import { bridge } from '../lib/bridge'
import { gateway } from '../lib/gateway'
import { approvals } from '../lib/approvals'
import { native } from '../lib/native'
import { useAppearance } from '../lib/appearance'
import { useRoute } from '../lib/router'
import { Assistant } from './Assistant'
import { Activity } from './Activity'
import { Mind } from './Mind'
import { Settings } from './Settings'
import { Onboarding } from './Onboarding'
import { ConfirmationHost } from './ui/ConfirmationHost'
import '../styles/product.css'

const destinations = ['assistant', 'activity', 'mind', 'settings'] as const
const navIcons = { assistant: MessageCircle, activity: ActivityIcon, mind: BrainCircuit, settings: SlidersHorizontal }
export function ProductApp() {
  const { path, navigate } = useRoute()
  const appearance = useAppearance()
  const pendingApprovals = useSyncExternalStore(approvals.subscribe, approvals.snapshot)
  const tab = destinations.find(value => path.startsWith(`/${value}`)) || 'assistant'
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
      if (route.destination === 'assistant' && route.sessionKey) window.dispatchEvent(new CustomEvent('androclaw:selectSession', { detail: route.sessionKey }))
      const query = new URLSearchParams()
      if (route.jobId) query.set('job', route.jobId)
      if (route.approvalId) query.set('approval', route.approvalId)
      navigate(`/${route.destination}${query.size ? `?${query}` : ''}`)
    }).catch(() => {}) }
    open(); window.addEventListener('native:notification_route', open)
    return () => { current = false; window.removeEventListener('native:notification_route', open) }
  }, [onboarded, navigate])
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
  const pages = { assistant: <Assistant />, activity: <Activity />, mind: <Mind />, settings: <Settings /> }
  return <MotionConfig reducedMotion={appearance.reduceMotion ? 'always' : 'user'} transition={transitions.standard}>
    <div className="androclaw"><div className="ambient-layer" aria-hidden="true" />
      {!onboarded ? <Onboarding onComplete={() => { localStorage.setItem('androclaw.onboarded', '1'); setOnboarded(true); navigate('/assistant') }} /> : <div className="app-shell">
        <div className="destination">{destinations.map(destination => <motion.div key={destination} className="tab-surface" data-destination={destination} hidden={tab !== destination} initial={false} animate={tab === destination ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}>{pages[destination]}</motion.div>)}</div>
        <div className="dock-wrap"><nav className="bottom-nav glass-chrome" aria-label="Main navigation"><motion.span className="nav-active-surface" aria-hidden="true" initial={false} animate={{ x: `${destinations.indexOf(tab) * 100}%` }} transition={transitions.navigation} />{destinations.map(destination => {
          const Icon = navIcons[destination]
          return <motion.button key={destination} whileTap={{ scale: .94 }} aria-current={tab === destination ? 'page' : undefined} className={tab === destination ? 'active' : ''} onClick={() => navigate(`/${destination}`)}><span className="nav-icon"><Icon size={21} strokeWidth={tab === destination ? 2 : 1.6} aria-hidden="true" />{destination === 'activity' && pendingApprovals.items.length > 0 && <span className="nav-badge" aria-label={`${pendingApprovals.items.length} pending approvals`}>{pendingApprovals.items.length}</span>}</span><span>{destination.charAt(0).toUpperCase() + destination.slice(1)}</span></motion.button>
        })}</nav></div>
      </div>}
      <div className="overlay-layer" /><ConfirmationHost />
    </div>
  </MotionConfig>
}
