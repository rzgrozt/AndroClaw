import { useEffect, useState } from 'react'
import { native, type RuntimeState } from '../lib/native'
import { bridge } from '../lib/bridge'
import { gateway } from '../lib/gateway'
import { Providers } from './Providers'
import { errorText } from './hooks'
import { SettingsStorage } from '../screens/SettingsStorage'
import { SettingsTools } from '../screens/SettingsTools'
import { SettingsStatus } from '../screens/SettingsStatus'
import { NotificationSettings } from './NotificationSettings'

export function Settings() {
  const [runtime, setRuntime] = useState<RuntimeState | null>(null)
  const [error, setError] = useState('')
  const [panel, setPanel] = useState('')
  const [theme, setTheme] = useState(() => localStorage.getItem('androclaw.theme') || 'system')
  const [storage] = useState(() => bridge.callJson<Record<string, unknown>>('getStorageInfo'))
  useEffect(() => {
    let current = true
    const refresh = () => native<RuntimeState>('runtime').then(value => { if (current) setRuntime(value) }).catch(e => { if (current) setError(errorText(e)) })
    void refresh()
    const timer = setInterval(() => void refresh(), 5_000)
    return () => { current = false; clearInterval(timer) }
  }, [])
  async function setPreference(name: string, value: boolean) {
    try { await native('preferences', { [name]: value }); setRuntime(await native<RuntimeState>('runtime')) } catch (e) { setError(errorText(e)) }
  }
  function changeTheme(value: string) { setTheme(value); localStorage.setItem('androclaw.theme', value); document.documentElement.dataset.theme = value; window.dispatchEvent(new Event('androclaw:appearance')) }
  if (panel === 'tools' || panel === 'diagnostics' || panel === 'storage') return <div className="legacy-panel"><button className="text-button" onClick={() => setPanel('')}>← Settings</button>{panel === 'tools' ? <SettingsTools /> : panel === 'diagnostics' ? <SettingsStatus /> : <SettingsStorage />}</div>
  return <div className="page-content">
    <div className="page-intro"><p className="eyebrow">SETTLE IN</p><h1>Just <em>your way.</em></h1><p>Your models, your boundaries, your little preferences.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    <section><h2>A mind to work with</h2><button className="setting-row" onClick={() => setPanel(panel === 'providers' ? '' : 'providers')}><span><b>Models & providers</b><small>Connections, default model, and fallbacks</small></span><span>↗</span></button>{panel === 'providers' && <Providers />}</section>
    <section><h2>Here, even when you are away</h2><div className="runtime-summary"><i className={`status-dot ${runtime?.state.phase === 'running' ? 'good' : ''}`} /><span>{runtime?.state.message || 'Reading runtime health…'}</span></div><div className="button-row"><button className="secondary" onClick={() => void native('start').then(() => gateway.connect()).catch(e => setError(errorText(e)))}>Start assistant</button><button className="secondary" onClick={() => void native('pause').then(() => gateway.disconnect()).catch(e => setError(errorText(e)))}>Pause</button></div>
      <div className="setting-row"><span><b>Start after restart</b><small>Recover after a phone reboot when Android permits</small></span><button className={`toggle ${runtime?.boot ? 'on' : ''}`} aria-label="Start after restart" aria-pressed={!!runtime?.boot} onClick={() => void setPreference('boot', !runtime?.boot)}><span /></button></div>
      <div className="setting-row"><span><b>Keep the phone awake</b><small>Optional partial wake lock; uses more battery</small></span><button className={`toggle ${runtime?.wakeLock ? 'on' : ''}`} aria-label="Keep the phone awake" aria-pressed={!!runtime?.wakeLock} onClick={() => void setPreference('wakeLock', !runtime?.wakeLock)}><span /></button></div>
      <button className="setting-row" onClick={() => bridge.call('requestBatteryOptimizationExclusion')}><span><b>Battery preferences</b><small>Review Android restrictions on background work</small></span><span>↗</span></button><p className="fine-print">Force-stop, Doze, and manufacturer battery management can interrupt background work. A foreground notification does not guarantee a healthy Gateway.</p>
    </section>
    <NotificationSettings />
    <section><h2>A familiar voice</h2><p>Dictation uses your Android speech service and only fills the message draft. You choose when to send it. Your speech service may process audio online.</p>
      <div className="setting-row"><span><b>Prefer offline dictation</b><small>Requests an offline recognizer when your Android service supports it</small></span><button className={`toggle ${runtime?.preferOfflineVoice !== false ? 'on' : ''}`} aria-label="Prefer offline dictation" aria-pressed={runtime?.preferOfflineVoice !== false} onClick={() => void setPreference('preferOfflineVoice', runtime?.preferOfflineVoice === false)}><span /></button></div>
    </section>
    <section><h2>A comfortable space</h2><label>Appearance<select value={theme} onChange={e => changeTheme(e.target.value)}><option value="system">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label></section>
    <section><h2>Your data, your home</h2><p>Your conversations, credentials, and workspace use Android private app storage. No AndroClaw account, analytics, or advertising.</p><p className="fine-print">Your chosen cloud model receives prompts and relevant context. Only a local model server performs local inference.</p>{storage && <p className="fine-print">Storage information is available in the storage inspector.</p>}<button className="setting-row" onClick={() => setPanel('storage')}><span><b>Local storage</b><small>Inspect runtime files and cache usage</small></span><span>↗</span></button></section>
    <section><h2>A little further under the hood</h2><button className="setting-row" onClick={() => setPanel('diagnostics')}><span><b>Runtime diagnostics</b><small>Installed versions, process checks, and recovery</small></span><span>↗</span></button><button className="setting-row" onClick={() => setPanel('tools')}><span><b>Tools & integrations</b><small>Optional tools supported by this runtime</small></span><span>↗</span></button><button className="setting-row" onClick={() => bridge.call('showTerminal')}><span><b>Advanced terminal</b><small>Full local shell access for experienced users</small></span><span>↗</span></button></section>
    <footer className="about-footer"><span className="brand-mark" aria-hidden="true">a</span><b>AndroClaw</b><p>Built on OpenClaw and openclaw-android.<br />Open source. At home on your phone.</p><button className="text-button" onClick={() => bridge.call('openUrl', 'https://github.com/AidanPark/openclaw-android')}>Upstream project & licenses ↗</button></footer>
  </div>
}
