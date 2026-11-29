import type { Schedule } from './activity.service'

export type Repeat =
  | 'once'
  | 'daily'
  | 'weekly'
  | 'weekdays'
  | 'monthly'
  | 'interval'
  | 'cron'
export interface ScheduleDraft {
  repeat: Repeat
  once: string
  clock: string
  timezone: string
  weekdays: number[]
  monthDay: number
  interval: number
  intervalUnit: 'minutes' | 'hours'
  expression: string
}
export const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function newScheduleDraft(): ScheduleDraft {
  return {
    repeat: 'once',
    once: '',
    clock: '09:00',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    weekdays: [1],
    monthDay: 1,
    interval: 1,
    intervalUnit: 'hours',
    expression: '0 9 * * 1-5',
  }
}

export function buildSchedule(
  draft: ScheduleDraft,
  now = Date.now(),
): Schedule {
  if (draft.repeat === 'once') {
    const date = new Date(draft.once)
    if (!Number.isFinite(date.getTime()))
      throw new Error('Choose a valid future local date and time.')
    // Reject local DST gaps instead of silently shifting a requested wall-clock time.
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16)
    if (
      !draft.once ||
      !Number.isFinite(date.getTime()) ||
      local !== draft.once ||
      date.getTime() <= now
    )
      throw new Error('Choose a valid future local date and time.')
    return { kind: 'at', at: date.toISOString() }
  }
  if (draft.repeat === 'interval') {
    if (
      !Number.isInteger(draft.interval) ||
      draft.interval < 1 ||
      draft.interval > 100_000
    )
      throw new Error('Choose a whole interval between 1 and 100,000.')
    return {
      kind: 'every',
      everyMs:
        draft.interval * (draft.intervalUnit === 'hours' ? 3_600_000 : 60_000),
    }
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone: draft.timezone }).format()
  } catch {
    throw new Error('Enter a valid timezone, such as Europe/Istanbul or UTC.')
  }
  if (draft.repeat === 'cron') {
    const expr = draft.expression.trim()
    if (expr.length > 200 || expr.split(/\s+/).length !== 5)
      throw new Error(
        'Use a five-field cron expression: minute hour day month weekday.',
      )
    return { kind: 'cron', expr, tz: draft.timezone }
  }
  const clock = draft.clock.match(/^(\d{2}):(\d{2})$/)
  if (!clock || Number(clock[1]) > 23 || Number(clock[2]) > 59)
    throw new Error('Choose a valid time.')
  const selected = [...new Set(draft.weekdays)]
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort()
  if (
    (draft.repeat === 'weekly' || draft.repeat === 'weekdays') &&
    !selected.length
  )
    throw new Error('Select at least one weekday.')
  if (
    draft.repeat === 'monthly' &&
    (!Number.isInteger(draft.monthDay) ||
      draft.monthDay < 1 ||
      draft.monthDay > 31)
  )
    throw new Error('Choose a day between 1 and 31.')
  return {
    kind: 'cron',
    expr: `${Number(clock[2])} ${Number(clock[1])} ${draft.repeat === 'monthly' ? draft.monthDay : '*'} * ${draft.repeat === 'weekly' || draft.repeat === 'weekdays' ? selected.join(',') : '*'}`,
    tz: draft.timezone,
  }
}

export function draftFromSchedule(schedule: Schedule): ScheduleDraft {
  const draft = newScheduleDraft()
  if (schedule.kind === 'at' && schedule.at) {
    const date = new Date(schedule.at)
    if (Number.isFinite(date.getTime()))
      draft.once = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16)
    return draft
  }
  if (schedule.kind === 'every')
    return {
      ...draft,
      repeat: 'interval',
      interval: (schedule.everyMs || 60_000) / 60_000,
      intervalUnit: 'minutes',
    }
  return {
    ...draft,
    repeat: 'cron',
    expression: schedule.expr || '',
    timezone: schedule.tz || draft.timezone,
  }
}

export function scheduleLabel(schedule: Schedule): string {
  if (schedule.kind === 'every')
    return `Every ${(schedule.everyMs || 0) / 60_000} minutes`
  if (schedule.kind === 'at' && schedule.at)
    return `Once · ${new Date(schedule.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`
  const parts = schedule.expr?.match(
    /^(\d+) (\d+) (\*|\d+) \* (\*|[0-6](?:,[0-6])*)$/,
  )
  if (parts) {
    const time = `${parts[2].padStart(2, '0')}:${parts[1].padStart(2, '0')}`
    const repeat =
      parts[3] !== '*'
        ? `Monthly on day ${parts[3]}`
        : parts[4] === '*'
          ? 'Daily'
          : parts[4]
              .split(',')
              .map((day) => weekdays[Number(day)])
              .join(', ')
    return `${repeat} at ${time} · ${schedule.tz || 'engine timezone'}`
  }
  return `${schedule.expr || schedule.kind}${schedule.tz ? ` · ${schedule.tz}` : ''}`
}
