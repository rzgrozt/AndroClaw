import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, Download, Upload, LockKeyhole, ShieldCheck, Check, ArrowRight } from 'lucide-react'
import { native } from '../lib/native'
import { useRoute } from '../lib/router'
import { confirmAction } from '../lib/confirmAction'
import { IconTile, Segmented } from './ui/Primitives'
import { errorText } from './hooks'

interface BackupStatus {
  phase: string; operation: string; message: string; busy: boolean; canCancel: boolean; restoreId?: string
  preview?: { id: string; date: string; version: string; files: number; bytes: number }
}
const terminal = new Set(['idle', 'complete', 'restored', 'cancelled', 'error'])
const size = (bytes: number) => bytes < 1_048_576 ? `${Math.ceil(bytes / 1024).toLocaleString()} KB` : `${(bytes / 1_048_576).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`
export function BackupSettings() {
  const [status, setStatus] = useState<BackupStatus | null>(null)
  const [mode, setMode] = useState('export')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const pending = useRef(false)
  const alive = useRef(true)
  const generation = useRef(0)
  const { path } = useRoute()
  const refresh = useCallback(async () => {
    const request = ++generation.current
    const value = await native<BackupStatus>('backupStatus')
    if (alive.current && request === generation.current) setStatus(value)
    return value
  }, [])
  useEffect(() => {
    if (!path.startsWith('/settings')) return
    alive.current = true
    const read = () => { void refresh().catch(e => { if (alive.current) setError(errorText(e)) }) }
    const visible = () => { if (!document.hidden) read() }
    read()
    const timer = setInterval(visible, 1_500)
    window.addEventListener('native:backup_state', read)
    window.addEventListener('native:webview_shown', read)
    document.addEventListener('visibilitychange', visible)
    return () => {
      alive.current = false; clearInterval(timer)
      window.removeEventListener('native:backup_state', read)
      window.removeEventListener('native:webview_shown', read)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [path, refresh])
  async function submit() {
    if (pending.current || password.length < 12 || (mode === 'export' && password !== repeat)) return
    pending.current = true; setSubmitting(true); setError('')
    const secret = password
    setPassword(''); setRepeat('')
    try { await native('backupBegin', { mode, passphrase: secret }); await refresh() }
    catch (e) {
      // Reconcile after a picker hides the page before the initial response arrives.
      const latest = await refresh().catch(() => null)
      if (alive.current && (!latest || terminal.has(latest.phase))) setError(errorText(e))
    } finally { pending.current = false; if (alive.current) setSubmitting(false) }
  }
  async function cancel() {
    if (pending.current) return
    pending.current = true; setError('')
    try { await native('backupCancel'); await refresh() }
    catch (e) { if (alive.current) setError(errorText(e)) } finally { pending.current = false }
  }
  async function restore() {
    if (!status?.preview || pending.current) return
    const previewId = status.preview.id
    if (!await confirmAction({ title: 'Replace your assistant data?', description: 'Current conversations, memory, and provider setup will be replaced. Active work will stop and unsent drafts will be cleared. A previous state copy is kept for recovery.', confirmLabel: 'Replace & restore', destructive: true })) return
    pending.current = true; setSubmitting(true); setError('')
    try { await native('backupConfirm', { id: previewId }); await refresh() }
    catch (e) { if (alive.current) setError(errorText(e)) } finally { pending.current = false; if (alive.current) setSubmitting(false) }
  }
  const running = !!status && (!terminal.has(status.phase) || status.busy)
  const preview = status?.phase === 'ready' ? status.preview : null
  const success = status?.phase === 'complete' || status?.phase === 'restored'
  return <section className="backup-settings" aria-label="Encrypted backup and restore">
    <div className="surface-panel backup-intro"><IconTile icon={LockKeyhole} /><h2>Your workspace. In your hands.</h2><p className="settings-detail-copy">Keep a private copy of your conversations, memory, provider credentials, and workspaces. Only an encrypted file leaves the app.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    {!status ? <div className="inline-status" role="status"><span className="spinner" />Reading backup options…</div> : <>
      {status.message && <div className={status.phase === 'error' ? 'error' : 'surface-panel backup-status'} role={status.phase === 'error' ? 'alert' : 'status'} aria-live="polite">{status.busy ? <span className="spinner" /> : success ? <Check size={19} aria-hidden="true" /> : <ShieldCheck size={19} aria-hidden="true" />}<span>{status.message}</span></div>}
      {preview && <div className="surface-panel backup-review"><span className="tag"><ShieldCheck size={12} />Verified backup</span><h2>Ready when you are.</h2><dl><div><dt>Saved</dt><dd>{new Date(preview.date).toLocaleString()}</dd></div><div><dt>Engine</dt><dd>{preview.version}</dd></div><div><dt>Contents</dt><dd>{preview.files.toLocaleString()} files · {size(preview.bytes)}</dd></div></dl><p className="settings-detail-copy">Your current data is unchanged. Restoring replaces it with this copy; it does not merge conversations.</p><button className="primary wide" disabled={submitting} onClick={() => void restore()}><Upload size={16} />Review replacement</button></div>}
      {running && !preview && <p className="fine-print">You can leave this screen; the operation continues. Assistant work pauses while a snapshot or replacement is made.</p>}
      {status.canCancel && <button className="secondary wide" onClick={() => void cancel()}>{preview ? 'Keep current data' : status.phase === 'choosing' ? 'Cancel file selection' : 'Cancel safely'}</button>}
      {!running && <form className="surface-panel backup-form" onSubmit={event => { event.preventDefault(); void submit() }}>
        <Segmented id="backup-mode" label="Backup action" value={mode} options={[{ value: 'export', label: 'Back up', icon: Download }, { value: 'import', label: 'Restore', icon: Upload }]} onChange={value => { setMode(value); setPassword(''); setRepeat(''); setError('') }} />
        <h2>{mode === 'export' ? 'Make an encrypted copy' : 'Bring your workspace back'}</h2>
        <p className="settings-detail-copy">{mode === 'export' ? 'Choose a long, unique passphrase, then save the file using Android’s file picker.' : 'Enter the backup’s passphrase, then choose its encrypted file. You will review the backup before anything is replaced.'}</p>
        <label htmlFor="backup-password">{mode === 'export' ? 'Backup passphrase' : 'Your backup’s passphrase'}</label><input id="backup-password" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} minLength={12} maxLength={1024} required value={password} disabled={submitting} aria-describedby="backup-password-note" onChange={event => setPassword(event.target.value)} />
        <p id="backup-password-note" className="fine-print">At least 12 characters. The passphrase stays in memory for this operation and cannot be recovered if forgotten.</p>
        {mode === 'export' && <><label htmlFor="backup-repeat">Confirm passphrase</label><input id="backup-repeat" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={1024} required value={repeat} disabled={submitting} aria-invalid={!!repeat && repeat !== password} onChange={event => setRepeat(event.target.value)} />{repeat && repeat !== password && <p className="fine-print">The passphrases need to match.</p>}</>}
        <button type="submit" className="primary wide" disabled={submitting || password.length < 12 || (mode === 'export' && password !== repeat)}>{submitting ? <span className="spinner" /> : mode === 'export' ? <Archive size={16} /> : <Upload size={16} />}{mode === 'export' ? 'Choose where to save' : 'Choose backup file'}<ArrowRight size={15} /></button>
      </form>}
      <p className="fine-print">Restore requires the same OpenClaw engine version. Appearance, Android permissions, and files outside supported private workspaces stay on their current device. External environment secrets are not included.</p>
    </>}
  </section>
}
