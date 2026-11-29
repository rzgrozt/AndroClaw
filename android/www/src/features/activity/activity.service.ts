import type { GatewayClient } from '../../services/gateway/contracts'

export interface Schedule {
  kind: string
  expr?: string
  everyMs?: number
  at?: string
  tz?: string
  anchorMs?: number
  staggerMs?: number
}
export interface Job {
  id: string
  name: string
  description?: string
  enabled: boolean
  schedule: Schedule
  configRevision?: string
  payload?: { kind: string; message?: string }
  nextRunAtMs?: number
  state?: {
    nextRunAtMs?: number
    runningAtMs?: number
    lastRunStatus?: string
    lastStatus?: string
    lastError?: string
  }
}
export interface Run {
  ts?: number
  status?: string
  summary?: string
  error?: string
  jobId?: string
  jobName?: string
  sessionKey?: string
  runAtMs?: number
  durationMs?: number
  runId?: string
}

/** Existing canonical scheduler APIs; the frontend owns no task scheduler. */
export class ActivityService {
  private client: GatewayClient
  constructor(client: GatewayClient) {
    this.client = client
  }
  runs(id: string) {
    return this.client.request<{ entries?: Run[] }>('cron.runs', {
      id,
      limit: 20,
    })
  }
  create(name: string, message: string, schedule: Schedule) {
    return this.client.request('cron.add', {
      name: name.trim(),
      enabled: true,
      schedule,
      sessionTarget: 'isolated',
      wakeMode: 'now',
      payload: { kind: 'agentTurn', message: message.trim() },
      delivery: { mode: 'none' },
    })
  }
  toggle(job: Job) {
    return this.client.request('cron.update', {
      id: job.id,
      patch: { enabled: !job.enabled },
    })
  }
  update(
    job: Job,
    name: string,
    message: string | undefined,
    schedule: Schedule,
  ) {
    return this.client.request('cron.update', {
      id: job.id,
      ...(job.configRevision
        ? { expectedConfigRevision: job.configRevision }
        : {}),
      patch: {
        name: name.trim(),
        schedule,
        ...(message === undefined
          ? {}
          : { payload: { kind: 'agentTurn', message: message.trim() } }),
      },
    })
  }
  run(id: string) {
    return this.client.request('cron.run', { id, mode: 'force' })
  }
  remove(id: string) {
    return this.client.request('cron.remove', { id })
  }
}
