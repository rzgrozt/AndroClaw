import { useState } from 'react'
import { Files, Puzzle, Search, Plug, Globe } from 'lucide-react'
import { useRoute } from '../../lib/router'
import { parseProductRoute, routePath } from '../../app/navigation/routes'
import { useResource } from '../../product/hooks'
import { PageHeader, Segmented } from '../../product/ui/Primitives'
import { PluginsPanel } from '../plugins/PluginsPanel'
import { SkillCatalog } from '../skills/SkillCatalog'
import { WorkspaceFiles } from './WorkspaceFiles'
import { IntegrationsPanel } from '../integrations/IntegrationsPanel'
import { BrowserPanel } from '../browser/BrowserPanel'
import { workspaceSections } from '../../app/navigation/routes'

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
        description="Files and capabilities for your assistant."
      />
      {(section === 'files' || section === 'skills') && (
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
                {agent.name || agent.identity?.name || agent.id}
              </option>
            )) || <option value="main">Main assistant</option>}
          </select>
        </label>
      )}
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
              section:
                workspaceSections.find((section) => section === value) ||
                'files',
              workspaceAgentId: agentId,
            }),
          )
        }}
        options={[
          { value: 'files', label: 'Files', icon: Files },
          { value: 'skills', label: 'Skills', icon: Puzzle },
          { value: 'plugins', label: 'Plugins', icon: Puzzle },
          { value: 'integrations', label: 'Connections', icon: Plug },
          { value: 'browser', label: 'Browser', icon: Globe },
        ]}
      />
      {(section === 'files' || section === 'skills') && (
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
      )}
      {section === 'files' ? (
        <WorkspaceFiles
          agentId={agentId}
          query={query}
          onNavigate={() => setQuery('')}
        />
      ) : section === 'skills' ? (
        <SkillCatalog agentId={agentId} query={query} />
      ) : section === 'plugins' ? (
        <PluginsPanel />
      ) : section === 'integrations' ? (
        <IntegrationsPanel />
      ) : (
        <BrowserPanel />
      )}
    </div>
  )
}
