import {
  buildSchedule,
  scheduleLabel,
  weekdays,
  type Repeat,
  type ScheduleDraft,
} from './schedule'

export function ScheduleFields({
  value,
  onChange,
  disabled,
}: {
  value: ScheduleDraft
  onChange(value: ScheduleDraft): void
  disabled: boolean
}) {
  function patch(change: Partial<ScheduleDraft>) {
    onChange({ ...value, ...change })
  }
  let summary = ''
  try {
    summary = scheduleLabel(buildSchedule(value))
  } catch {
    /* Show validation on submission; retain incomplete input. */
  }
  return (
    <fieldset className="schedule-fields" disabled={disabled}>
      <legend>Timing</legend>
      <label>
        Repeat
        <select
          aria-label="Repeat"
          value={value.repeat}
          onChange={(event) => patch({ repeat: event.target.value as Repeat })}
        >
          <option value="once">Just once</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="weekdays">Selected weekdays</option>
          <option value="monthly">Monthly</option>
          <option value="interval">At an interval</option>
          <option value="cron">Advanced cron</option>
        </select>
      </label>
      {value.repeat === 'once' ? (
        <label>
          When · device local time
          <input
            type="datetime-local"
            value={value.once}
            required
            onChange={(event) => patch({ once: event.target.value })}
          />
        </label>
      ) : value.repeat === 'interval' ? (
        <div className="form-grid">
          <label>
            Every
            <input
              type="number"
              min="1"
              max="100000"
              step="1"
              required
              value={value.interval}
              onChange={(event) =>
                patch({ interval: Number(event.target.value) })
              }
            />
          </label>
          <label>
            Unit
            <select
              aria-label="Unit"
              value={value.intervalUnit}
              onChange={(event) =>
                patch({
                  intervalUnit:
                    event.target.value === 'hours' ? 'hours' : 'minutes',
                })
              }
            >
              <option value="minutes">Minutes</option>
              <option value="hours">Hours</option>
            </select>
          </label>
        </div>
      ) : (
        <>
          {value.repeat === 'cron' ? (
            <label>
              Cron expression
              <input
                aria-label="Cron expression"
                value={value.expression}
                maxLength={200}
                required
                onChange={(event) => patch({ expression: event.target.value })}
                placeholder="0 9 * * 1-5"
              />
              <small>
                Minute · hour · day · month · weekday. OpenClaw validates the
                expression when saved.
              </small>
            </label>
          ) : (
            <label>
              Time
              <input
                type="time"
                value={value.clock}
                required
                onChange={(event) => patch({ clock: event.target.value })}
              />
            </label>
          )}
          {(value.repeat === 'weekly' || value.repeat === 'weekdays') && (
            <fieldset className="weekday-options">
              <legend>Days</legend>
              {weekdays.map((day, index) => (
                <label key={day}>
                  <input
                    type="checkbox"
                    checked={value.weekdays.includes(index)}
                    onChange={(event) =>
                      patch({
                        weekdays:
                          value.repeat === 'weekly'
                            ? event.target.checked
                              ? [index]
                              : []
                            : event.target.checked
                              ? [...value.weekdays, index]
                              : value.weekdays.filter(
                                  (selected) => selected !== index,
                                ),
                      })
                    }
                  />
                  {day}
                </label>
              ))}
            </fieldset>
          )}
          {value.repeat === 'monthly' && (
            <label>
              Day of month
              <input
                type="number"
                min="1"
                max="31"
                step="1"
                required
                value={value.monthDay}
                onChange={(event) =>
                  patch({ monthDay: Number(event.target.value) })
                }
              />
              <small>Months without this day are skipped.</small>
            </label>
          )}
          <label>
            Timezone
            <input
              aria-label="Timezone"
              value={value.timezone}
              maxLength={100}
              required
              onChange={(event) => patch({ timezone: event.target.value })}
              placeholder="Europe/Istanbul"
            />
            <small>
              Recurring times follow this timezone’s daylight-saving rules.
            </small>
          </label>
        </>
      )}
      {summary && (
        <p className="notice" role="status">
          {summary}
        </p>
      )}
      <p className="fine-print">
        The next execution comes from OpenClaw after saving. Cron runs may be
        staggered by the engine; this preview is the requested cadence.
      </p>
    </fieldset>
  )
}
