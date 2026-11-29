import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { gateway } from '../../lib/gateway'
import { confirmAction } from '../../lib/confirmAction'
import { providerLogin } from '../../lib/providerAuth'
import {
  endpointUrl,
  modelReference,
  applyAndVerifyModel,
  type ProviderConfig,
} from '../../lib/providerConnection'
import type { AuthOption } from '../../lib/providerLogin'
import {
  useGateway,
  useResource,
  errorText,
  type Model,
} from '../../product/hooks'
import { brands } from './brands'

interface Capability {
  provider: string
  apiKeySupported: boolean
  loginOptions?: AuthOption[]
}
interface AuthStatus {
  providers: {
    provider: string
    status?: string
    profiles?: { profileId: string; status?: string }[]
  }[]
  providerCapabilities: Capability[]
}
type Stage = 'choose' | 'credentials' | 'model'
export function useProvidersController() {
  const connection = useGateway()
  const [revision, setRevision] = useState(0)
  const auth = useResource<AuthStatus>(
    'models.authStatus',
    { agentId: 'main' },
    revision,
  )
  const login = useSyncExternalStore(
    providerLogin.subscribe,
    providerLogin.snapshot,
  )
  const [provider, setProvider] = useState(login.owner?.provider || '')
  const [stage, setStage] = useState<Stage>(
    login.owner ? 'credentials' : 'choose',
  )
  const [method, setMethod] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [verifiedModel, setVerifiedModel] = useState('')
  const [model, setModel] = useState('')
  const [manualModel, setManualModel] = useState('')
  const [fallback, setFallback] = useState('')
  const [endpoint, setEndpoint] = useState('')
  const [modelId, setModelId] = useState('')
  const [search, setSearch] = useState('')
  const [showMore, setShowMore] = useState(false)
  const operation = useRef<AbortController | null>(null)
  const actualProvider = provider === 'custom' ? 'androclaw-custom' : provider
  const capability = auth.data?.providerCapabilities.find(
    (item) => item.provider === provider,
  )
  const catalog = useResource<{
    models: Model[]
    providerOutcomes?: { provider: string; status: string }[]
  }>(
    'models.list',
    {
      view: 'all',
      provider: actualProvider || 'openai',
      agentId: 'main',
      refresh: stage === 'model',
    },
    revision,
    { timeoutMs: 60_000, resetOnRefresh: true },
  )
  const models = (catalog.data?.models || []).filter(
    (item) => item.provider === actualProvider,
  )
  const visibleModels = models
    .filter((item) =>
      `${item.name} ${item.id}`.toLowerCase().includes(search.toLowerCase()),
    )
    .slice(0, 30)
  const options = auth.data?.providerCapabilities || []
  const known = ['openai', 'anthropic', 'google', 'openrouter', 'ollama']
  const brand = brands[provider] || {
    name: provider,
    symbol: provider[0]?.toUpperCase(),
    description: 'Connect through OpenClaw',
  }
  const methods = capability?.loginOptions || []
  const activeMethod =
    login.owner?.choice ||
    methods.find((item) => item.id === method) ||
    methods.find((item) => item.kind === 'device-code') ||
    methods[0]
  const localServer = provider === 'custom' || provider === 'ollama'
  const targetModel = manualModel.trim()
    ? `${actualProvider}/${manualModel.trim().replace(new RegExp(`^${actualProvider}/`), '')}`
    : model
  const disabled = busy || !!login.owner || connection.status !== 'ready'
  useEffect(() => () => operation.current?.abort(), [])
  const loginComplete = useCallback(() => {
    providerLogin.connectionReset()
    setKey('')
    setVerifiedModel('')
    setNotice('Sign-in saved. Now choose a model to verify access.')
    setRevision((value) => value + 1)
    setStage('model')
  }, [])

  function choose(id: string) {
    if (disabled) return
    providerLogin.connectionReset()
    setProvider(id)
    setStage('credentials')
    setMethod('')
    setKey('')
    setError('')
    setNotice('')
    setModel('')
    setManualModel('')
    setFallback('')
    setEndpoint('')
    setModelId('')
    setVerifiedModel('')
    setSearch('')
  }
  async function perform(task: (signal: AbortSignal) => Promise<void>) {
    if (operation.current || login.owner || connection.status !== 'ready')
      return
    const controller = new AbortController()
    operation.current = controller
    setBusy(true)
    setError('')
    setNotice('')
    setVerifiedModel('')
    try {
      await task(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted) {
        setNotice('')
        setError(errorText(e))
      }
    } finally {
      if (operation.current === controller) {
        operation.current = null
        setBusy(false)
      }
    }
  }
  async function saveKey() {
    await perform(async (signal) => {
      if (localServer) {
        const baseUrl = endpointUrl(endpoint)
        if (!modelId.trim())
          throw new Error(
            'Enter the model ID from your server, for example the name shown by Ollama.',
          )
        setNotice('Saving your server connection…')
        const config = await gateway.request<ProviderConfig>(
          'config.get',
          {},
          { signal },
        )
        await gateway.request(
          'config.patch',
          {
            baseHash: config.hash,
            raw: JSON.stringify({
              models: {
                providers: {
                  [actualProvider]: {
                    baseUrl,
                    api: 'openai-completions',
                    ...(key.trim() ? { apiKey: key.trim() } : {}),
                    models: [{ id: modelId.trim(), name: modelId.trim() }],
                  },
                },
              },
            }),
          },
          { signal },
        )
        setModel(`${actualProvider}/${modelId.trim()}`)
      } else {
        if (!key.trim())
          throw new Error('Paste your provider API key before continuing.')
        setNotice('Saving the key in your local OpenClaw…')
        const result = await gateway.request<{ warning?: string }>(
          'models.authSetApiKey',
          { provider, agentId: 'main', apiKey: key.trim() },
          { signal },
        )
        if (result.warning)
          setNotice('Key saved. Model access still needs a test.')
      }
      setKey('')
      setRevision((value) => value + 1)
      setStage('model')
      setNotice('Connection saved. Choose a model, then test access.')
    })
  }
  async function verify() {
    if (!targetModel) return
    await perform(async (signal) => {
      const result = await applyAndVerifyModel(
        gateway,
        targetModel,
        fallback,
        setNotice,
        signal,
      )
      setVerifiedModel(targetModel)
      setNotice(
        `Connected to ${result.modelRef}.${result.latencyMs ? ` Test took ${(result.latencyMs / 1000).toFixed(1)}s.` : ''}`,
      )
      setRevision((value) => value + 1)
    })
  }
  async function disconnect(providerId: string) {
    const name =
      brands[providerId]?.name ||
      (providerId === 'openai-codex'
        ? 'ChatGPT / Codex'
        : providerId === 'androclaw-custom'
          ? 'Custom server'
          : providerId)
    if (
      disabled ||
      !(await confirmAction({
        title: `Remove ${name} credentials?`,
        description:
          'Remove this provider’s saved sign-in and API keys for your main assistant. Models using those credentials may stop working until you connect again. Provider-side accounts and environment-supplied credentials require management at their source.',
        confirmLabel: 'Remove credentials',
        destructive: true,
      }))
    )
      return
    await perform(async (signal) => {
      const profiles =
        auth.data?.providers
          .find((item) => item.provider === providerId)
          ?.profiles?.map((item) => item.profileId)
          .filter(Boolean) || []
      await gateway.request(
        'models.authLogout',
        {
          provider: providerId,
          agentId: 'main',
          ...(profiles.length
            ? { profileIds: profiles }
            : { credentialType: 'api_key' }),
        },
        { signal },
      )
      const latest = await gateway.request<AuthStatus>(
        'models.authStatus',
        { agentId: 'main' },
        { signal },
      )
      const remaining = latest.providers.find(
        (item) => item.provider === providerId,
      )
      const available =
        !!remaining &&
        ((remaining.profiles?.length || 0) > 0 ||
          ['ok', 'static', 'expiring'].includes(remaining.status || ''))
      setKey('')
      setStage('choose')
      setRevision((value) => value + 1)
      setNotice(
        available
          ? 'OpenClaw still reports credentials for this provider. Review its authentication source before considering it disconnected.'
          : 'Saved credentials removed. Connect another provider or sign in again to use its models.',
      )
    })
  }
  function invalidateModel(value: string) {
    setModel(value)
    setManualModel('')
    setVerifiedModel('')
    setNotice('')
    setError('')
  }
  const savedConnections =
    auth.data?.providers.filter(
      (item) =>
        (item.profiles?.length || 0) > 0 ||
        ['ok', 'static', 'expiring'].includes(item.status || ''),
    ) || []
  const credentialSaved = auth.data?.providers.some(
    (item) =>
      item.provider === actualProvider &&
      ['ok', 'static', 'expiring'].includes(item.status || ''),
  )
  return {
    connection,
    setRevision,
    auth,
    login,
    provider,
    stage,
    setStage,
    method,
    setMethod,
    key,
    setKey,
    busy,
    notice,
    setNotice,
    error,
    setError,
    verifiedModel,
    setVerifiedModel,
    model,
    manualModel,
    setManualModel,
    fallback,
    setFallback,
    endpoint,
    setEndpoint,
    modelId,
    setModelId,
    search,
    setSearch,
    showMore,
    setShowMore,
    actualProvider,
    capability,
    catalog,
    models,
    visibleModels,
    options,
    known,
    brand,
    methods,
    activeMethod,
    localServer,
    targetModel,
    disabled,
    loginComplete,
    choose,
    saveKey,
    verify,
    disconnect,
    invalidateModel,
    savedConnections,
    credentialSaved,
    canDisconnect: gateway.supported('models.authLogout'),
  }
}
