import { motion } from 'motion/react'
import {
  ArrowRight,
  ArrowUpRight,
  Network,
  CircleDot,
  Shuffle,
  LogOut,
} from 'lucide-react'
import { modelReference } from '../lib/providerConnection'
import { ProviderSignIn } from './ProviderSignIn'
import { useProvidersController } from '../features/providers/useProvidersController'
import { brands } from '../features/providers/brands'

function ProviderMark({ id }: { id: string }) {
  const Icon =
    id === 'custom'
      ? Network
      : id === 'ollama'
        ? CircleDot
        : id === 'openrouter'
          ? Shuffle
          : null
  return (
    <span className={`provider-symbol provider-${id}`} aria-hidden="true">
      {Icon ? (
        <Icon size={19} strokeWidth={1.7} />
      ) : (
        brands[id]?.symbol || id[0]?.toUpperCase()
      )}
    </span>
  )
}
export function Providers({ onVerified }: { onVerified?: () => void }) {
  const {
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
    canDisconnect,
  } = useProvidersController()
  return (
    <motion.div
      key={stage}
      className="provider-setup"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      {connection.status !== 'ready' && (
        <div className="connection-banner" role="status">
          <span className="spinner" />
          <span>
            Reconnecting to your local assistant. Your place is saved.
          </span>
        </div>
      )}
      {stage === 'choose' ? (
        <>
          <div className="provider-grid">
            {known
              .filter((id) => options.some((item) => item.provider === id))
              .map((id) => (
                <button
                  className="provider-card"
                  key={id}
                  disabled={disabled}
                  onClick={() => choose(id)}
                >
                  <ProviderMark id={id} />
                  <strong>{brands[id].name}</strong>
                  <span>{brands[id].description}</span>
                  <ArrowUpRight
                    className="provider-arrow"
                    size={15}
                    aria-hidden="true"
                  />
                </button>
              ))}
            <button
              className="provider-card"
              disabled={disabled}
              onClick={() => choose('custom')}
            >
              <ProviderMark id="custom" />
              <strong>Custom server</strong>
              <span>Ollama, Groq, or another compatible API</span>
              <ArrowUpRight
                className="provider-arrow"
                size={15}
                aria-hidden="true"
              />
            </button>
          </div>
          {auth.pending && (
            <div className="inline-status" role="status">
              <span className="spinner" />
              Loading supported providers…
            </div>
          )}
          {auth.error && (
            <div className="error" role="alert">
              <p>
                Couldn’t load providers. Check the local connection and try
                again.
              </p>
              <button
                className="text-button"
                onClick={() => setRevision((value) => value + 1)}
              >
                Reload providers
              </button>
            </div>
          )}
          {options.some((item) => !known.includes(item.provider)) && (
            <details className="other-providers">
              <summary>More providers</summary>
              <div className="provider-list">
                {options
                  .filter((item) => !known.includes(item.provider))
                  .map((item) => (
                    <button
                      className="provider-list-row"
                      key={item.provider}
                      disabled={disabled}
                      onClick={() => choose(item.provider)}
                    >
                      <span>{item.provider}</span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ))}
              </div>
            </details>
          )}
          {!onVerified && savedConnections.length > 0 && (
            <details className="other-providers">
              <summary>Manage saved connections</summary>
              {canDisconnect ? (
                <div className="provider-list">
                  {savedConnections.map((item) => (
                    <button
                      className="provider-list-row"
                      key={item.provider}
                      disabled={disabled}
                      onClick={() => void disconnect(item.provider)}
                    >
                      <span>
                        Remove{' '}
                        {brands[item.provider]?.name ||
                          (item.provider === 'openai-codex'
                            ? 'ChatGPT / Codex'
                            : item.provider === 'androclaw-custom'
                              ? 'Custom server'
                              : item.provider)}{' '}
                        credentials
                      </span>
                      <LogOut size={16} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="fine-print">
                  This engine cannot remove saved accounts from this screen.
                </p>
              )}
            </details>
          )}
          <p className="fine-print provider-privacy">
            Your credentials stay with OpenClaw on this phone. Cloud providers
            receive the prompts and context you send.
          </p>
        </>
      ) : (
        <>
          <div className="chosen-provider">
            <ProviderMark id={provider} />
            <div>
              <strong>{brand.name}</strong>
              <span>
                {stage === 'credentials'
                  ? 'Connect your account'
                  : 'Choose and verify a model'}
              </span>
            </div>
            <button
              className="text-button"
              disabled={disabled}
              onClick={() => {
                setStage('choose')
                setKey('')
                setError('')
                setNotice('')
              }}
            >
              Change
            </button>
          </div>
          {stage === 'credentials' ? (
            <>
              {methods.length > 0 && (
                <div
                  className="connection-methods"
                  role="group"
                  aria-label="Connection method"
                >
                  <button
                    className={method !== 'api-key' ? 'selected' : ''}
                    disabled={disabled}
                    onClick={() => setMethod(activeMethod?.id || '')}
                  >
                    {provider === 'openai' ? 'ChatGPT account' : 'Sign in'}
                  </button>
                  {capability?.apiKeySupported && (
                    <button
                      className={method === 'api-key' ? 'selected' : ''}
                      disabled={disabled}
                      onClick={() => setMethod('api-key')}
                    >
                      API key
                    </button>
                  )}
                </div>
              )}
              {(methods.length > 0 || login.owner) &&
              method !== 'api-key' &&
              activeMethod ? (
                <>
                  <h3>
                    {provider === 'openai'
                      ? 'Use your ChatGPT account'
                      : 'Sign in securely'}
                  </h3>
                  <p className="form-description">
                    {activeMethod.kind === 'device-code'
                      ? 'Get a one-time code, then finish signing in with your browser.'
                      : activeMethod.hint ||
                        'Finish the provider’s sign-in in your browser and return here.'}
                  </p>
                  {methods.length > 1 && !login.owner && (
                    <details className="other-methods">
                      <summary>
                        Sign-in method:{' '}
                        {activeMethod.kind === 'device-code'
                          ? 'One-time code'
                          : activeMethod.label}
                      </summary>
                      {methods.map((item) => (
                        <label className="method-option" key={item.id}>
                          <input
                            type="radio"
                            name="provider-method"
                            checked={activeMethod.id === item.id}
                            onChange={() => setMethod(item.id)}
                            disabled={disabled}
                          />
                          <span>
                            <strong>{item.label}</strong>
                            <small>{item.hint}</small>
                          </span>
                        </label>
                      ))}
                    </details>
                  )}
                  <ProviderSignIn
                    provider={provider}
                    option={activeMethod}
                    onComplete={loginComplete}
                  />
                </>
              ) : capability?.apiKeySupported === false && !localServer ? (
                <p className="form-description">
                  This provider requires an advanced connection that this app
                  does not support yet. Choose another provider or a compatible
                  custom server.
                </p>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveKey()
                  }}
                >
                  {localServer && (
                    <>
                      <label>
                        Server address
                        <input
                          required
                          disabled={busy}
                          type="url"
                          inputMode="url"
                          autoCapitalize="none"
                          autoCorrect="off"
                          placeholder="http://192.168.1.20:11434/v1"
                          value={endpoint}
                          onChange={(e) => setEndpoint(e.target.value)}
                        />
                      </label>
                      <p className="fine-print">
                        Use your server’s network address. “localhost” means
                        this phone. For Ollama, include /v1.
                      </p>
                      <label>
                        Model ID
                        <input
                          required
                          disabled={busy}
                          placeholder="For example, llama3.2"
                          autoCapitalize="none"
                          spellCheck={false}
                          value={modelId}
                          onChange={(e) => setModelId(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                  {(!localServer || provider === 'custom') && (
                    <label>
                      API key{localServer ? ' (optional)' : ''}
                      <input
                        required={!localServer}
                        disabled={busy}
                        type="password"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={key}
                        onChange={(e) => setKey(e.target.value)}
                        placeholder={
                          localServer
                            ? 'If your server requires one'
                            : 'Paste your provider API key'
                        }
                      />
                    </label>
                  )}
                  {!localServer && (
                    <p className="fine-print">
                      API access is separate from a chat subscription. Your
                      provider controls pricing, free tiers, and quotas.
                    </p>
                  )}
                  <button
                    className="primary wide"
                    disabled={disabled || (!localServer && !key.trim())}
                  >
                    {busy ? 'Saving connection…' : 'Save and choose a model'}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </form>
              )}
              {credentialSaved && !login.owner && (
                <button
                  className="text-button"
                  disabled={disabled}
                  onClick={() => {
                    setStage('model')
                    setNotice(
                      'Using the credentials already saved in OpenClaw. Test a model to confirm access.',
                    )
                  }}
                >
                  Use saved connection →
                </button>
              )}
            </>
          ) : (
            <>
              {catalog.data?.providerOutcomes?.some(
                (item) =>
                  item.provider === actualProvider &&
                  item.status === 'auth-rejected',
              ) && (
                <div className="notice credential-warning" role="alert">
                  The provider rejected the saved credentials. Change your
                  sign-in or API key below, then refresh and test again.
                </div>
              )}
              <div className="section-heading">
                <h3>Which model would you like?</h3>
                <button
                  className="text-button"
                  disabled={disabled || catalog.pending}
                  onClick={() => {
                    setRevision((value) => value + 1)
                    setVerifiedModel('')
                  }}
                >
                  Refresh
                </button>
              </div>
              <label className="model-search">
                <span className="sr-only">Search models</span>
                <input
                  type="search"
                  placeholder="Find a model…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  disabled={busy}
                />
              </label>
              {catalog.pending && (
                <div className="inline-status" role="status">
                  <span className="spinner" />
                  Discovering models…
                </div>
              )}
              <div
                className="model-options"
                role="group"
                aria-label="Provider model catalog"
              >
                {visibleModels.map((item) => {
                  const ref = modelReference(item)
                  return (
                    <button
                      className={`model-option ${model === ref && !manualModel ? 'selected' : ''}`}
                      aria-pressed={model === ref && !manualModel}
                      key={ref}
                      disabled={busy}
                      onClick={() => invalidateModel(ref)}
                    >
                      <span>
                        <strong>{item.name || item.id}</strong>
                        <small>
                          {item.id}
                          {item.unavailableReason === 'auth-failed'
                            ? ' · Needs valid sign-in'
                            : ''}
                        </small>
                      </span>
                      <span className="selection-dot" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
              {!catalog.pending && !visibleModels.length && (
                <p className="form-description">
                  {catalog.error
                    ? 'Model discovery is unavailable. Retry, or enter the model ID from your provider.'
                    : search
                      ? 'No matching models. Try another name or enter an ID below.'
                      : 'No models were discovered. Refresh or enter a model ID below.'}
                </p>
              )}
              <details
                className="manual-model"
                open={showMore}
                onToggle={(event) => setShowMore(event.currentTarget.open)}
              >
                <summary>Enter a model ID or add a fallback</summary>
                <label>
                  Model ID
                  <input
                    disabled={busy}
                    value={manualModel}
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Exact model ID from your provider"
                    onChange={(event) => {
                      setManualModel(event.target.value)
                      setVerifiedModel('')
                      setNotice('')
                      setError('')
                    }}
                  />
                </label>
                <label>
                  Fallback model (optional)
                  <select
                    value={fallback}
                    disabled={busy}
                    onChange={(event) => {
                      setFallback(event.target.value)
                      setVerifiedModel('')
                      setNotice('')
                    }}
                  >
                    <option value="">No fallback</option>
                    {models
                      .filter((item) => modelReference(item) !== targetModel)
                      .map((item) => (
                        <option key={item.id} value={modelReference(item)}>
                          {item.name || item.id}
                        </option>
                      ))}
                  </select>
                </label>
                <p className="fine-print">
                  Fallback access is not tested here. Choose one only if your
                  account can use it.
                </p>
              </details>
              <p className="fine-print">
                Testing makes this your default model and sends a small request
                to it. Provider usage limits and charges may apply.
              </p>
              {verifiedModel !== targetModel || !verifiedModel ? (
                <button
                  className="primary wide"
                  disabled={disabled || !targetModel}
                  onClick={() => void verify()}
                >
                  {busy ? 'Testing connection…' : 'Use model and test'}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : onVerified ? (
                <button className="primary wide" onClick={onVerified}>
                  Continue with this model{' '}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <p className="verified-connection" role="status">
                  <span>✓</span>Default model verified and saved
                </p>
              )}
              <button
                className="text-button"
                disabled={disabled}
                onClick={() => {
                  setStage('credentials')
                  setError('')
                  setNotice('')
                }}
              >
                Change sign-in or API key
              </button>
            </>
          )}
        </>
      )}
      {notice && (
        <p
          className={
            verifiedModel === targetModel && verifiedModel
              ? 'notice'
              : 'inline-status'
          }
          role="status"
        >
          {busy && <span className="spinner" />}
          {notice}
        </p>
      )}
      {error && (
        <div className="error" role="alert">
          <strong>Let’s try that again</strong>
          <p>{error}</p>
          {stage === 'model' && (
            <p className="fine-print">
              Your model choice is saved, but access has not been verified.
              Change the model or credentials and test again.
            </p>
          )}
        </div>
      )}
    </motion.div>
  )
}
