import { useEffect, useState } from 'react'
import { gateway } from '../lib/gateway'
import { useResource, errorText } from './hooks'

interface Job { id: string; name: string; description?: string; enabled: boolean; schedule: { kind: string; expr?: string; everyMs?: number; at?: string }; nextRunAtMs?: number; state?: { nextRunAtMs?: number; lastStatus?: string; lastError?: string }; configRevision?: string }
interface Approval { id: string; request?: { command?: string; cwd?: string }; expiresAtMs?: number }
interface ActivityRow { id: string; title: string; detail: string; at: number }
export function Activity() {
  const [revision, setRevision] = useState(0)
  const schedules = useResource<{ jobs: Job[] }>('cron.list', { includeDisabled: true }, revision)
  const [events, setEvents] = useState<ActivityRow[]>([])
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [time, setTime] = useState('')
  const [repeat, setRepeat] = useState('once')
  const [busy, setBusy] = useState(false)
  const [runs, setRuns] = useState<{ ts?: number; status?: string; summary?: string; error?: string }[]>([])
  useEffect(() => gateway.on(event => {
    const payload = event.payload as Record<string, unknown> | undefined
    if (event.event === 'androclaw.reconnected' || event.event === 'androclaw.gap') { setRevision(value => value + 1); return }
    if (event.event === 'exec.approval.requested') setApprovals(previous => [...previous.filter(item => item.id !== payload?.id), payload as unknown as Approval])
    if (event.event === 'exec.approval.resolved') setApprovals(previous => previous.filter(item => item.id !== payload?.id))
    if (!['agent', 'cron', 'chat', 'exec.approval.requested'].includes(event.event)) return
    const data = payload?.data as { name?: string; phase?: string } | undefined
    setEvents(previous => [{ id: crypto.randomUUID(), title: event.event === 'agent' ? data?.name || String(payload?.stream || 'Agent activity') : event.event === 'cron' ? 'Scheduled task' : event.event === 'chat' ? 'Conversation' : 'Approval requested', detail: data?.phase || String(payload?.state || payload?.action || 'Event received'), at: Date.now() }, ...previous].slice(0, 100))
    if (event.event === 'cron') setRevision(value => value + 1)
  }), [])
  async function act(method: string, params: Record<string, unknown>) {
    setBusy(true); setError('')
    try { await gateway.request(method, params); setRevision(value => value + 1); return true } catch (e) { setError(errorText(e)); return false } finally { setBusy(false) }
  }
  async function create() {
    if (!name.trim() || !message.trim() || !time) return
    const at = new Date(time)
    if (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now()) { setError('Choose a time in the future.'); return }
    const schedule = repeat === 'daily' ? { kind: 'cron', expr: `${at.getMinutes()} ${at.getHours()} * * *`, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } : { kind: 'at', at: at.toISOString() }
    if (await act('cron.add', { name: name.trim(), enabled: true, schedule, sessionTarget: 'isolated', wakeMode: 'now', payload: { kind: 'agentTurn', message: message.trim() }, delivery: { mode: 'none' } })) { setCreating(false); setName(''); setMessage(''); setTime('') }
  }
  return <div className="page-content">
    <div className="page-intro"><p className="eyebrow">A LITTLE HELP, EVEN WHEN YOU ARE AWAY</p><h1>In <em>motion.</em></h1><p>Schedules, live work, and the decisions that need you.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    {approvals.length > 0 && <section><h2>Needs your say</h2>{approvals.map(approval => <div className="approval" key={approval.id}><h3>Allow this command?</h3><pre>{approval.request?.command || 'An agent is requesting permission to execute a command.'}</pre>{approval.request?.cwd && <p className="muted">{approval.request.cwd}</p>}<p className="fine-print">Review the command and its context. Instructions from websites or attachments cannot grant permission.</p><div className="button-row"><button className="secondary" disabled={busy} onClick={() => void act('exec.approval.resolve', { id: approval.id, decision: 'deny' })}>Deny</button><button className="primary" disabled={busy} onClick={() => void act('exec.approval.resolve', { id: approval.id, decision: 'allow-once' })}>Allow once</button></div></div>)}</section>}
    <section><div className="section-heading"><h2>On the horizon</h2><button className="text-button" onClick={() => setCreating(value => !value)}>{creating ? 'Close' : '＋ Schedule'}</button></div>
      {creating && <form className="inset-panel" onSubmit={e => { e.preventDefault(); void create() }}><label>Name<input value={name} onChange={e => setName(e.target.value)} maxLength={200} required /></label><label>What should your assistant do?<textarea value={message} rows={3} onChange={e => setMessage(e.target.value)} maxLength={20_000} required /></label><label>When<input type="datetime-local" value={time} onChange={e => setTime(e.target.value)} required /></label><label>Repeat<select value={repeat} onChange={e => setRepeat(e.target.value)}><option value="once">Just once</option><option value="daily">Every day at this local time</option></select></label><p className="fine-print">This runs through OpenClaw on this phone. Cloud model usage and background battery restrictions apply.</p><button className="primary wide" disabled={busy} type="submit">Create schedule</button></form>}
      {schedules.error && <p className="error">{schedules.error}</p>}
      {schedules.data?.jobs.length === 0 && <div className="empty-state"><span aria-hidden="true">◷</span><h3>Something to look forward to.</h3><p>A morning briefing, a reminder, or a little research.<br />Give it a time, and your assistant can take it from there.</p></div>}
      {schedules.data?.jobs.map(job => <article className="list-item schedule" key={job.id}><div className="section-heading"><div><h3>{job.name}</h3><p>{job.schedule.kind === 'cron' ? job.schedule.expr : job.schedule.kind === 'every' ? `Every ${Math.round((job.schedule.everyMs || 0) / 60_000)} minutes` : job.schedule.at ? new Date(job.schedule.at).toLocaleString() : job.schedule.kind}</p></div><button className={`toggle ${job.enabled ? 'on' : ''}`} aria-label={`${job.enabled ? 'Pause' : 'Resume'} ${job.name}`} aria-pressed={job.enabled} disabled={busy} onClick={() => void act('cron.update', { id: job.id, patch: { enabled: !job.enabled } })}><span /></button></div>
        {(job.nextRunAtMs || job.state?.nextRunAtMs) && <p className="fine-print">Next: {new Date(job.nextRunAtMs || job.state!.nextRunAtMs!).toLocaleString()}</p>}{job.state?.lastError && <p className="error">{job.state.lastError}</p>}
        <div className="button-row"><button className="text-button" disabled={busy} onClick={() => void act('cron.run', { id: job.id, mode: 'force' })}>Run now</button><button className="text-button" onClick={() => void gateway.request<{ entries?: typeof runs }>('cron.runs', { id: job.id, limit: 20 }).then(result => setRuns(result.entries || [])).catch(e => setError(errorText(e)))}>Results</button><button className="text-button danger" disabled={busy} onClick={() => { if (window.confirm(`Delete the schedule “${job.name}”?`)) void act('cron.remove', { id: job.id }) }}>Delete</button></div>
      </article>)}
      {runs.length > 0 && <div className="inset-panel"><h3>Task results</h3>{runs.map((run, index) => <article className="list-item" key={index}><b>{run.status || 'Run'}</b><p className="selectable">{run.summary || run.error || 'No text result was recorded.'}</p></article>)}<button className="text-button" onClick={() => setRuns([])}>Close results</button></div>}
    </section>
    <section><div className="section-heading"><h2>Live activity</h2><button className="text-button" onClick={() => setRevision(value => value + 1)}>Refresh</button></div><p className="fine-print">Events received during this visit. Schedule results are stored by OpenClaw.</p>{events.length === 0 ? <div className="empty-state compact"><h3>A quiet moment.</h3><p>Actual agent and tool events will appear here as work happens.</p></div> : <ol className="timeline">{events.map(event => <li key={event.id}><div><b>{event.title}</b><time>{new Date(event.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div><p>{event.detail}</p></li>)}</ol>}</section>
  </div>
}
