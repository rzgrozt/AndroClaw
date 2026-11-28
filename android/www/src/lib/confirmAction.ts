export interface Confirmation { title: string; description: string; confirmLabel?: string; destructive?: boolean }
interface PendingConfirmation extends Confirmation { id: number }
let active: PendingConfirmation | null = null
let finish: ((value: boolean) => void) | null = null
let sequence = 0
const listeners = new Set<() => void>()
export const confirmation = {
  snapshot: () => active,
  subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
  resolve(value: boolean) { const resolve = finish; active = null; finish = null; listeners.forEach(listener => listener()); resolve?.(value) },
}
export function confirmAction(options: Confirmation): Promise<boolean> {
  if (active) return Promise.resolve(false)
  return new Promise(resolve => { active = { ...options, id: ++sequence }; finish = resolve; listeners.forEach(listener => listener()) })
}
