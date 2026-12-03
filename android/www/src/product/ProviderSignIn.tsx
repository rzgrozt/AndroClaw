import { useEffect, useState, useSyncExternalStore } from 'react'
import type { AuthOption, ProviderLogin } from '../lib/providerLogin'
import { providerLogin as modelLogin } from '../lib/providerAuth'
import { gateway } from '../lib/gateway'
import { bridge } from '../lib/bridge'
import { native } from '../lib/native'
import { useGateway } from './hooks'

export function ProviderSignIn({ provider, option, onComplete, controller = modelLogin, connector = false }: { provider: string; option: AuthOption; onComplete?(): void; controller?: ProviderLogin; connector?: boolean }) {
  const providerLogin = controller
  const state = useSyncExternalStore(providerLogin.subscribe, providerLogin.snapshot)
  const connection = useGateway()
  const [draft, setDraft] = useState({ id: '', value: '' })
  const [selection, setSelection] = useState<{ id: string; values: number[] }>({ id: '', values: [] })
  const answer = draft.id === state.step?.id ? draft.value : typeof state.step?.initialValue === 'string' ? state.step.initialValue : ''
  const selected = selection.id === state.step?.id ? selection.values : []
  useEffect(() => { if (state.phase === 'success') onComplete?.() }, [state.phase, onComplete])
  useEffect(() => { if (connection.status === 'ready' && state.phase === 'paused') void providerLogin.resume() }, [connection.epoch]) // eslint-disable-line react-hooks/exhaustive-deps
  const active = !!state.owner
  const step = state.step
  const input = state.phase === 'input'
  async function reset() {
    gateway.disconnect()
    providerLogin.connectionReset()
    await gateway.connect()
  }
  return <section className="sign-in-flow" aria-label={connector ? 'Connector sign-in' : 'Provider sign-in'}>
    {!active && state.phase !== 'success' && <button className="primary wide" disabled={connection.status !== 'ready'} onClick={() => void providerLogin.start(provider, option)}>Continue with {connector ? provider : provider === 'openai' ? 'ChatGPT' : 'provider'} <span aria-hidden="true">↗</span></button>}
    {active && <div className="auth-progress" aria-live="polite">
      <div className="auth-status"><span className={input ? 'status-dot good' : 'spinner'} /><b>{state.phase === 'cancelling' ? 'Closing sign-in…' : input ? step?.title || 'Finish signing in' : 'Waiting for sign-in'}</b></div>
      {state.message && <p className="selectable auth-message">{state.message}</p>}
      {state.code && <div className="auth-code"><span>Your one-time code</span><strong className="selectable">{state.code.code}</strong><button className="text-button" onClick={() => void native('copy', { text: state.code!.code })}>Copy code</button></div>}
      {state.link && <button className="secondary wide" onClick={() => bridge.call('openUrl', state.link!)}>Open sign-in page <span aria-hidden="true">↗</span></button>}
      {state.link && <p className="fine-print">Complete sign-in in your browser, then return here. Keep this attempt open.</p>}
      {input && step?.type === 'text' && <form onSubmit={event => { event.preventDefault(); void providerLogin.answer(answer.trim()) }}>
        <label>{step.sensitive ? 'Secure response' : step.title || 'Response'}<input type={step.sensitive ? 'password' : 'text'} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={step.placeholder || (step.externalUrl ? 'Paste the complete redirect URL or code' : 'Enter the requested response')} value={answer} onChange={event => setDraft({ id: step.id, value: event.target.value })} /></label>
        {step.externalUrl && <p className="fine-print">If the browser shows a localhost page that cannot open, copy its full address and paste it above.</p>}
        <button className="primary wide" disabled={!answer.trim()}>Continue</button>
      </form>}
      {input && step?.type === 'select' && <div className="auth-options">{step.options?.map((item, index) => <button className="secondary wide" key={index} onClick={() => void providerLogin.answer(item.value)}>{item.label}</button>)}</div>}
      {input && step?.type === 'multiselect' && <><div className="auth-options">{step.options?.map((item, index) => <label key={index} className="check-row"><input type="checkbox" checked={selected.includes(index)} onChange={event => setSelection({ id: step.id, values: event.target.checked ? [...selected, index] : selected.filter(value => value !== index) })} />{item.label}</label>)}</div><button className="primary wide" onClick={() => void providerLogin.answer(selected.map(index => step.options![index].value))}>Continue</button></>}
      {input && step?.type === 'confirm' && <div className="button-row"><button className="primary" onClick={() => void providerLogin.answer(true)}>Continue</button><button className="secondary" onClick={() => void providerLogin.answer(false)}>No thanks</button></div>}
      {input && !['text', 'select', 'multiselect', 'confirm'].includes(step?.type || '') && <button className="primary wide" onClick={() => void providerLogin.answer()}>Continue</button>}
      {state.phase === 'paused' && <button className="secondary wide" onClick={() => void providerLogin.resume()}>Resume sign-in</button>}
      <button className="text-button" disabled={state.phase === 'cancelling'} onClick={() => void providerLogin.cancel()}>Cancel sign-in</button>
    </div>}
    {state.phase === 'success' && <p className="notice" role="status">{connector ? 'Sign-in saved. Refresh connector status to check authorization. Tool access is still governed by OpenClaw permissions.' : 'Sign-in saved. Choose a model and test it to confirm access.'}</p>}
    {state.error && <div className="error" role="alert"><p>{state.error}</p><button className="text-button" onClick={() => void reset()}>Reset sign-in connection</button><p className="fine-print">Closes unfinished sign-in attempts in this app. Your saved credentials and conversations stay on the phone.</p></div>}
  </section>
}
