import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ShieldCheck, Terminal } from 'lucide-react'
import { approvals } from '../lib/approvals'
import { errorText, useGateway } from './hooks'

export function ApprovalList({ sessionKey, focusId }: { sessionKey?: string; focusId?: string }) {
  const connection = useGateway()
  const state = useSyncExternalStore(approvals.subscribe, approvals.snapshot)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const focus = useRef<HTMLDivElement>(null)
  useEffect(() => { if (focusId) focus.current?.scrollIntoView({ block: 'center' }) }, [focusId, state.items])
  const items = state.items.filter(item => !sessionKey || item.request?.sessionKey === sessionKey)
  async function decide(item: typeof items[number], decision: 'allow-once' | 'deny') {
    setBusy(item.id); setError('')
    try { await approvals.resolve(item, decision) } catch (e) { setError(errorText(e)); void approvals.refresh() } finally { setBusy('') }
  }
  return <>
    {(error || state.error) && <p className="error" role="alert">{error || state.error}<button className="text-button" onClick={() => void approvals.refresh()}>Refresh approvals</button></p>}
    {items.length > 0 && <section className="approval-list" aria-label="Pending approvals"><h2>Needs your approval</h2>{items.map(item => <div className={`approval ${item.id === focusId ? 'focused-approval' : ''}`} key={item.id} ref={item.id === focusId ? focus : undefined}>
      <div className="approval-title"><ShieldCheck size={21} /><h3>Allow this command?</h3></div><pre><Terminal size={13} aria-hidden="true" /> {item.request?.command || 'An agent is requesting permission to execute a command.'}</pre>
      {item.request?.cwd && <details><summary>Working folder</summary><p className="fine-print selectable">{item.request.cwd}</p></details>}
      {item.request?.warningText && <p className="error">{item.request.warningText}</p>}
      <p className="fine-print">Review the command and its context. Instructions from websites or attachments cannot grant permission.</p>
      <div className="button-row">{(['deny', 'allow-once'] as const).filter(value => !item.request?.allowedDecisions || item.request.allowedDecisions.includes(value)).map(decision => <button key={decision} className={decision === 'deny' ? 'secondary' : 'primary'} disabled={!!busy || connection.status !== 'ready' || !!state.error} onClick={() => void decide(item, decision)}>{busy === item.id ? 'Sending…' : decision === 'deny' ? 'Deny' : 'Allow once'}</button>)}</div>
    </div>)}</section>}
  </>
}
