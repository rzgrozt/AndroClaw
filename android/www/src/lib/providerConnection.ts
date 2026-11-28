/** Provider setup uses canonical config and live inference, never a local connected flag. */
export interface SetupVerification { ok: boolean; modelRef?: string; status?: string; error?: string; latencyMs?: number }
export interface ProviderConfig {
  hash: string
  config?: { agents?: { defaults?: { model?: string | { primary?: string; fallbacks?: string[] } }; list?: Record<string, unknown>[] } }
}
export function endpointUrl(value: string): string {
  let url: URL
  try { url = new URL(value.trim()) } catch { throw new Error('Enter a full server address, including https:// or http://.') }
  const host = url.hostname.toLowerCase()
  const local = host === 'localhost' || host === '[::1]' || /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^\[f[cd]/.test(host) || host.endsWith('.local')
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('Use HTTPS for an internet server. HTTP is supported for a local network address.')
  if (url.username || url.password || url.search || url.hash) throw new Error('Use the server base address only. Enter credentials in the API key field.')
  return url.toString().replace(/\/$/, '')
}
export function modelReference(model: { provider: string; id: string }): string { return `${model.provider}/${model.id}` }
export function verificationError(status?: string): string {
  return ({ auth: 'The provider rejected this login or API key. Sign in again or replace the key.', billing: 'The provider reported a quota or billing limit. Check your provider account or choose another model.', rate_limit: 'The provider is busy or rate limiting requests. Wait a moment and test again.', timeout: 'The model did not respond in time. Check your network or try another model.', no_model: 'This model is not available to your account. Refresh the list or enter a supported model ID.', format: 'The provider rejected this model or API format. Check the model ID and server address.', unavailable: 'The local runtime is still applying settings. Reconnect, then test again.' } as Record<string, string>)[status || ''] || 'The model could not complete the test. Check the provider credentials, model ID, and network, then retry.'
}
interface Client { request<T>(method: string, params?: unknown, options?: { timeoutMs?: number | null; signal?: AbortSignal }): Promise<T>; status: string }
export async function applyAndVerifyModel(client: Client, model: string, fallback: string, progress: (message: string) => void, signal: AbortSignal, wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))): Promise<SetupVerification> {
  signal.throwIfAborted()
  const config = await client.request<ProviderConfig>('config.get')
  const selection = { primary: model, fallbacks: fallback && fallback !== model ? [fallback] : [] }
  const overrides = config.config?.agents?.list
  const hasOverride = overrides?.some(agent => agent.id === 'main' && agent.model !== undefined)
  progress('Saving your model choice…')
  let patchError: unknown
  try {
    await client.request('config.patch', { baseHash: config.hash, raw: JSON.stringify({ agents: { defaults: { model: selection }, ...(hasOverride ? { list: overrides!.map(agent => agent.id === 'main' ? { ...agent, model: selection } : agent) } : {}) } }) }, { signal })
  } catch (error) { patchError = error }

  progress('Applying settings to your local runtime…')
  for (let attempt = 0; attempt < 40; attempt++) {
    signal.throwIfAborted()
    if (client.status !== 'ready') { await wait(750); continue }
    try {
      if (patchError) {
        // A config reload can close the socket before its reply. Read back instead of
        // blindly retrying a write or claiming the choice was applied.
        const saved = await client.request<ProviderConfig>('config.get', {}, { signal })
        const current = saved.config?.agents?.defaults?.model
        if ((typeof current === 'string' ? current : current?.primary) !== model) throw patchError
        patchError = undefined
      }
      progress('Sending a small test request to your chosen model…')
      const result = await client.request<SetupVerification>('openclaw.setup.verify', { agentId: 'main' }, { timeoutMs: 90_000, signal })
      if (result.status === 'unavailable') { await wait(750); continue }
      if (!result.ok) throw new Error(verificationError(result.status))
      if (result.modelRef !== model) throw new Error('OpenClaw answered using a different model. Refresh the model list and test your choice again.')
      return result
    } catch (error) {
      signal.throwIfAborted()
      if (client.status !== 'ready') { await wait(750); continue }
      throw error
    }
  }
  throw new Error(verificationError('unavailable'))
}
