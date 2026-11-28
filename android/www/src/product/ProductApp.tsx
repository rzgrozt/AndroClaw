import { useEffect, useState, useSyncExternalStore } from 'react'
import { bridge } from '../lib/bridge'
import { gateway } from '../lib/gateway'
import { approvals } from '../lib/approvals'
import { native } from '../lib/native'
import { useRoute } from '../lib/router'
import { Assistant } from './Assistant'
import { Activity } from './Activity'
import { Mind } from './Mind'
import { Settings } from './Settings'
import { Onboarding } from './Onboarding'
import '../styles/product.css'

const destinations = ['assistant', 'activity', 'mind', 'settings'] as const
type Destination = typeof destinations[number]
function NavIcon({ name }: { name: Destination }) {
  const paths: Record<Destination, string> = {
    assistant: 'M5 5h14v11H9l-4 3V5Zm4 5h6',
    activity: 'M3 12h4l3-7 4 14 3-7h4',
    mind: 'M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4',
    settings: 'M4 7h16M4 17h16M8 4v6M16 14v6',
  }
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}
export function ProductApp() {
  const { path, navigate } = useRoute()
  const pendingApprovals = useSyncExternalStore(approvals.subscribe, approvals.snapshot)
  const tab: Destination = destinations.find(value => path.startsWith(`/${value}`)) || 'assistant'
  const [onboarded, setOnboarded] = useState(() => {
    const status = bridge.callJson<{ platformInstalled?: boolean }>('getSetupStatus')
    return !!status?.platformInstalled && localStorage.getItem('androclaw.onboarded') === '1'
  })
  useEffect(() => {
    document.documentElement.dataset.theme = localStorage.getItem('androclaw.theme') || 'system'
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
  return <div className="androclaw">
    {!onboarded ? <Onboarding onComplete={() => { localStorage.setItem('androclaw.onboarded', '1'); setOnboarded(true); navigate('/assistant') }} /> : <div className="app-shell">
      <div className="destination">
        <div className="tab-surface" hidden={tab !== 'assistant'}><Assistant /></div>
        <div className="tab-surface" hidden={tab !== 'activity'}><Activity /></div>
        <div className="tab-surface" hidden={tab !== 'mind'}><Mind /></div>
        <div className="tab-surface" hidden={tab !== 'settings'}><Settings /></div>
      </div>
      <nav className="bottom-nav" aria-label="Main navigation">{destinations.map(destination => <button key={destination} aria-current={tab === destination ? 'page' : undefined} className={tab === destination ? 'active' : ''} onClick={() => navigate(`/${destination}`)}><span className="nav-icon"><NavIcon name={destination} />{destination === 'activity' && pendingApprovals.items.length > 0 && <span className="nav-badge" aria-label={`${pendingApprovals.items.length} pending approvals`}>{pendingApprovals.items.length}</span>}</span><span>{destination.charAt(0).toUpperCase() + destination.slice(1)}</span></button>)}</nav>
    </div>}
  </div>
}
