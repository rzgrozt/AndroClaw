import {
  CalendarDays,
  Plus,
  Clock3,
  Play,
  ListChecks,
  Radio,
  ArrowUpRight,
  Trash2,
  Activity as ActivityIcon,
} from 'lucide-react'
import { ApprovalList } from './Approvals'
import {
  PageHeader,
  EmptyState,
  Switch,
  IconTile,
  Segmented,
} from './ui/Primitives'
import { Sheet } from './ui/Sheet'

import { useActivityController } from '../features/activity/useActivityController'
import type { Job } from '../features/activity/activity.service'

function scheduleLabel(job: Job) {
  if (job.schedule.kind === 'every')
    return `Every ${Math.round((job.schedule.everyMs || 0) / 60_000)} minutes`
  if (job.schedule.at)
    return new Date(job.schedule.at).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  const daily = job.schedule.expr?.match(/^(\d+) (\d+) \* \* \*$/)
  if (daily)
    return `Daily at ${daily[2].padStart(2, '0')}:${daily[1].padStart(2, '0')}`
  return job.schedule.expr || 'Custom schedule'
}
export function Activity() {
  const {
    connection,
    targetApproval,
    schedules,
    events,
    tab,
    setTab,
    error,
    creating,
    setCreating,
    name,
    setName,
    message,
    setMessage,
    time,
    setTime,
    repeat,
    setRepeat,
    busy,
    runs,
    resultJob,
    runsPending,
    create,
    showResults,
    removeJob,
    toggle,
    runNow,
    closeResults,
  } = useActivityController()
  return (
    <div className="page-content">
      <PageHeader
        eyebrow="WORK, WITH A LITTLE MOMENTUM"
        title="Activity"
        description="A clear view of what’s happening, and what comes next."
        action={
          <button
            className="icon-button"
            aria-label="Create schedule"
            onClick={() => setCreating(true)}
          >
            <Plus size={21} />
          </button>
        }
      />
      {error && !creating && !resultJob && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <ApprovalList focusId={targetApproval} />
      <div className="activity-summary surface-panel">
        <IconTile icon={CalendarDays} tone="blue" />
        <div>
          <h3>
            {schedules.data
              ? `${schedules.data.jobs.filter((job) => job.enabled).length} active schedule${schedules.data.jobs.filter((job) => job.enabled).length === 1 ? '' : 's'}`
              : 'Your routines'}
          </h3>
          <p>Managed by OpenClaw on this device</p>
        </div>
        <span className="tag quiet">
          <Clock3 size={11} />
          Local time
        </span>
      </div>
      <Segmented
        id="activity-tabs"
        label="Activity view"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'schedules', label: 'Schedules', icon: CalendarDays },
          { value: 'live', label: 'Live activity', icon: Radio },
        ]}
      />
      {tab === 'schedules' ? (
        <section>
          <div className="section-heading">
            <h2>On your schedule</h2>
            <button className="text-button" onClick={() => setCreating(true)}>
              <Plus size={15} />
              New task
            </button>
          </div>
          {schedules.pending && (
            <div className="inline-status" role="status">
              <span className="spinner" />
              Loading schedules…
            </div>
          )}
          {schedules.error && (
            <p className="error" role="alert">
              {schedules.error}
            </p>
          )}
          {schedules.data?.jobs.length === 0 && (
            <EmptyState icon={CalendarDays} title="A little help, on repeat">
              A daily briefing, a reminder, or something to research. Give your
              assistant a task and a time.
            </EmptyState>
          )}
          {schedules.data?.jobs.map((job) => (
            <article className="surface-panel schedule-card" key={job.id}>
              <div className="section-heading">
                <h3>{job.name}</h3>
                <Switch
                  label={`${job.enabled ? 'Pause' : 'Resume'} ${job.name}`}
                  checked={job.enabled}
                  disabled={busy}
                  onChange={() => void toggle(job)}
                />
              </div>
              <p>{scheduleLabel(job)}</p>
              {(job.nextRunAtMs || job.state?.nextRunAtMs) && (
                <p className="schedule-time">
                  <Clock3 size={13} />
                  Next:{' '}
                  {new Date(
                    job.nextRunAtMs || job.state!.nextRunAtMs!,
                  ).toLocaleString([], {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </p>
              )}
              {job.state?.lastError && (
                <p className="error">{job.state.lastError}</p>
              )}
              <div className="button-row">
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => void runNow(job)}
                >
                  <Play size={13} />
                  Run now
                </button>
                <button
                  className="text-button"
                  onClick={() => void showResults(job)}
                >
                  <ListChecks size={14} />
                  Results
                </button>
                <button
                  className="text-button danger"
                  disabled={busy}
                  onClick={() => void removeJob(job)}
                >
                  <Trash2 size={13} />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section>
          <div className="section-heading">
            <div>
              <h2>As it happens</h2>
              <p>
                Events from this visit. Stored task results live with each
                schedule.
              </p>
            </div>
            <span className="tag quiet">
              <i
                className={`status-dot ${connection.status === 'ready' ? 'good' : ''}`}
              />
              {connection.status === 'ready' ? 'Live' : 'Offline'}
            </span>
          </div>
          {events.length === 0 ? (
            <EmptyState icon={Radio} title="A quiet moment">
              Real agent and tool events will appear here when your assistant
              starts working.
            </EmptyState>
          ) : (
            <div className="surface-panel">
              <ol className="timeline">
                {events.map((event) => (
                  <li key={event.id}>
                    <span className="timeline-marker" aria-hidden="true">
                      <ActivityIcon size={14} />
                    </span>
                    <div className="timeline-body">
                      <div>
                        <b>{event.title}</b>
                        <time>
                          {new Date(event.at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                      </div>
                      <p>{event.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}
      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        title="Schedule a task"
        description="A little preparation now. A helpful result later."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <label>
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              required
              disabled={busy}
              placeholder="Morning briefing"
            />
          </label>
          <label>
            What should your assistant do?
            <textarea
              value={message}
              rows={3}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={20_000}
              required
              disabled={busy}
              placeholder="Summarize what I need to know…"
            />
          </label>
          <label>
            When
            <input
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label>
            Repeat
            <select
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              disabled={busy}
            >
              <option value="once">Just once</option>
              <option value="daily">Every day at this local time</option>
            </select>
          </label>
          <p className="fine-print">
            Runs through OpenClaw on this phone. Cloud usage limits and Android
            background restrictions apply.
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary wide" disabled={busy} type="submit">
            {busy ? 'Creating…' : 'Create schedule'}
            <ArrowUpRight size={16} />
          </button>
        </form>
      </Sheet>
      <Sheet
        open={!!resultJob}
        onClose={closeResults}
        title={resultJob?.name || 'Task results'}
        description="Results recorded by OpenClaw for this schedule."
      >
        {runsPending && (
          <div className="inline-status" role="status">
            <span className="spinner" />
            Loading results…
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!runsPending && runs.length === 0 && !error && (
          <EmptyState icon={ListChecks} title="No results yet">
            The first result will appear after this task runs.
          </EmptyState>
        )}
        {runs.map((run, index) => (
          <article className="list-item" key={index}>
            <span className="tag">{run.status || 'Run'}</span>
            {run.ts && <p>{new Date(run.ts).toLocaleString()}</p>}
            <p className="selectable">
              {run.summary || run.error || 'No text result was recorded.'}
            </p>
          </article>
        ))}
      </Sheet>
    </div>
  )
}
