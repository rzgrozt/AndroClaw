export interface Resource<T> {
  data?: T
  error?: string
  owner?: string
  revision?: number
}
export interface ResourceView<T> {
  data?: T
  error?: string
  pending: boolean
  refreshing: boolean
  status: 'idle' | 'loading' | 'ready' | 'refreshing' | 'error' | 'offline' | 'unavailable'
}

/** Only the current resource/connection owner may expose cached data. */
export function resourceView<T>(resource: Resource<T>, owner: string, revision: number, connection: { status: string; error?: string }, enabled: boolean, supported: boolean): ResourceView<T> {
  const current = resource.owner === owner
  const data = current ? resource.data : undefined
  if (!enabled) return { data, pending: false, refreshing: false, status: 'idle' }
  if (connection.status !== 'ready') {
    return { data, pending: false, refreshing: false, status: 'offline', error: connection.error || (connection.status === 'connecting' ? 'Reconnecting to your assistant…' : 'Your assistant is offline. Reconnect to refresh this information.') }
  }
  if (!supported) return { pending: false, refreshing: false, status: 'unavailable', error: 'This capability is unavailable in the installed OpenClaw version.' }
  if (current && resource.revision === revision) {
    return { data, error: resource.error, pending: false, refreshing: false, status: resource.error ? 'error' : 'ready' }
  }
  return { data, pending: data === undefined, refreshing: data !== undefined, status: data === undefined ? 'loading' : 'refreshing' }
}
