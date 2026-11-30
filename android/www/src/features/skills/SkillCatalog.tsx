import { useEffect, useRef, useState } from 'react'
import { Puzzle, Search, ChevronDown } from 'lucide-react'
import { gateway } from '../../lib/gateway'
import { useGateway, useResource, errorText } from '../../product/hooks'
import { EmptyState, Switch } from '../../product/ui/Primitives'
import {
  setSkillEnabled,
  waitForSkillPreference,
  type Skill,
} from './skills.service'
import { usePageActive } from '../../app/lifecycle/PageActivity'

export function SkillCatalog({
  agentId,
  query,
}: {
  agentId: string
  query?: string
}) {
  const [search, setSearch] = useState('')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const connection = useGateway()
  const active = usePageActive()
  const mutation = useRef<AbortController | null>(null)
  useEffect(
    () => () => mutation.current?.abort(),
    [agentId, active, connection.epoch],
  )
  const resource = useResource<{ skills?: Skill[] }>(
    'skills.status',
    { agentId },
    revision,
  )
  const filter = (query ?? search).toLowerCase()
  const skills =
    resource.data?.skills?.filter((skill) =>
      `${skill.name} ${skill.description || ''}`.toLowerCase().includes(filter),
    ) || []
  const canUpdate =
    connection.status === 'ready' && connection.supported('skills.update')
  async function toggle(skill: Skill) {
    if (!skill.skillKey || !canUpdate || pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    const controller = new AbortController()
    mutation.current = controller
    try {
      const enabled = !!skill.disabled
      await setSkillEnabled(gateway, skill.skillKey, enabled)
      await waitForSkillPreference(
        gateway,
        agentId,
        skill.skillKey,
        enabled,
        controller.signal,
      )
      if (controller.signal.aborted) return
      setRevision((value) => value + 1)
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorText(cause))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <section className="skill-catalog">
      <div className="section-heading">
        <div>
          <h2>Installed skills</h2>
          <p>Availability reported by your assistant’s runtime.</p>
        </div>
      </div>
      {query === undefined && (
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search installed skills"
            placeholder="Find a skill"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      )}
      {resource.pending && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          Loading skills…
        </p>
      )}
      {(resource.error || error) && (
        <p className="error" role="alert">
          {error || resource.error}
        </p>
      )}
      {(resource.status === 'error' || error) &&
        connection.status === 'ready' && (
          <button
            className="text-button"
            disabled={busy}
            onClick={() => {
              setError('')
              setRevision((value) => value + 1)
            }}
          >
            Retry loading skills
          </button>
        )}
      {busy && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          Updating skill preference…
        </p>
      )}
      {resource.refreshing && (
        <p className="fine-print" role="status">
          Refreshing skill availability…
        </p>
      )}
      {!resource.pending && !resource.error && !skills.length && (
        <EmptyState
          icon={Puzzle}
          title={filter ? 'No matching skills' : 'No installed skills'}
        >
          Try another search or check your runtime’s installed capabilities.
        </EmptyState>
      )}
      {skills.map((skill) => (
        <details
          className="skill-card surface-panel"
          key={skill.skillKey || skill.name}
        >
          <summary>
            <h3>{skill.name}</h3>
            <span
              className={`tag ${skill.disabled || !skill.eligible ? 'quiet' : ''}`}
            >
              {skill.disabled
                ? 'Disabled'
                : skill.eligible
                  ? 'Available'
                  : 'Needs setup'}
            </span>
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <p>{skill.description || 'No description supplied by this skill.'}</p>
          {skill.missing &&
            Object.entries(skill.missing)
              .filter(([, values]) => values?.length)
              .map(([kind, values]) => (
                <p className="fine-print" key={kind}>
                  {(
                    {
                      bins: 'Missing programs',
                      env: 'Required environment settings',
                      config: 'Required configuration',
                      os: 'Required platform',
                    } as Record<string, string>
                  )[kind] || kind}
                  : {values?.join(', ')}
                </p>
              ))}
          {canUpdate && skill.skillKey && (
            <div className="skill-preference">
              <span>
                <b>Use this skill</b>
                <small>
                  This preference applies across assistants. Dependencies still
                  need to be available.
                </small>
              </span>
              <Switch
                label={`Enable skill ${skill.name}`}
                checked={!skill.disabled}
                disabled={busy || resource.refreshing}
                onChange={() => void toggle(skill)}
              />
            </div>
          )}
        </details>
      ))}
    </section>
  )
}
