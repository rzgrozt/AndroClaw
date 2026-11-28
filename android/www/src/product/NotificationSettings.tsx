import { useEffect, useState } from 'react'
import { native } from '../lib/native'
import { errorText } from './hooks'

interface Preferences { enabled: boolean; replies: boolean; tasks: boolean; approvals: boolean; discoveries: boolean; runtime: boolean; quietEnabled: boolean; quietStart: number; quietEnd: number }
interface Status { preferences: Preferences; systemAllowed: boolean; observer: { phase: string; connected: boolean } }
const clock = (minutes: number) => `${Math.floor(minutes / 60).toString().padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}`
const minutes = (time: string) => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute }
export function NotificationSettings() {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let current = true
    const refresh = () => { void native<Status>('notificationSettings').then(value => { if (current) setStatus(value) }).catch(e => { if (current) setError(errorText(e)) }) }
    refresh()
    window.addEventListener('native:webview_shown', refresh)
    const timer = setInterval(refresh, 15_000)
    return () => { current = false; clearInterval(timer); window.removeEventListener('native:webview_shown', refresh) }
  }, [])
  async function update(key: keyof Preferences, value: boolean | number) {
    setBusy(true); setError('')
    try { await native('notificationPreferences', { [key]: value }); setStatus(await native<Status>('notificationSettings')) } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const choices: { key: keyof Preferences; label: string; detail: string }[] = [
    { key: 'enabled', label: 'Assistant notifications', detail: 'Receive updates from your local assistant' },
    { key: 'replies', label: 'Replies while you are away', detail: 'A conversation has a new response' },
    { key: 'tasks', label: 'Scheduled task results', detail: 'Completed tasks and runs that need attention' },
    { key: 'approvals', label: 'Approval requests', detail: 'Review a request before work continues' },
    { key: 'discoveries', label: 'Discoveries and suggestions', detail: 'New findings shared by your assistant' },
    { key: 'runtime', label: 'Runtime problems', detail: 'The local assistant stopped or needs help' },
    { key: 'quietEnabled', label: 'Quiet hours', detail: 'Keep updates silent during these local times' },
  ]
  return <section aria-label="Notification preferences"><h2>A gentle nudge</h2>
    <p className="fine-print">Experimental in 0.1. Alerts may be delayed or fail to open the expected screen. Conversations and pending approvals remain available inside the app.</p>
    <p>Alerts show a private, general description. Open the app to read messages, commands, or task results.</p>
    {error && <p className="error" role="alert">{error}</p>}
    {!status ? <p className="fine-print">Reading notification preferences…</p> : <>
      {!status.systemAllowed && <p className="error">Android notifications are off. Enable them in Android settings to receive alerts.</p>}
      {choices.map(choice => <div className="setting-row" key={choice.key}><span><b>{choice.label}</b><small>{choice.detail}</small></span><button className={`toggle ${status.preferences[choice.key] ? 'on' : ''}`} aria-label={choice.label} aria-pressed={!!status.preferences[choice.key]} disabled={busy || (choice.key !== 'enabled' && !status.preferences.enabled)} onClick={() => void update(choice.key, !status.preferences[choice.key])}><span /></button></div>)}
      {status.preferences.quietEnabled && <div className="button-row"><label>Quiet from<input aria-label="Quiet from" type="time" disabled={busy} value={clock(status.preferences.quietStart)} onChange={e => { if (e.target.value) void update('quietStart', minutes(e.target.value)) }} /></label><label>Until<input aria-label="Quiet until" type="time" disabled={busy} value={clock(status.preferences.quietEnd)} onChange={e => { if (e.target.value) void update('quietEnd', minutes(e.target.value)) }} /></label></div>}
      <p className="fine-print">During quiet hours, notifications still appear silently. Matching start and end times silence the whole day. Android permission, channel settings, and Do Not Disturb also apply.</p>
      <p className="fine-print">Background event connection: {status.observer.connected ? 'connected' : status.preferences.enabled ? status.observer.phase : 'disabled'}.</p>
    </>}
    <button className="text-button" onClick={() => void native('openNotificationSettings').catch(e => setError(errorText(e)))}>Android notification settings ↗</button>
  </section>
}
