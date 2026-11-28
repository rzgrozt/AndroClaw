import { useCallback, useState, useSyncExternalStore } from 'react'
import { gateway } from '../lib/gateway'
import { ProviderSignIn } from './ProviderSignIn'
import { providerLogin } from '../lib/providerAuth'
import type { AuthOption } from '../lib/providerLogin'
import { useResource, errorText, type Model } from './hooks'

interface AuthStatus { providers: { provider: string; status?: string; profiles?: { id: string; status?: string }[] }[]; providerCapabilities: { provider: string; apiKeySupported: boolean; loginOptions?: AuthOption[] }[] }
const providerNames: Record<string, string> = { openai: 'OpenAI · ChatGPT & API', google: 'Google Gemini', groq: 'Groq', openrouter: 'OpenRouter', anthropic: 'Anthropic', ollama: 'Ollama', custom: 'Custom endpoint' }
export function Providers({ onVerified }: { onVerified?: () => void }) {
  const [revision, setRevision] = useState(0)
  const auth = useResource<AuthStatus>('models.authStatus', {}, revision)
  const catalog = useResource<{ models: Model[] }>('models.list', {}, revision)
  const [provider, setProvider] = useState('openai')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [verified, setVerified] = useState(false)
  const [model, setModel] = useState('')
  const [fallback, setFallback] = useState('')
  const [endpoint, setEndpoint] = useState('')
  const [modelId, setModelId] = useState('')
  const login = useSyncExternalStore(providerLogin.subscribe, providerLogin.snapshot)
  const [loginChoice, setLoginChoice] = useState<AuthOption | null>(null)
  const loginComplete = useCallback(() => { setVerified(false); setRevision(value => value + 1) }, [])
  const actualProvider = provider === 'custom' ? 'androclaw-custom' : provider
  const capability = auth.data?.providerCapabilities.find(item => item.provider === provider)
  const models = catalog.data?.models.filter(item => item.provider === actualProvider) ?? []
  const options = [...new Set([...Object.keys(providerNames), ...(auth.data?.providerCapabilities.map(item => item.provider) ?? [])])]

  async function probe() {
    setBusy(true); setError(''); setNotice('Testing a real model request…'); setVerified(false)
    try {
      const result = await gateway.request<{ status: string; error?: string }>('models.probe', { provider: actualProvider, timeoutMs: 20_000 })
      if (result.status !== 'ok') {
        const labels: Record<string, string> = { auth: 'Authentication was rejected or expired.', rate_limit: 'The provider is rate limiting requests. Try again later.', billing: 'The provider reported a billing or quota problem.', timeout: 'The provider did not respond in time.', no_model: 'No model is configured for this provider.' }
        throw new Error(labels[result.status] || result.error || 'The provider could not be verified.')
      }
      setVerified(true); setNotice('Connection verified with a real model request.'); setRevision(value => value + 1)
    } catch (e) { setNotice(''); setError(errorText(e)) } finally { setBusy(false) }
  }
  async function saveKey() {
    setBusy(true); setError(''); setNotice('Saving securely in OpenClaw…'); setVerified(false)
    try {
      if (provider === 'custom' || provider === 'ollama') {
        const url = new URL(endpoint)
        if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '10.0.2.2'].includes(url.hostname))) throw new Error('Use HTTPS, or a local HTTP model server.')
        if (!modelId.trim()) throw new Error('Enter the model ID advertised by your server.')
        const config = await gateway.request<{ hash: string }>('config.get')
        const id = provider === 'custom' ? 'androclaw-custom' : 'ollama'
        await gateway.request('config.patch', { baseHash: config.hash, raw: JSON.stringify({ models: { providers: { [id]: { baseUrl: endpoint.trim(), api: 'openai-completions', ...(key.trim() ? { apiKey: key.trim() } : {}), models: [{ id: modelId.trim(), name: modelId.trim() }] } } } }) })
        setModel(`${id}/${modelId.trim()}`)
        setNotice('Endpoint saved. Reconnect if the Gateway restarts, then test the connection.')
      } else {
        if (!key.trim()) throw new Error('Enter an API key first.')
        await gateway.request('models.authSetApiKey', { provider, apiKey: key.trim() })
        setNotice('Key saved. Test the connection to verify authentication.')
      }
      setKey(''); setRevision(value => value + 1)
    } catch (e) { setNotice(''); setError(errorText(e)) } finally { setBusy(false) }
  }
  async function selectDefault() {
    if (!verified || !model) return
    setBusy(true); setError('')
    try {
      const config = await gateway.request<{ hash: string }>('config.get')
      await gateway.request('config.patch', { baseHash: config.hash, raw: JSON.stringify({ agents: { defaults: { model: { primary: model, fallbacks: fallback ? [fallback] : [] } } } }) })
      setNotice('Default model saved.'); onVerified?.()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <div className="provider-form">
    <label>Provider<select disabled={busy || !!login.owner} value={provider} onChange={e => { setProvider(e.target.value); setVerified(false); setError(''); setNotice(''); setModel(''); setKey('') }}>{options.map(id => <option key={id} value={id}>{providerNames[id] || id}</option>)}</select></label>
    {capability?.loginOptions?.map(option => <button className="secondary wide" key={option.id} disabled={busy || !!login.owner} onClick={() => { setLoginChoice(option); void providerLogin.start(provider, option) }}>{option.label}<span>↗</span></button>)}
    {(loginChoice || login.owner) && <ProviderSignIn provider={provider} option={loginChoice || login.owner!.choice} onComplete={loginComplete} />}
    {(provider === 'custom' || provider === 'ollama') && <><label>Server URL<input disabled={busy} type="url" placeholder="http://127.0.0.1:11434/v1" value={endpoint} onChange={e => setEndpoint(e.target.value)} /></label><label>Model ID<input disabled={busy} placeholder="Model advertised by your server" value={modelId} onChange={e => setModelId(e.target.value)} /></label></>}
    {(capability?.apiKeySupported !== false || provider === 'custom') && <label>API key{provider === 'custom' ? ' (optional)' : ''}<input disabled={busy} type="password" autoComplete="off" spellCheck={false} value={key} onChange={e => setKey(e.target.value)} placeholder="Stored only by your local OpenClaw" /></label>}
    <div className="button-row"><button className="secondary" disabled={busy} onClick={() => void saveKey()}>Save {provider === 'custom' || provider === 'ollama' ? 'endpoint' : 'key'}</button><button className="secondary" disabled={busy} onClick={() => void probe()}>Test connection</button></div>
    <p className="fine-print">OpenRouter free models and eligible provider free tiers can work without paid API credits. Provider limits apply. Testing sends a small request to the selected provider.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {auth.error && <p className="error" role="alert">{auth.error}</p>}
    <label>Default model<select value={model} onChange={e => setModel(e.target.value)}><option value="">Choose a discovered model</option>{models.map(item => <option key={`${item.provider}/${item.id}`} value={`${item.provider}/${item.id}`}>{item.name || item.id}</option>)}</select></label>
    <label>Fallback model<select value={fallback} onChange={e => setFallback(e.target.value)}><option value="">None</option>{catalog.data?.models.map(item => <option key={`${item.provider}/${item.id}`} value={`${item.provider}/${item.id}`}>{item.name || item.id}</option>)}</select></label>
    <button className="primary wide" disabled={busy || !verified || !model} onClick={() => void selectDefault()}>{onVerified ? 'Use this intelligence' : 'Save model preferences'}</button>
  </div>
}
