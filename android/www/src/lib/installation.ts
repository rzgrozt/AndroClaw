import type { SetupRunEvent, SetupResult } from './setupRun'
export interface InstallationSnapshot {
  setup: { bootstrapInstalled?: boolean; platformInstalled?: boolean }
  bootstrap: { running?: boolean; phase?: string; progress?: number; message?: string; error?: string; errorKind?: string }
  run: SetupRunEvent
  result?: SetupResult
}
export const installStages = ['Prepare Android packages', 'Install compatibility layer', 'Install Node.js', 'Download and install OpenClaw', 'Apply Android adaptations', 'Configure your environment', 'Finish installation']
export function installationView(snapshot: InstallationSnapshot) {
  const { setup, bootstrap, run, result } = snapshot
  const running = run.kind === 'SETUP' && ['running', 'preparing', 'cancelling'].includes(run.phase || '')
  const ready = !!setup.platformInstalled && !bootstrap.running && !running
  const stage = Math.max(0, Math.min(7, run.kind === 'SETUP' ? run.stage || 0 : 0))
  let error = ''
  if (!ready && !bootstrap.running && !running) {
    const reason = run.kind === 'SETUP' ? run.reason : result?.reason
    const messages: Record<string, string> = {
      NO_SPACE: 'There isn’t enough free storage. Free some space, then resume installation.',
      NETWORK: 'The download could not finish. Check your connection, then resume.',
      VERIFY_FAILED: 'A downloaded component could not be verified. Retry on a reliable connection.',
      CANCELLED: 'Installation is paused. You can resume without starting over.',
      INTERRUPTED: 'Installation was interrupted. Resume to continue from the saved files.',
      OPENCLAW_INCOMPLETE: 'OpenClaw did not finish installing. Resume to repair the incomplete download.',
    }
    if (bootstrap.error && !setup.bootstrapInstalled) error = messages[bootstrap.errorKind || ''] || 'The Android environment could not be prepared. Check your connection and storage, then retry.'
    else if (run.kind === 'SETUP' && ['failed', 'cancelled', 'refused'].includes(run.phase || '')) error = messages[reason || ''] || 'Installation could not finish. Your completed downloads are kept; try resuming.'
  }
  return { ready, running: !!bootstrap.running || running, stage, error,
    title: ready ? 'Your environment is ready' : bootstrap.running || !setup.bootstrapInstalled ? 'Prepare the private environment' : installStages[Math.max(0, stage - 1)],
    bootstrapProgress: bootstrap.running && typeof bootstrap.progress === 'number' ? Math.max(0, Math.min(1, bootstrap.progress)) : undefined,
    canPause: running && !!run.cancelable && !run.cancelRequested,
  }
}
