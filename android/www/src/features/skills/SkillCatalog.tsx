import { useState } from 'react'
import { Puzzle, Search, ChevronDown, Download } from 'lucide-react'
import { EmptyState, Switch } from '../../product/ui/Primitives'
import { useSkillsController } from './useSkillsController'

export function SkillCatalog({
  agentId,
  query,
}: {
  agentId: string
  query?: string
}) {
  const [search, setSearch] = useState('')
  const {
    connection,
    resource,
    operation,
    canUpdate,
    canInstall,
    toggle,
    install,
    retry,
  } = useSkillsController(agentId)
  const { busy, error, notice } = operation
  const filter = (query ?? search).toLowerCase()
  const skills =
    resource.data?.skills?.filter((skill) =>
      `${skill.name} ${skill.description || ''}`.toLowerCase().includes(filter),
    ) || []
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
          <button className="text-button" disabled={busy} onClick={retry}>
            Retry loading skills
          </button>
        )}
      {busy && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          {operation.label}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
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
              {skill.platformIncompatible
                ? 'Different platform'
                : skill.blockedByAllowlist || skill.blockedByAgentFilter
                  ? 'Restricted'
                  : skill.disabled
                    ? 'Disabled'
                    : skill.eligible
                      ? 'Available'
                      : 'Needs setup'}
            </span>
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <p>{skill.description || 'No description supplied by this skill.'}</p>
          {skill.source && (
            <p className="fine-print">
              Source: {skill.bundled ? 'Bundled with OpenClaw' : skill.source}
            </p>
          )}
          {(skill.blockedByAllowlist || skill.blockedByAgentFilter) && (
            <p className="fine-print">
              Restricted by the engine’s skill policy for this assistant.
            </p>
          )}

          {skill.missing &&
            Object.entries(skill.missing)
              .filter(([, values]) => values?.length)
              .map(([kind, values]) => (
                <p className="fine-print" key={kind}>
                  {(
                    {
                      bins: 'Missing programs',
                      anyBins: 'Missing alternative programs',
                      env: 'Required environment settings',
                      config: 'Required configuration',
                      os: 'Required platform',
                    } as Record<string, string>
                  )[kind] || kind}
                  : {values?.join(', ')}
                </p>
              ))}
          {canInstall &&
            !skill.platformIncompatible &&
            !skill.blockedByAllowlist &&
            !skill.blockedByAgentFilter &&
            !!(
              (skill.missing?.bins?.length || 0) +
              (skill.missing?.anyBins?.length || 0)
            ) &&
            skill.install?.map((installer) => (
              <button
                className="text-button"
                key={installer.id}
                disabled={busy || resource.refreshing}
                onClick={() => void install(skill, installer)}
              >
                <Download size={15} />
                <span>
                  {installer.label || 'Install declared dependencies'}
                </span>
              </button>
            ))}
          <button
            className="text-button"
            disabled={
              busy ||
              resource.pending ||
              resource.refreshing ||
              connection.status !== 'ready'
            }
            onClick={retry}
          >
            Refresh availability
          </button>
          {canUpdate && skill.skillKey && (
            <div className="skill-preference">
              <span>
                <b>Use this skill</b>
                <small>
                  This preference applies across assistants. Dependencies still
                  need to be available. Workspace restrictions still apply.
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
