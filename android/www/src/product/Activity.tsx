import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Plus, Clock3, Play, ListChecks, Radio, ArrowUpRight, Trash2, Activity as ActivityIcon } from 'lucide-react'
import { gateway } from '../lib/gateway'
import { useResource, useGateway, errorText } from './hooks'
import { ApprovalList } from './Approvals'
import { useRoute } from '../lib/router'
import { confirmAction } from '../lib/confirmAction'
import { PageHeader, EmptyState, Switch, IconTile, Segmented } from './ui/Primitives'
import { Sheet } from './ui/Sheet'

interface Job { id: string; name: string; description?: string; enabled: boolean; schedule: { kind: string; expr?: string; everyMs?: number; at?: string }; nextRunAtMs?: number; state?: { nextRunAtMs?: number; lastStatus?: string; lastError?: string } }
interface ActivityRow { id: string; title: string; detail: string; at: number }
interface Run { ts?: number; status?: string; summary?: string; error?: string }
function scheduleLabel(job: Job) {
  if (job.schedule.kind === 'every') return `Every ${Math.round((job.schedule.everyMs || 0) / 60_000)} minutes`
  if (job.schedule.at) return new Date(job.schedule.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
  const daily = job.schedule.expr?.match(/^(\d+) (\d+) \* \* \*$/)
  if (daily) return `Daily at ${daily[2].padStart(2, '0')}:${daily[1].padStart(2, '0')}`
  return job.schedule.expr || 'Custom schedule'
}
export function Activity() {
  const { path } = useRoute()
  const connection = useGateway()
  const target = new URLSearchParams(path.split('?')[1])
  const targetJob = target.get('job') || ''
  const [revision, setRevision] = useState(0)
  const schedules = useResource<{ jobs: Job[] }>('cron.list', { includeDisabled: true }, revision)
  const [events, setEvents] = useState<ActivityRow[]>([])
  const [tab, setTab] = useState('schedules')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [time, setTime] = useState('')
  const [repeat, setRepeat] = useState('once')
  const [busy, setBusy] = useState(false)
  const [runs, setRuns] = useState<Run[]>([])
  const [resultJob, setResultJob] = useState<{ id: string; name: string } | null>(null)
  const [runsPending, setRunsPending] = useState(false)
  const resultGeneration = useRef(0)
  const actionPending = useRef(false)
  useEffect(() => {
    if (!targetJob || connection.status !== 'ready') return
    let current = true
    const generation = ++resultGeneration.current
    void gateway.request<{ entries?: Run[] }>('cron.runs', { id: targetJob, limit: 20 }).then(result => {
      if (current && generation === resultGeneration.current) { setResultJob({ id: targetJob, name: 'Scheduled task' }); setRuns(result.entries || []); setRunsPending(false) }
    }).catch(e => { if (current) setError(errorText(e)) })
    return () => { current = false }
  }, [targetJob, connection, connection.status, connection.epoch])
  useEffect(() => gateway.on(event => {
    if (event.event === 'androclaw.reconnected' || event.event === 'androclaw.gap') { setRevision(value => value + 1); return }
    if (!['agent', 'cron', 'chat', 'exec.approval.requested'].includes(event.event)) return
    const payload = event.payload as { data?: { name?: string; phase?: string }; runId?: string; sessionKey?: string; stream?: string; state?: string; action?: string; id?: string } | undefined
    const detail = payload?.data?.phase || payload?.state || payload?.action || 'Event received'
    const id = `${event.event}:${payload?.runId || payload?.id || payload?.sessionKey || crypto.randomUUID()}:${payload?.stream || ''}:${payload?.data?.name || ''}`
    setEvents(previous => {
      const existing = previous.find(item => item.id === id)
      if (existing?.detail === detail) return previous
      return [{ id, title: event.event === 'agent' ? payload?.data?.name || payload?.stream || 'Agent activity' : event.event === 'cron' ? 'Scheduled task' : event.event === 'chat' ? 'Conversation' : 'Approval requested', detail, at: Date.now() }, ...previous.filter(item => item.id !== id)].slice(0, 100)
    })
    if (event.event === 'cron') setRevision(value => value + 1)
  }), [])
  async function act(method: string, params: Record<string, unknown>) {
    if (actionPending.current) return false
    actionPending.current = true; setBusy(true); setError('')
    try { await gateway.request(method, params); setRevision(value => value + 1); return true } catch (e) { setError(errorText(e)); return false } finally { actionPending.current = false; setBusy(false) }
  }
  async function create() {
    if (busy || !name.trim() || !message.trim() || !time) return
    const at = new Date(time)
    if (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now()) { setError('Choose a time in the future.'); return }
    const schedule = repeat === 'daily' ? { kind: 'cron', expr: `${at.getMinutes()} ${at.getHours()} * * *`, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } : { kind: 'at', at: at.toISOString() }
    if (await act('cron.add', { name: name.trim(), enabled: true, schedule, sessionTarget: 'isolated', wakeMode: 'now', payload: { kind: 'agentTurn', message: message.trim() }, delivery: { mode: 'none' } })) { setCreating(false); setName(''); setMessage(''); setTime('') }
  }
  async function showResults(job: Job) {
    const generation = ++resultGeneration.current
    setResultJob({ id: job.id, name: job.name }); setRuns([]); setRunsPending(true); setError('')
    try { const result = await gateway.request<{ entries?: Run[] }>('cron.runs', { id: job.id, limit: 20 }); if (generation === resultGeneration.current) setRuns(result.entries || []) }
    catch (e) { if (generation === resultGeneration.current) setError(errorText(e)) }
    finally { if (generation === resultGeneration.current) setRunsPending(false) }
  }
  return <div className="page-content">
    <PageHeader eyebrow="WORK, WITH A LITTLE MOMENTUM" title="Activity" description="A clear view of what’s happening, and what comes next." action={<button className="icon-button" aria-label="Create schedule" onClick={() => setCreating(true)}><Plus size={21} /></button>} />
    {error && !creating && !resultJob && <p className="error" role="alert">{error}</p>}
    <ApprovalList focusId={target.get('approval') || undefined} />
    <div className="activity-summary surface-panel"><IconTile icon={CalendarDays} tone="blue" /><div><h3>{schedules.data ? `${schedules.data.jobs.filter(job => job.enabled).length} active schedule${schedules.data.jobs.filter(job => job.enabled).length === 1 ? '' : 's'}` : 'Your routines'}</h3><p>Managed by OpenClaw on this device</p></div><span className="tag quiet"><Clock3 size={11} />Local time</span></div>
    <Segmented id="activity-tabs" label="Activity view" value={tab} onChange={setTab} options={[{ value: 'schedules', label: 'Schedules', icon: CalendarDays }, { value: 'live', label: 'Live activity', icon: Radio }]} />
    {tab === 'schedules' ? <section>
      <div className="section-heading"><h2>On your schedule</h2><button className="text-button" onClick={() => setCreating(true)}><Plus size={15} />New task</button></div>
      {schedules.pending && <div className="inline-status" role="status"><span className="spinner" />Loading schedules…</div>}
      {schedules.error && <p className="error" role="alert">{schedules.error}</p>}
      {schedules.data?.jobs.length === 0 && <EmptyState icon={CalendarDays} title="A little help, on repeat">A daily briefing, a reminder, or something to research. Give your assistant a task and a time.</EmptyState>}
      {schedules.data?.jobs.map(job => <article className="surface-panel schedule-card" key={job.id}><div className="section-heading"><h3>{job.name}</h3><Switch label={`${job.enabled ? 'Pause' : 'Resume'} ${job.name}`} checked={job.enabled} disabled={busy} onChange={() => void act('cron.update', { id: job.id, patch: { enabled: !job.enabled } })} /></div><p>{scheduleLabel(job)}</p>
        {(job.nextRunAtMs || job.state?.nextRunAtMs) && <p className="schedule-time"><Clock3 size={13} />Next: {new Date(job.nextRunAtMs || job.state!.nextRunAtMs!).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</p>}
        {job.state?.lastError && <p className="error">{job.state.lastError}</p>}
        <div className="button-row"><button className="text-button" disabled={busy} onClick={() => void act('cron.run', { id: job.id, mode: 'force' })}><Play size={13} />Run now</button><button className="text-button" onClick={() => void showResults(job)}><ListChecks size={14} />Results</button><button className="text-button danger" disabled={busy} onClick={async () => { if (await confirmAction({ title: 'Delete this schedule?', description: `“${job.name}” will stop running and be removed from OpenClaw.`, confirmLabel: 'Delete schedule', destructive: true })) void act('cron.remove', { id: job.id }) }}><Trash2 size={13} />Delete</button></div>
      </article>)}
    </section> : <section><div className="section-heading"><div><h2>As it happens</h2><p>Events from this visit. Stored task results live with each schedule.</p></div><span className="tag quiet"><i className={`status-dot ${connection.status === 'ready' ? 'good' : ''}`} />{connection.status === 'ready' ? 'Live' : 'Offline'}</span></div>{events.length === 0 ? <EmptyState icon={Radio} title="A quiet moment">Real agent and tool events will appear here when your assistant starts working.</EmptyState> : <div className="surface-panel"><ol className="timeline">{events.map(event => <li key={event.id}><span className="timeline-marker" aria-hidden="true"><ActivityIcon size={14} /></span><div className="timeline-body"><div><b>{event.title}</b><time>{new Date(event.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div><p>{event.detail}</p></div></li>)}</ol></div>}</section>}
    <Sheet open={creating} onClose={() => setCreating(false)} title="Schedule a task" description="A little preparation now. A helpful result later.">
      <form onSubmit={e => { e.preventDefault(); void create() }}><label>Name<input value={name} onChange={e => setName(e.target.value)} maxLength={200} required disabled={busy} placeholder="Morning briefing" /></label><label>What should your assistant do?<textarea value={message} rows={3} onChange={e => setMessage(e.target.value)} maxLength={20_000} required disabled={busy} placeholder="Summarize what I need to know…" /></label><label>When<input type="datetime-local" value={time} onChange={e => setTime(e.target.value)} required disabled={busy} /></label><label>Repeat<select value={repeat} onChange={e => setRepeat(e.target.value)} disabled={busy}><option value="once">Just once</option><option value="daily">Every day at this local time</option></select></label><p className="fine-print">Runs through OpenClaw on this phone. Cloud usage limits and Android background restrictions apply.</p>{error && <p className="error" role="alert">{error}</p>}<button className="primary wide" disabled={busy} type="submit">{busy ? 'Creating…' : 'Create schedule'}<ArrowUpRight size={16} /></button></form>
    </Sheet>
    <Sheet open={!!resultJob} onClose={() => { resultGeneration.current++; setResultJob(null); setRunsPending(false) }} title={resultJob?.name || 'Task results'} description="Results recorded by OpenClaw for this schedule.">
      {runsPending && <div className="inline-status" role="status"><span className="spinner" />Loading results…</div>}{error && <p className="error" role="alert">{error}</p>}{!runsPending && runs.length === 0 && !error && <EmptyState icon={ListChecks} title="No results yet">The first result will appear after this task runs.</EmptyState>}{runs.map((run, index) => <article className="list-item" key={index}><span className="tag">{run.status || 'Run'}</span>{run.ts && <p>{new Date(run.ts).toLocaleString()}</p>}<p className="selectable">{run.summary || run.error || 'No text result was recorded.'}</p></article>)}
    </Sheet>
  </div>
}
