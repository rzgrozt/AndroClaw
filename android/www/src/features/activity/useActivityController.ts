import { useEffect, useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { useRoute } from '../../lib/router'
import { parseProductRoute, routePath } from '../../app/navigation/routes'
import { confirmAction } from '../../lib/confirmAction'
import { useResource, useGateway, errorText } from '../../product/hooks'
import { ActivityService, type Job, type Run } from './activity.service'
import { buildSchedule, draftFromSchedule, newScheduleDraft } from './schedule'
interface ActivityRow {
  id: string
  title: string
  detail: string
  at: number
}
const activityService = new ActivityService(gateway)

export function useActivityController() {
  const { path, navigate } = useRoute()
  const connection = useGateway()
  const target = parseProductRoute(path)
  const targetJob = target.jobId || ''
  const [revision, setRevision] = useState(0)
  const schedules = useResource<{ jobs: Job[] }>(
    'cron.list',
    { includeDisabled: true },
    revision,
  )
  const [events, setEvents] = useState<ActivityRow[]>([])
  const [tab, setTab] = useState('schedules')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [timing, setTiming] = useState(newScheduleDraft)
  const [editingJob, setEditingJob] = useState<Job | null>(null)
  const recent = useResource<{ entries: Run[] }>(
    'cron.runs',
    { scope: 'all', limit: 10 },
    revision,
  )
  const [busy, setBusy] = useState(false)
  const [runs, setRuns] = useState<Run[]>([])
  const [resultJob, setResultJob] = useState<{
    id: string
    name: string
  } | null>(null)
  const [runsPending, setRunsPending] = useState(false)
  const resultGeneration = useRef(0)
  const actionPending = useRef(false)
  useEffect(() => {
    if (!targetJob || connection.status !== 'ready') return
    let current = true
    const generation = ++resultGeneration.current
    void activityService
      .runs(targetJob)
      .then((result) => {
        if (current && generation === resultGeneration.current) {
          setResultJob({ id: targetJob, name: 'Scheduled task' })
          setRuns(result.entries || [])
          setRunsPending(false)
        }
      })
      .catch((e) => {
        if (current) setError(errorText(e))
      })
    return () => {
      current = false
    }
  }, [targetJob, connection, connection.status, connection.epoch])
  useEffect(
    () =>
      gateway.on((event) => {
        if (
          event.event === 'androclaw.reconnected' ||
          event.event === 'androclaw.gap'
        ) {
          setRevision((value) => value + 1)
          return
        }
        if (
          !['agent', 'cron', 'chat', 'exec.approval.requested'].includes(
            event.event,
          )
        )
          return
        const payload = event.payload as
          | {
              data?: { name?: string; phase?: string }
              runId?: string
              sessionKey?: string
              stream?: string
              state?: string
              action?: string
              id?: string
            }
          | undefined
        const detail =
          payload?.data?.phase ||
          payload?.state ||
          payload?.action ||
          'Event received'
        const id = `${event.event}:${payload?.runId || payload?.id || payload?.sessionKey || crypto.randomUUID()}:${payload?.stream || ''}:${payload?.data?.name || ''}`
        setEvents((previous) => {
          const existing = previous.find((item) => item.id === id)
          if (existing?.detail === detail) return previous
          return [
            {
              id,
              title:
                event.event === 'agent'
                  ? payload?.data?.name || payload?.stream || 'Agent activity'
                  : event.event === 'cron'
                    ? 'Scheduled task'
                    : event.event === 'chat'
                      ? 'Conversation'
                      : 'Approval requested',
              detail,
              at: Date.now(),
            },
            ...previous.filter((item) => item.id !== id),
          ].slice(0, 100)
        })
        if (event.event === 'cron') setRevision((value) => value + 1)
      }),
    [],
  )
  async function act(action: () => Promise<unknown>) {
    if (actionPending.current) return false
    actionPending.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      setRevision((value) => value + 1)
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    } finally {
      actionPending.current = false
      setBusy(false)
    }
  }
  function beginCreate() {
    setEditingJob(null)
    setName('')
    setMessage('')
    setTiming(newScheduleDraft())
    setError('')
    setCreating(true)
  }
  function beginEdit(job: Job) {
    setEditingJob(job)
    setName(job.name)
    setMessage(
      job.payload?.kind === 'agentTurn' ? job.payload.message || '' : '',
    )
    setTiming(draftFromSchedule(job.schedule))
    setError('')
    setCreating(true)
  }
  async function closeEditor() {
    if (actionPending.current) return
    const changed = editingJob
      ? name !== editingJob.name ||
        message !==
          (editingJob.payload?.kind === 'agentTurn'
            ? editingJob.payload.message || ''
            : '') ||
        JSON.stringify(timing) !==
          JSON.stringify(draftFromSchedule(editingJob.schedule))
      : !!name.trim() || !!message.trim() || !!timing.once
    if (
      changed &&
      !(await confirmAction({
        title: 'Discard schedule changes?',
        description: 'These changes have not been saved to OpenClaw.',
        confirmLabel: 'Discard changes',
        destructive: true,
      }))
    )
      return
    setCreating(false)
  }
  async function create() {
    if (busy || !name.trim() || (!editingJob && !message.trim())) return
    try {
      const unchangedTiming =
        editingJob &&
        JSON.stringify(timing) ===
          JSON.stringify(draftFromSchedule(editingJob.schedule))
      const schedule =
        editingJob && unchangedTiming
          ? editingJob.schedule
          : buildSchedule(timing)
      const updateMessage =
        editingJob?.payload?.kind === 'agentTurn' &&
        typeof editingJob.payload.message === 'string'
      if (updateMessage && !message.trim())
        throw new Error('Enter instructions for this task.')
      const saved = await act(() =>
        editingJob
          ? activityService.update(
              editingJob,
              name,
              updateMessage ? message : undefined,
              schedule,
            )
          : activityService.create(name, message, schedule),
      )
      if (saved) {
        setCreating(false)
        setName('')
        setMessage('')
        setEditingJob(null)
      }
    } catch (cause) {
      setError(errorText(cause))
    }
  }
  async function showResults(job: Pick<Job, 'id' | 'name'>) {
    const generation = ++resultGeneration.current
    setResultJob({ id: job.id, name: job.name })
    setRuns([])
    setRunsPending(true)
    setError('')
    try {
      const result = await activityService.runs(job.id)
      if (generation === resultGeneration.current) setRuns(result.entries || [])
    } catch (e) {
      if (generation === resultGeneration.current) setError(errorText(e))
    } finally {
      if (generation === resultGeneration.current) setRunsPending(false)
    }
  }
  async function removeJob(job: Job) {
    if (
      await confirmAction({
        title: 'Delete this schedule?',
        description: `“${job.name}” will stop running and be removed from OpenClaw.`,
        confirmLabel: 'Delete schedule',
        destructive: true,
      })
    )
      await act(() => activityService.remove(job.id))
  }
  return {
    connection,
    targetApproval: target.approvalId,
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
    toggle: (job: Job) => act(() => activityService.toggle(job)),
    runNow: (job: Job) => act(() => activityService.run(job.id)),
    closeResults: () => {
      resultGeneration.current++
      setResultJob(null)
      setRunsPending(false)
      if (targetJob)
        navigate(
          routePath({ destination: 'activity', approvalId: target.approvalId }),
        )
    },
  }
}
