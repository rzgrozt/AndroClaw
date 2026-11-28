import { useEffect, useRef, useState } from 'react'
import { Bell, MessageCircle, CalendarDays, ShieldQuestion, Sparkles, Radio, Moon, ExternalLink } from 'lucide-react'
import { native } from '../lib/native'
import { errorText } from './hooks'
import { SettingRow, Switch } from './ui/Primitives'

interface Preferences { enabled: boolean; replies: boolean; tasks: boolean; approvals: boolean; discoveries: boolean; runtime: boolean; quietEnabled: boolean; quietStart: number; quietEnd: number }
interface Status { preferences: Preferences; systemAllowed: boolean; observer: { phase: string; connected: boolean } }
const clock = (minutes: number) => `${Math.floor(minutes / 60).toString().padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}`
const minutes = (time: string) => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute }
export function NotificationSettings() {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const generation = useRef(0)
  useEffect(() => {
    let current = true
    const refresh = () => {
      if (pending.current) return
      const request = ++generation.current
      void native<Status>('notificationSettings').then(value => { if (current && request === generation.current) setStatus(value) }).catch(e => { if (current && request === generation.current) setError(errorText(e)) })
    }
    refresh(); window.addEventListener('native:webview_shown', refresh)
    const timer = setInterval(refresh, 15_000)
    return () => { current = false; clearInterval(timer); window.removeEventListener('native:webview_shown', refresh) }
  }, [])
  async function update(key: keyof Preferences, value: boolean | number) {
    if (pending.current) return
    pending.current = true; generation.current++; setBusy(true); setError('')
    try { await native('notificationPreferences', { [key]: value }); setStatus(await native<Status>('notificationSettings')) }
    catch (e) { setError(errorText(e)) } finally { pending.current = false; setBusy(false) }
  }
  const choices = [
    { key: 'enabled', label: 'Assistant notifications', detail: 'Updates from your local assistant', icon: Bell },
    { key: 'replies', label: 'Replies while you’re away', detail: 'A conversation has a new response', icon: MessageCircle },
    { key: 'tasks', label: 'Scheduled task results', detail: 'Completed runs and tasks needing attention', icon: CalendarDays },
    { key: 'approvals', label: 'Approval requests', detail: 'Review a decision before work continues', icon: ShieldQuestion },
    { key: 'discoveries', label: 'Discoveries & suggestions', detail: 'Findings shared by your assistant', icon: Sparkles },
    { key: 'runtime', label: 'Runtime problems', detail: 'Your local assistant needs help', icon: Radio },
    { key: 'quietEnabled', label: 'Quiet hours', detail: 'Keep updates silent during these times', icon: Moon },
  ] as const
  return <section aria-label="Notification preferences">
    <div className="surface-panel"><span className="tag quiet">Experimental</span><p className="settings-detail-copy">Alerts use a private, general description. Messages, commands, and results stay inside the app. Delivery and deep links are still being verified; open Assistant or Activity directly if an alert takes you to the wrong screen.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    {!status ? <div className="inline-status" role="status"><span className="spinner" />Reading notification preferences…</div> : <>
      {!status.systemAllowed && <p className="error">Android notifications are off. Enable them in Android settings to receive alerts.</p>}
      <div className="settings-list surface-panel notification-choices">{choices.map(choice => <SettingRow key={choice.key} icon={choice.icon} title={choice.label} detail={choice.detail} trailing={<Switch label={choice.label} checked={!!status.preferences[choice.key]} disabled={busy || (choice.key !== 'enabled' && !status.preferences.enabled)} onChange={() => void update(choice.key, !status.preferences[choice.key])} />} />)}</div>
      {status.preferences.quietEnabled && <div className="surface-panel quiet-hours"><div className="button-row"><label>Quiet from<input aria-label="Quiet from" type="time" disabled={busy} value={clock(status.preferences.quietStart)} onChange={e => { if (e.target.value) void update('quietStart', minutes(e.target.value)) }} /></label><label>Until<input aria-label="Quiet until" type="time" disabled={busy} value={clock(status.preferences.quietEnd)} onChange={e => { if (e.target.value) void update('quietEnd', minutes(e.target.value)) }} /></label></div><p className="fine-print">Updates still appear silently. Matching times silence the whole day. Android permission and Do Not Disturb also apply.</p></div>}
      <p className="fine-print">Background event connection: {status.observer.connected ? 'connected' : status.preferences.enabled ? status.observer.phase : 'disabled'}.</p>
    </>}
    <button className="secondary wide" onClick={() => void native('openNotificationSettings').catch(e => setError(errorText(e)))}>Android notification settings<ExternalLink size={15} /></button>
  </section>
}
