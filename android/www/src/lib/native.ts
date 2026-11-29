declare global {
  interface Window {
    AndroClaw?: { request(id: string, operation: string, args: string): void }
  }
}
let sequence = 0
const pending = new Map<
  string,
  {
    resolve(value: unknown): void
    reject(error: Error): void
    timer: ReturnType<typeof setTimeout>
  }
>()
window.addEventListener('native:assistant_result', (event) => {
  const { id, value, error } = (event as CustomEvent).detail
  const call = pending.get(id)
  if (!call) return
  pending.delete(id)
  clearTimeout(call.timer)
  if (error) call.reject(new Error(error))
  else call.resolve(value)
})
export function native<T = unknown>(
  operation: string,
  args: Record<string, unknown> = {},
  timeoutMs = 30_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!window.AndroClaw) {
      reject(new Error('This action requires the Android app.'))
      return
    }
    const id = `a${Date.now()}_${++sequence}`
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('The Android app did not respond. Please retry.'))
    }, timeoutMs)
    pending.set(id, { resolve: (value) => resolve(value as T), reject, timer })
    window.AndroClaw.request(id, operation, JSON.stringify(args))
  })
}
export const MAX_TRANSFER_TEXT_CHARS = 100_000
/** Preserve text fidelity instead of relying on the native handoff's truncation cap. */
export function transferText(operation: 'copy' | 'share', text: string) {
  if (text.length > MAX_TRANSFER_TEXT_CHARS)
    return Promise.reject(
      new Error(
        'This text is too large for the Android copy/share action. Select a smaller section instead.',
      ),
    )
  return native(operation, { text })
}
export interface RuntimeState {
  state: {
    phase: string
    message: string
    restarts: number
    retryAtMs?: number
  }
  enabled: boolean
  boot: boolean
  wakeLock: boolean
  preferOfflineVoice?: boolean
}
