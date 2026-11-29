import { useCallback, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query)
      if (media.addEventListener) {
        media.addEventListener('change', listener)
        return () => media.removeEventListener('change', listener)
      }
      media.addListener(listener)
      return () => media.removeListener(listener)
    },
    [query],
  )
  const snapshot = useCallback(() => window.matchMedia(query).matches, [query])
  return useSyncExternalStore(subscribe, snapshot, () => false)
}
