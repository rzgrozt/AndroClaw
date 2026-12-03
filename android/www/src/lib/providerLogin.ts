/** One owned OpenClaw wizard. No credentials, codes, URLs or answers are persisted. */
export interface AuthOption { id: string; label: string; hint?: string; kind?: string }
export interface LoginStep {
  id: string; type: string; executor?: string; title?: string; message?: string; progressMessage?: string
  sensitive?: boolean; externalUrl?: string; placeholder?: string; initialValue?: unknown
  deviceCode?: { code: string; message?: string; expiresInMinutes?: number }
  options?: { value: unknown; label: string; hint?: string }[]
}
export interface WizardResult { sessionId?: string; done?: boolean; step?: LoginStep; error?: string; status?: string }
interface Owner { id: string; provider: string; choice: AuthOption; created: number }
export interface LoginState {
  phase: 'idle' | 'starting' | 'waiting' | 'input' | 'cancelling' | 'paused' | 'success' | 'error'
  owner?: Owner; step?: LoginStep; link?: string; code?: LoginStep['deviceCode']; message?: string; error?: string
}
type Request = (method: string, params: unknown, options?: { timeoutMs?: number | null; signal?: AbortSignal }) => Promise<WizardResult>
interface Storage { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
const STORAGE_KEY = 'androclaw.provider-login.v1'
const missing = (e: unknown) => /wizard (?:not found|not running)|WIZARD_NOT_FOUND|login.*(?:owner|authority|connection)/i.test(e instanceof Error ? e.message : '')
export function loginError(e: unknown): string {
  const message = e instanceof Error ? e.message : ''
  if (/already in progress|SETUP_ADMISSION_BUSY/i.test(message)) return 'An earlier sign-in is still open. Reset the sign-in connection below, then try again.'
  if (missing(e)) return 'This sign-in has expired or its connection changed. Start sign-in again.'
  return 'Sign-in could not continue. Check your connection, then resume or cancel this attempt.'
}
export class ProviderLogin {
  private state: LoginState = { phase: 'idle' }
  private listeners = new Set<() => void>()
  private generation = 0
  private pending = false
  private abort?: AbortController
  private starting?: Promise<WizardResult>
  private storageKey: string
  private connector: boolean
  constructor(privateRequest: Request, storage?: Storage, connector = false) {
    this.request = privateRequest; this.storage = storage
    this.connector = connector
    this.storageKey = connector ? 'androclaw.connector-login.v1' : STORAGE_KEY
    try {
      const saved = JSON.parse(storage?.getItem(this.storageKey) || 'null') as Owner | null
      if (saved && typeof saved.id === 'string' && typeof saved.provider === 'string' && typeof saved.choice?.id === 'string' && Date.now() - saved.created < 25 * 60_000) {
        this.state = { phase: 'paused', owner: saved, message: 'Restoring your sign-in…' }
      } else storage?.removeItem(this.storageKey)
    } catch { storage?.removeItem(this.storageKey) }
  }
  private request: Request
  private storage?: Storage
  snapshot = () => this.state
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  private set(state: LoginState) { this.state = state; this.listeners.forEach(listener => listener()) }
  private finish(phase: 'success' | 'error' | 'idle', error?: string) {
    this.storage?.removeItem(this.storageKey); this.pending = false
    this.set({ phase, ...(error ? { error } : {}) })
  }
  private failed(error: unknown, owner: Owner, generation: number) {
    if (generation !== this.generation) return
    this.pending = false
    if (missing(error)) this.finish('error', loginError(error))
    else this.set({ ...this.state, phase: 'paused', owner, error: loginError(error) })
  }
  async start(provider: string, choice: AuthOption) {
    if (this.state.owner || this.pending) return
    const owner: Owner = { id: crypto.randomUUID(), provider, choice: { id: choice.id, label: choice.label, kind: choice.kind }, created: Date.now() }
    const generation = ++this.generation
    this.storage?.setItem(this.storageKey, JSON.stringify(owner))
    this.set({ phase: 'starting', owner, message: 'Starting secure sign-in…' }); this.pending = true
    try {
      this.starting = this.connector
        ? this.request('mcp.authLogin', { sessionId: owner.id, serverName: provider }, { timeoutMs: 60_000 })
        : this.request('models.authLogin', { sessionId: owner.id, agentId: 'main', authChoice: choice.id }, { timeoutMs: 60_000 })
      const result = await this.starting
      if (generation !== this.generation) return
      await this.drive(owner, generation, result)
    } catch (e) {
      // A definite admission refusal did not create our session. A lost reply may have.
      if (generation === this.generation && /already in progress|not available|INVALID_REQUEST/i.test(e instanceof Error ? e.message : '')) this.finish('error', loginError(e))
      else this.failed(e, owner, generation)
    } finally { this.starting = undefined; if (generation === this.generation) this.pending = false }
  }
  private async drive(owner: Owner, generation: number, initial?: WizardResult, answer?: { stepId: string; value?: unknown }) {
    this.abort = new AbortController()
    let result = initial
    for (;;) {
      if (generation !== this.generation) return
      if (!result) result = await this.request('wizard.next', { sessionId: owner.id, ...(answer ? { answer } : {}) }, { timeoutMs: null, signal: this.abort.signal })
      if (generation !== this.generation) return
      if (result.done) {
        if (result.status === 'done' && !result.error) this.finish('success')
        else this.finish('error', result.status === 'cancelled' ? 'Sign-in was cancelled. You can try another method.' : 'The provider did not complete sign-in. Try again or choose another method.')
        return
      }
      const step = result.step
      const previous = this.state
      this.set({ phase: step && step.executor !== 'gateway' && step.type !== 'progress' ? 'input' : 'waiting', owner, step,
        link: step?.externalUrl || previous.link, code: step?.deviceCode || previous.code,
        message: step?.message || step?.progressMessage || previous.message || 'Waiting for the provider…', error: result.error })
      // Admission replies intentionally contain no step. Fetch the first one immediately.
      // Informational OAuth notes are acknowledged; provider progress is long-polled.
      if (!step || step.executor === 'gateway' || step.type === 'progress') answer = undefined
      else if (step.type === 'note' && !result.error && ['oauth', 'device-code'].includes(owner.choice.kind || '')) {
        answer = { stepId: step.id }
        this.set({ ...this.state, phase: 'waiting' })
      }
      else return
      result = undefined
    }
  }
  async answer(value?: unknown) {
    const owner = this.state.owner; const step = this.state.step
    if (!owner || !step || this.pending || this.state.phase !== 'input') return
    const generation = this.generation; this.pending = true
    this.set({ ...this.state, phase: 'waiting', error: undefined })
    try { await this.drive(owner, generation, undefined, { stepId: step.id, value }) }
    catch (e) { this.failed(e, owner, generation) }
    finally { if (generation === this.generation) this.pending = false }
  }
  async resume() {
    const owner = this.state.owner
    if (!owner || this.pending || this.state.phase !== 'paused') return
    const generation = this.generation; this.pending = true
    this.set({ ...this.state, phase: 'waiting', error: undefined })
    try { await this.drive(owner, generation) }
    catch (e) { this.failed(e, owner, generation) }
    finally { if (generation === this.generation) this.pending = false }
  }
  async cancel() {
    const owner = this.state.owner
    if (!owner || this.state.phase === 'cancelling') return
    const generation = ++this.generation
    this.abort?.abort(); this.set({ ...this.state, phase: 'cancelling', error: undefined })
    try {
      // A late start reply must settle before closing its input; otherwise it can orphan a login.
      await this.starting?.catch(() => undefined)
      const result = await this.request('wizard.cancel', { sessionId: owner.id, closeInput: true }, { timeoutMs: 60_000 })
      if (generation !== this.generation) return
      if (result.status === 'running') { this.pending = false; this.set({ ...this.state, phase: 'paused', message: 'The provider is finishing a save. Resume to check its result.' }) }
      else this.finish('idle')
    } catch (e) {
      if (generation !== this.generation) return
      if (missing(e)) this.finish('idle')
      else this.failed(e, owner, generation)
    }
  }
  /** Called after closing the owning Gateway connection, which closes login input server-side. */
  connectionReset() { this.generation++; this.abort?.abort(); this.finish('idle') }
}
