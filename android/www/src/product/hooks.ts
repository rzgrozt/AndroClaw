import { useEffect, useState, useSyncExternalStore } from 'react'
import { gateway } from '../lib/gateway'
import { usePageActive } from '../app/lifecycle/PageActivity'

export function useGateway() {
  useSyncExternalStore(listener => { window.addEventListener('androclaw:gateway', listener); return () => window.removeEventListener('androclaw:gateway', listener) }, () => `${gateway.status}|${gateway.error}|${gateway.epoch}`)
  return gateway
}
export function useResource<T>(method: string, params: Record<string, unknown> = {}, revision = 0, options: { timeoutMs?: number; resetOnRefresh?: boolean; enabled?: boolean } = {}) {
  const connection = useGateway()
  const enabled = usePageActive() && options.enabled !== false
  const key = JSON.stringify(params)
  const timeoutMs = options.timeoutMs || 30_000
  const owner = `${connection.epoch}:${method}:${key}:${options.resetOnRefresh ? revision : 0}`
  const [resource, setResource] = useState<{ data?: T; error?: string; pending: boolean; owner?: string }>({ pending: true })
  useEffect(() => {
    let current = true
    if (connection.status !== 'ready' || !enabled) return
    connection.request<T>(method, JSON.parse(key), { timeoutMs }).then(data => {
      if (current) setResource({ data, pending: false, owner })
    }).catch(error => {
      if (current) setResource({ error: error instanceof Error ? error.message : 'Could not load this information.', pending: false, owner })
    })
    return () => { current = false }
  }, [method, key, revision, connection, connection.status, owner, timeoutMs, enabled])
  return resource.owner === owner ? resource : { pending: true }
}
export function errorText(error: unknown) { return error instanceof Error ? error.message : 'This action could not finish. Please retry.' }
export interface Model { id: string; provider: string; name: string; available?: boolean; unavailableReason?: string }
