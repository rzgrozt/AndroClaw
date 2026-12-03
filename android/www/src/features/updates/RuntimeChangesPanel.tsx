import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react'
import { native } from '../../lib/native'
import { confirmAction } from '../../lib/confirmAction'
import { usePageActive } from '../../app/lifecycle/PageActivity'

interface Pair { engine: string; node: string }
export interface RuntimeChangeStatus {
  phase: string
  message: string
  busy: boolean
  canCancel: boolean
  preview?: { id: string; from: Pair; to: Pair }
  previous?: Pair
  progress?: { stage?: string; received?: number; total?: number }
  changeId?: string
}
const steps: Record<string, string> = {
  download_node: 'Downloading Node.js', extract_node: 'Preparing Node.js', download_engine: 'Downloading OpenClaw',
  install_engine: 'Installing the private candidate', postinstall: 'Preparing bundled plugins', verify_inventory: 'Verifying installed files',
  adapt_engine: 'Applying Android compatibility', candidate_prepared: 'Runtime candidate prepared',
  inspect_state: 'Inspecting your data copy', relocate_state: 'Preparing workspace paths', stage_plugins: 'Preserving plugin dependencies',
  migrate_databases: 'Checking database migration', check_staged_health: 'Checking the candidate Gateway',
  finalize_state_paths: 'Finalizing data paths', state_prepared: 'Data copy verified',
}
export function RuntimeChangesPanel() {
  const active = usePageActive()
  const [status, setStatus] = useState<RuntimeChangeStatus>()
  const [error, setError] = useState('')
  const [acting, setActing] = useState(false)
  const mounted = useRef(false), reading = useRef(false), actionPending = useRef(false)
  const refresh = useCallback(async () => {
    if (reading.current) return
    reading.current = true
    try {
      const value = await native<RuntimeChangeStatus>('runtimeChangeStatus')
      if (mounted.current) { setStatus(value); setError('') }
    } catch { if (mounted.current) setError('Runtime change status could not be read. Please retry.') }
    finally { reading.current = false }
  }, [])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    if (!active) return
    void refresh()
    const update = () => { void refresh() }
    window.addEventListener('native:runtime_change', update)
    return () => window.removeEventListener('native:runtime_change', update)
  }, [active, refresh])
  useEffect(() => {
    if (!active || !status?.busy) return
    const timer = setInterval(() => { void refresh() }, 1500)
    return () => clearInterval(timer)
  }, [active, status?.busy, refresh])
  async function act(operation: string, args: Record<string, unknown> = {}) {
    if (actionPending.current) return
    actionPending.current = true; setActing(true); setError('')
    try {
      const accepted = await native<boolean>(operation, args)
      if (!accepted) throw new Error('This runtime action is no longer available. Refresh the status and try again.')
      await refresh()
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : 'The runtime action could not start.') }
    finally { actionPending.current = false; if (mounted.current) setActing(false) }
  }
  async function prepare() {
    if (await confirmAction({ title: 'Prepare the approved runtime?', description: 'Your assistant will pause while the app downloads verified runtime files, backs up your data and checks migration in a private copy. You can review or cancel before applying. The review expires after 15 minutes.', confirmLabel: 'Prepare runtime' })) void act('runtimeChangePrepare')
  }
  async function apply() {
    const id = status?.preview?.id
    if (id && await confirmAction({ title: 'Apply this runtime?', description: 'The verified runtime, conversations and workspaces will be activated together. If the installed health check fails, the previous runtime and matching data will be restored.', confirmLabel: 'Apply runtime' })) void act('runtimeChangeApply', { id })
  }
  async function rollback() {
    if (await confirmAction({ title: 'Restore the previous runtime and data?', description: 'Conversations, settings and workspace changes made since the previous snapshot will no longer be active. The current data will be retained privately for recovery. Export an encrypted backup first if you want a separate copy of newer work.', confirmLabel: 'Restore previous runtime', destructive: true })) void act('runtimeChangeRollback', { confirmDataRollback: true })
  }
  const progress = status?.progress
  const downloaded = typeof progress?.received === 'number' && progress.received >= 0
    ? `${(progress.received / 1048576).toFixed(1)} MB${typeof progress.total === 'number' && progress.total > 0 ? ` of ${(progress.total / 1048576).toFixed(1)} MB` : ''}` : ''
  return <section className="surface-panel" aria-label="Runtime changes">
    <h2>Change your runtime safely</h2>
    <p className="settings-detail-copy">Prepare the OpenClaw and Node.js versions approved by this app. You can also use this to repair the same versions. Newer engine versions become available when an AndroClaw release supports them.</p>
    <p className="fine-print">The assistant stays paused during preparation and review. Its enabled or paused preference is preserved afterward. Runtime checks do not verify a model provider connection.</p>
    {status?.message && <p className={status.phase === 'error' ? 'error' : 'settings-detail-copy'} role={status.phase === 'error' ? 'alert' : 'status'}>{status.busy && <span className="spinner" aria-hidden="true" />} {status.message}</p>}
    {status?.busy && progress?.stage && <p className="fine-print">{steps[progress.stage] || 'Preparing the runtime'}{downloaded && ` · ${downloaded}`}</p>}
    {status?.preview && <>
      <dl className="about-metadata"><div><dt>Current pair</dt><dd>OpenClaw {status.preview.from.engine}<br />Node.js {status.preview.from.node}</dd></div><div><dt>Prepared pair</dt><dd>OpenClaw {status.preview.to.engine}<br />Node.js {status.preview.to.node}</dd></div></dl>
      <button className="primary wide" disabled={acting} onClick={() => void apply()}><ShieldCheck size={16} />Apply prepared runtime</button>
    </>}
    {!status?.busy && <button className="primary wide" disabled={acting || !status || !!error} onClick={() => void prepare()}><RefreshCw size={16} />Prepare approved runtime</button>}
    {status?.canCancel && <button className="secondary wide" disabled={acting} onClick={() => void act('runtimeChangeCancel')}>Cancel runtime change</button>}
    {status?.previous && !status.busy && <>
      <p className="fine-print">Previous snapshot · OpenClaw {status.previous.engine} · Node.js {status.previous.node}. Rollback also restores the data from that snapshot.</p>
      <button className="secondary wide" disabled={acting} onClick={() => void rollback()}><RotateCcw size={16} />Restore previous runtime</button>
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="text-button" disabled={acting} onClick={() => void refresh()}>Refresh runtime status</button>
  </section>
}
