import { PluginActionError } from './plugins.service.ts'

interface PluginOperation {
  busy: boolean
  revision: number
  label: string
  notice: string
  error: string
}

/** Only pending UI work is shared. Installed packages and credentials stay owned by OpenClaw. */
export function createPluginOperations() {
  let state: PluginOperation = { busy: false, revision: 0, label: '', notice: '', error: '' }
  const listeners = new Set<() => void>()
  function publish(update: Partial<PluginOperation>) {
    state = { ...state, ...update }
    listeners.forEach(listener => listener())
  }
  return {
    snapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    clearFeedback: () => publish({ notice: '', error: '' }),
    async perform(label: string, action: () => Promise<string>): Promise<boolean> {
      if (state.busy) return false
      publish({ busy: true, label, notice: '', error: '' })
      try {
        const notice = await action()
        publish({ busy: false, revision: state.revision + 1, notice })
        return true
      } catch (cause) {
        publish({
          busy: false, revision: state.revision + 1,
          error: cause instanceof PluginActionError ? cause.message : 'The plugin operation could not be confirmed. Refresh its state before retrying; it may already have changed. No automatic retry was made.',
        })
        return false
      }
    },
  }
}

export const pluginOperations = createPluginOperations()
