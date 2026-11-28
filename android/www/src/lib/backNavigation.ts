import { useEffect, useLayoutEffect, useRef } from 'react'
const handlers: { id: symbol; close(): void }[] = []
export function consumeBack(): boolean {
  const last = handlers.at(-1)
  if (!last) return false
  last.close(); return true
}
export function useBackHandler(enabled: boolean, close: () => void) {
  const current = useRef(close)
  useLayoutEffect(() => { current.current = close }, [close])
  useEffect(() => {
    if (!enabled) return
    const entry = { id: Symbol('back-layer'), close: () => current.current() }
    handlers.push(entry)
    return () => { const index = handlers.findIndex(item => item.id === entry.id); if (index >= 0) handlers.splice(index, 1) }
  }, [enabled])
}
