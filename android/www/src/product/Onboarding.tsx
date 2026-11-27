import { useEffect, useState } from 'react'
import { bridge } from '../lib/bridge'
import { native } from '../lib/native'
import { gateway } from '../lib/gateway'
import { useGateway, errorText } from './hooks'
import { Providers } from './Providers'

type Step = 'welcome' | 'prepare' | 'connect' | 'personalize' | 'ready'
type Setup = { bootstrapInstalled?: boolean; platformInstalled?: boolean }
type Run = { phase?: string; message?: string; reason?: string; stage?: number; warn?: string[] }
export function Onboarding({ onComplete }: { onComplete(): void }) {
  const [step, setStep] = useState<Step>(() => {
    const status = bridge.callJson<Setup>('getSetupStatus')
    if (status?.platformInstalled) return 'connect'
    const setup = bridge.callJson<{ running?: boolean }>('getSetupState')
    const run = bridge.callJson<Run>('getRunState')
    return setup?.running || run?.phase === 'running' ? 'prepare' : 'welcome'
  })
  const [status, setStatus] = useState('Preparing your private workspace')
  const [failure, setFailure] = useState('')
  const [name, setName] = useState('AndroClaw')
  const [instructions, setInstructions] = useState('Be thoughtful, clear, and practical. Ask before taking actions with consequences.')
  const [busy, setBusy] = useState(false)
  const connection = useGateway()
  useEffect(() => {
    if (step !== 'prepare') return
    let initializing = false
    const poll = () => {
      const setup = bridge.callJson<Setup>('getSetupStatus')
      const bootstrap = bridge.callJson<Run & { running?: boolean; error?: string }>('getSetupState')
      const run = bridge.callJson<Run>('getRunState')
      if (bootstrap?.error || run?.phase === 'failed' || run?.phase === 'refused' || run?.phase === 'cancelled') {
        setFailure(bootstrap?.error || run?.message || 'Setup was interrupted. You can safely retry.'); return
      }
      if (setup?.platformInstalled && !initializing) {
        initializing = true
        native('initialize').then(() => gateway.connect()).then(() => setStep('connect')).catch(e => { initializing = false; setFailure(errorText(e)) })
      } else if (setup?.bootstrapInstalled && !bootstrap?.running && run?.phase !== 'running' && run?.phase !== 'preparing' && !initializing) {
        bridge.call('startRun', 'SETUP', false)
      }
      setStatus(run?.phase === 'running' ? run.message || `Installing component ${run.stage ?? ''}` : bootstrap?.message || 'Preparing the Android runtime')
    }
    poll()
    const timer = setInterval(poll, 1_000)
    return () => clearInterval(timer)
  }, [step])
  useEffect(() => {
    if (step !== 'connect') return
    native('initialize').then(() => gateway.connect()).catch(e => setFailure(errorText(e)))
  }, [step])
  function prepare() {
    if (!window.OpenClaw) { setFailure('Install the Android app to prepare its local runtime.'); return }
    setFailure('')
    bridge.call('saveToolSelections', JSON.stringify({ tmux: false, ttyd: false, dufs: false, 'claude-code': false, 'gemini-cli': false, 'codex-cli': false }))
    const setup = bridge.callJson<Setup>('getSetupStatus')
    if (!setup?.bootstrapInstalled) bridge.call('startSetup')
    else bridge.call('startRun', 'SETUP', false)
    setStep('prepare')
  }
  async function personalize() {
    setBusy(true); setFailure('')
    try {
      await gateway.request('agents.files.set', { agentId: 'main', name: 'SOUL.md', content: `# Identity\n\nYour name is ${name.trim() || 'AndroClaw'}.\n\n${instructions.trim()}\n` })
      setStep('ready')
    } catch (e) { setFailure(errorText(e)) } finally { setBusy(false) }
  }
  return <main className="onboarding">
    <div className="brand"><span className="brand-mark" aria-hidden="true">a</span> AndroClaw</div>
    <div className="onboard-content">
      <p className="eyebrow">YOUR OWN LITTLE CORNER OF INTELLIGENCE</p>
      {step === 'welcome' && <>
        <h1>A little more<br /><em>headspace.</em></h1>
        <p className="lead">An assistant that remembers, lends a hand, and stays with you.</p>
        <div className="welcome-facts"><p><b>At home on your phone.</b><br />Your conversations, memory, and workspace stay in this app.</p><p><b>Your choice of intelligence.</b><br />Connect a subscription, a free-tier provider, or your own local model server.</p><p><b>Helpful on your terms.</b><br />You choose what it can do and when it can reach you.</p></div>
        <p className="fine-print">Cloud models receive your prompts and relevant context. Local storage does not mean local AI inference.</p>
        <button className="primary wide" onClick={prepare}>Make yourself at home <span>↗</span></button>
      </>}
      {step === 'prepare' && <>
        <h1>Making room<br /><em>for you.</em></h1>
        <p className="lead">Setting up OpenClaw and its private Android runtime. Keep the app open for this first installation.</p>
        <div className="install-state" role="status"><span className={failure ? 'status-dot bad' : 'spinner'} />{failure ? 'Setup needs attention' : status}</div>
        <p className="fine-print">The first download can take several minutes and needs a stable connection and free storage. Interrupted setup can be resumed.</p>
        {failure && <button className="primary wide" onClick={prepare}>Retry setup</button>}
      </>}
      {step === 'connect' && <>
        <h1>A mind<br /><em>of your choosing.</em></h1>
        <p className="lead">Connect intelligence to your private workspace.</p>
        {connection.status === 'ready' ? <Providers onVerified={() => setStep('personalize')} /> : <div className="install-state" role="status"><span className="spinner" />Connecting to the local Gateway…</div>}
        {connection.error && <p className="error" role="alert">{connection.error}</p>}
        <button className="text-button" onClick={() => { void native('start').then(() => gateway.connect()).catch(e => setFailure(errorText(e))) }}>Reconnect</button>
      </>}
      {step === 'personalize' && <>
        <h1>A familiar<br /><em>voice.</em></h1>
        <p className="lead">Make your assistant feel like yours. You can change this later in Mind.</p>
        <label>Assistant name<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
        <label>How should it help?<textarea rows={5} value={instructions} maxLength={10_000} onChange={e => setInstructions(e.target.value)} /></label>
        <button className="primary wide" disabled={busy} onClick={() => void personalize()}>{busy ? 'Saving…' : 'Save and continue'}</button>
      </>}
      {step === 'ready' && <>
        <h1>Consider it<br /><em>a beginning.</em></h1><p className="lead">Your assistant is ready. Start with what is on your mind.</p>
        <p className="fine-print">Android can pause background work during force-stop, Doze, or manufacturer battery management. You can review background preferences in Settings.</p>
        <button className="primary wide" onClick={onComplete}>Meet your assistant <span>↗</span></button>
      </>}
      {failure && <p className="error" role="alert">{failure}</p>}
    </div>
    <p className="onboard-footer">POWERED BY OPENCLAW · HOSTED BY YOU</p>
  </main>
}
