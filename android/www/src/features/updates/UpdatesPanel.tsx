import { useEffect, useState } from 'react'
import { ArrowUpRight, RefreshCw, ShieldCheck } from 'lucide-react'
import { native } from '../../lib/native'
import { bridge } from '../../lib/bridge'
import { useRoute } from '../../lib/router'
import { SettingRow, Switch } from '../../product/ui/Primitives'
import { createReleaseReader, releasesUrl, selectAppRelease, type RuntimeCompatibility } from './updates.service'

const readReleases = createReleaseReader(() => native('appUpdates'))
export function UpdatesPanel() {
  const { navigate } = useRoute()
  const [runtime, setRuntime] = useState<RuntimeCompatibility | null>(null)
  const [runtimeError, setRuntimeError] = useState('')
  const [retry, setRetry] = useState(0)
  const [previews, setPreviews] = useState(false)
  const [catalog, setCatalog] = useState<unknown>()
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    void native<RuntimeCompatibility>('runtimeCompatibility').then(value => {
      if (current) { setRuntime(value); setRuntimeError('') }
    }).catch(() => { if (current) setRuntimeError('Installed versions could not be read. Please retry.') })
    return () => { current = false }
  }, [retry])
  let selection
  if (catalog && runtime) {
    try { selection = selectAppRelease(catalog, runtime.appVersion, previews) } catch { /* Check errors are shown below. */ }
  }
  async function check() {
    if (checking) return
    setChecking(true); setCatalog(undefined); setError('')
    try {
      const value = await readReleases()
      selectAppRelease(value, runtime?.appVersion || '', previews)
      setCatalog(value)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Release information is unavailable. Please retry.')
    } finally { setChecking(false) }
  }
  const message = selection?.status === 'available' ? `A newer app is available: ${selection.release?.tag}.`
    : selection?.status === 'current' ? 'No newer app was found in the recent releases for this channel.'
    : selection?.status === 'no-release' ? `No ${previews ? 'installable' : 'stable'} APK release was found. ${previews ? '' : 'You can include preview releases below.'}`
    : selection?.status === 'unknown-version' ? 'The installed app version could not be compared. Review the release manually.' : ''
  return <div className="settings-detail">
    <section className="surface-panel">
      <h2>Keep your app current</h2>
      <p className="settings-detail-copy">App releases come from AndroClaw’s own repository. Checking contacts GitHub; it does not send your conversations or provider credentials.</p>
      <p className="fine-print">Installed app · {runtime?.appVersion || 'Reading…'}</p>
      <SettingRow icon={ShieldCheck} title="Include preview releases" detail="Early builds may still have unfinished checks" trailing={<Switch label="Include preview releases" checked={previews} onChange={() => setPreviews(value => !value)} />} />
      <button className="primary wide" disabled={checking} onClick={() => void check()}>{checking ? <span className="spinner" /> : <RefreshCw size={16} />}{checking ? 'Checking releases…' : 'Check for app updates'}</button>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="settings-detail-copy" role="status">{message}</p>}
      {selection?.release && <button className="secondary wide" onClick={() => bridge.call('openUrl', selection.release!.url)}>Review {selection.release.tag}{selection.release.preview ? ' preview' : ''}<ArrowUpRight size={16} /></button>}
      <p className="fine-print">Review the release notes and APK in your browser. Android checks the package signature when you install an update. An update keeps existing data; avoid uninstalling the app first.</p>
      <button className="text-button" onClick={() => bridge.call('openUrl', releasesUrl)}>All AndroClaw releases<ArrowUpRight size={14} /></button>
    </section>
    <section className="surface-panel">
      <h2>Engine compatibility</h2>
      {runtimeError ? <><p className="error" role="alert">{runtimeError}</p><button className="secondary" onClick={() => setRetry(value => value + 1)}>Read installed versions again</button></> : runtime ? <>
        <dl className="about-metadata"><div><dt>OpenClaw installed</dt><dd>{runtime.engine || 'Not verified'}</dd></div><div><dt>Node.js installed</dt><dd>{runtime.node || 'Not verified'}</dd></div><div><dt>App policy</dt><dd>OpenClaw {runtime.admittedEngine}<br />Node.js {runtime.admittedNode}</dd></div></dl>
        <p className="settings-detail-copy" role="status">{runtime.matchesPolicy ? 'Your installed versions match this app’s compatibility policy.' : 'Your installed versions do not currently match the app policy, or could not be verified. Review runtime diagnostics before using the assistant.'}</p>
      </> : <p role="status">Reading installed runtime versions…</p>}
      <p className="settings-detail-copy">Engine and app updates are separate. A newer upstream engine is not automatically compatible with Android. Runtime changes require an admitted version pair, a consistent data backup, migration checks and recovery for the matching engine and state.</p>
      <p className="fine-print">Independent engine migration and rollback are not yet available in this app. The legacy terminal updater is guarded because it cannot satisfy those checks. A newer engine requires a compatible AndroClaw release.</p>
      <div className="button-row"><button className="secondary" onClick={() => navigate('/settings/backup')}>Backup & restore</button><button className="secondary" onClick={() => navigate('/settings/diagnostics')}>Runtime diagnostics</button></div>
    </section>
  </div>
}
