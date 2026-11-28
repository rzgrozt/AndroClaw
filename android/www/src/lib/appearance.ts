import { useSyncExternalStore } from 'react'
const EVENT = 'androclaw:appearance'
const keys = { theme: 'androclaw.theme', transparency: 'androclaw.reduceTransparency', motion: 'androclaw.reduceMotion' }
const snapshot = () => `${localStorage.getItem(keys.theme) || 'system'}|${localStorage.getItem(keys.transparency) || '0'}|${localStorage.getItem(keys.motion) || '0'}`
const subscribe = (listener: () => void) => { window.addEventListener(EVENT, listener); return () => window.removeEventListener(EVENT, listener) }
export function applyAppearance() {
  document.documentElement.dataset.theme = localStorage.getItem(keys.theme) || 'system'
  document.documentElement.dataset.glass = localStorage.getItem(keys.transparency) === '1' ? 'reduced' : 'full'
  document.documentElement.dataset.motion = localStorage.getItem(keys.motion) === '1' ? 'reduced' : 'system'
}
export function setAppearance(key: keyof typeof keys, value: string) {
  localStorage.setItem(keys[key], value); applyAppearance(); window.dispatchEvent(new Event(EVENT))
}
export function useAppearance() {
  const [theme, transparency, motion] = useSyncExternalStore(subscribe, snapshot).split('|')
  return { theme, reduceTransparency: transparency === '1', reduceMotion: motion === '1' }
}
