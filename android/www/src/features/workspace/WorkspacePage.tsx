import { useState } from 'react'
import { Files, Puzzle, Search } from 'lucide-react'
import { useRoute } from '../../lib/router'
import { parseProductRoute, routePath } from '../../app/navigation/routes'
import { useResource } from '../../product/hooks'
import { PageHeader, Segmented } from '../../product/ui/Primitives'
import { SkillCatalog } from '../skills/SkillCatalog'
import { WorkspaceFiles } from './WorkspaceFiles'

export function WorkspacePage() {
  const { path, navigate } = useRoute()
  const route = parseProductRoute(path)
  const section = route.section || 'files'
  const agentId = route.workspaceAgentId || 'main'
  const [query, setQuery] = useState('')
  const agents = useResource<{
    agents: { id: string; name?: string; identity?: { name?: string } }[]
  }>('agents.list')
  return (
    <div className="page-content">
      <PageHeader
        title="Workspace"
        description="Explore the files, outputs, and skills available to your assistant."
      />
      <label>
        Assistant workspace
        <select
          aria-label="Workspace agent"
          value={agentId}
          onChange={(event) => {
            setQuery('')
            navigate(
              routePath({
                destination: 'workspace',
                section,
                workspaceAgentId: event.target.value,
              }),
            )
          }}
        >
          {agents.data?.agents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.identity?.name || agent.name || agent.id}
            </option>
          )) || <option value="main">Main assistant</option>}
        </select>
      </label>
      {agents.error && (
        <p className="error" role="alert">
          {agents.error}
        </p>
      )}
      <Segmented
        id="workspace-tabs"
        label="Workspace view"
        value={section}
        onChange={(value) => {
          setQuery('')
          navigate(
            routePath({
              destination: 'workspace',
              section: value === 'skills' ? 'skills' : 'files',
              workspaceAgentId: agentId,
            }),
          )
        }}
        options={[
          { value: 'files', label: 'Files', icon: Files },
          { value: 'skills', label: 'Skills', icon: Puzzle },
        ]}
      />
      <label className="search-field">
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          aria-label={`Search workspace ${section}`}
          placeholder={
            section === 'files'
              ? 'Search the files shown on this page'
              : 'Find a skill'
          }
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {section === 'files' ? (
        <WorkspaceFiles
          agentId={agentId}
          query={query}
          onNavigate={() => setQuery('')}
        />
      ) : (
        <SkillCatalog agentId={agentId} query={query} />
      )}
    </div>
  )
}
