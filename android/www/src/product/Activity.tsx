import {
  CalendarDays,
  Plus,
  Clock3,
  Play,
  ListChecks,
  Radio,
  ArrowUpRight,
  Trash2,
  Pencil,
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
import { scheduleLabel } from '../features/activity/schedule'
import { ScheduleFields } from '../features/activity/ScheduleFields'
import { usePageActive } from '../app/lifecycle/PageActivity'
import { useRoute } from '../lib/router'
import { routePath } from '../app/navigation/routes'

export function Activity() {
  const active = usePageActive()
  const { navigate } = useRoute()
  const {
    connection,
    targetApproval,
    schedules,
    events,
    tab,
    setTab,
    error,
    creating,
    beginCreate,
    beginEdit,
    closeEditor,
    editingJob,
    recent,
    name,
    setName,
    message,
    setMessage,
    timing,
    setTiming,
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
  const mutationDisabled =
    busy ||
    schedules.pending ||
    schedules.refreshing ||
    connection.status !== 'ready'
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
            disabled={
              busy ||
              connection.status !== 'ready' ||
              !connection.supported('cron.add')
            }
            onClick={beginCreate}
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
            <button
              className="text-button"
              disabled={
                busy ||
                connection.status !== 'ready' ||
                !connection.supported('cron.add')
              }
              onClick={beginCreate}
            >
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
          {schedules.refreshing && (
            <p className="inline-status" role="status">
              Refreshing schedules…
            </p>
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
                  disabled={
                    mutationDisabled || !connection.supported('cron.update')
                  }
                  onChange={() => void toggle(job)}
                />
              </div>
              <p>{scheduleLabel(job.schedule)}</p>
              {job.state?.runningAtMs && (
                <p className="inline-status" role="status">
                  <span className="spinner" />
                  Running since{' '}
                  {new Date(job.state.runningAtMs).toLocaleTimeString()}
                </p>
              )}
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
                  disabled={
                    mutationDisabled || !connection.supported('cron.run')
                  }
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
                {['at', 'every', 'cron'].includes(job.schedule.kind) && (
                  <button
                    className="text-button"
                    disabled={
                      mutationDisabled || !connection.supported('cron.update')
                    }
                    onClick={() => beginEdit(job)}
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                )}
                <button
                  className="text-button danger"
                  disabled={
                    mutationDisabled || !connection.supported('cron.remove')
                  }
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
      <section className="recent-results">
        <div className="section-heading">
          <div>
            <h2>Recent completions</h2>
            <p>Recorded task results across your schedules.</p>
          </div>
        </div>
        {recent.pending && (
          <p className="inline-status" role="status">
            <span className="spinner" />
            Loading recent results…
          </p>
        )}
        {recent.error && (
          <p className="error" role="alert">
            {recent.error}
          </p>
        )}
        {recent.data?.entries.length === 0 && (
          <p className="fine-print">
            No completed scheduled runs have been recorded.
          </p>
        )}
        {recent.data?.entries.map((run, index) => (
          <article
            className="list-item"
            key={run.runId || `${run.jobId}:${run.ts}:${index}`}
          >
            <h3>
              {run.jobName || 'Scheduled task'}{' '}
              <span
                className={`tag ${run.status === 'error' ? 'danger' : 'quiet'}`}
              >
                {run.status || 'Recorded'}
              </span>
            </h3>
            {run.ts && <time>{new Date(run.ts).toLocaleString()}</time>}
            <p className="recent-result-summary">
              {run.summary || run.error || 'No text result was recorded.'}
            </p>
            {run.jobId && (
              <button
                className="text-button"
                onClick={() =>
                  void showResults({
                    id: run.jobId!,
                    name: run.jobName || 'Scheduled task',
                  })
                }
              >
                View results
              </button>
            )}
          </article>
        ))}
      </section>
      <Sheet
        open={active && creating}
        onClose={() => void closeEditor()}
        title={editingJob ? 'Edit scheduled task' : 'Schedule a task'}
        description="Review the instructions and requested timing before saving."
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
          {(!editingJob ||
            (editingJob.payload?.kind === 'agentTurn' &&
              typeof editingJob.payload.message === 'string')) && (
            <label>
              What should your assistant do?
              <textarea
                value={message}
                rows={3}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={20_000}
                required
                disabled={busy}
                placeholder="Summarize what I need to know…"
              />
            </label>
          )}
          <ScheduleFields value={timing} onChange={setTiming} disabled={busy} />
          <p className="fine-print">
            Runs through OpenClaw on this phone. Cloud usage limits and Android
            background restrictions apply.
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button
            className="primary wide"
            disabled={
              busy ||
              connection.status !== 'ready' ||
              !connection.supported(editingJob ? 'cron.update' : 'cron.add')
            }
            type="submit"
          >
            {busy ? 'Saving…' : editingJob ? 'Save changes' : 'Create schedule'}
            <ArrowUpRight size={16} />
          </button>
        </form>
      </Sheet>
      <Sheet
        open={active && !!resultJob}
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
            {run.runAtMs && (
              <p>Started {new Date(run.runAtMs).toLocaleString()}</p>
            )}
            {run.ts && <p>Recorded {new Date(run.ts).toLocaleString()}</p>}
            {run.durationMs !== undefined && (
              <p>{(run.durationMs / 1000).toFixed(1)} seconds</p>
            )}
            {run.runId && (
              <details>
                <summary>Execution identifier</summary>
                <code>{run.runId}</code>
              </details>
            )}
            {run.sessionKey && (
              <button
                className="text-button"
                onClick={() => {
                  closeResults()
                  navigate(
                    routePath({
                      destination: 'assistant',
                      sessionKey: run.sessionKey,
                    }),
                  )
                }}
              >
                Open conversation
              </button>
            )}
            <p className="selectable">
              {run.summary || run.error || 'No text result was recorded.'}
            </p>
            {run.error && run.summary && run.error !== run.summary && (
              <p className="error" role="alert">
                {run.error}
              </p>
            )}
          </article>
        ))}
      </Sheet>
    </div>
  )
}
