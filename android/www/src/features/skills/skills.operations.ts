interface OperationState {
  busy: boolean
  revision: number
  label: string
  error: string
  notice: string
}

/** One observed RPC operation across catalog mounts; no independent package or skill state. */
export function createSkillOperations() {
  let state: OperationState = {
    busy: false,
    revision: 0,
    label: '',
    error: '',
    notice: '',
  }
  const listeners = new Set<() => void>()
  function publish(next: OperationState) {
    state = next
    listeners.forEach((listener) => listener())
  }
  return {
    snapshot: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    clearFeedback: () => publish({ ...state, error: '', notice: '' }),
    async perform(
      label: string,
      action: () => Promise<string>,
    ): Promise<boolean> {
      if (state.busy) return false
      publish({ ...state, busy: true, label, error: '', notice: '' })
      try {
        const notice = await action()
        publish({ ...state, busy: false, revision: state.revision + 1, notice })
        return true
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : 'The operation did not finish. Refresh availability before retrying.'
        publish({
          ...state,
          busy: false,
          revision: state.revision + 1,
          error: `${label.replace(/…$/, '')}: ${message}`.slice(0, 2000),
        })
        return false
      }
    },
  }
}
export const skillOperations = createSkillOperations()
