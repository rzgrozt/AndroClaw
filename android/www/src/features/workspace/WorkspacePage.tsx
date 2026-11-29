import { useRef, useState } from 'react'
import { Files, FileText, Puzzle, Search, Download } from 'lucide-react'
import { gateway } from '../../lib/gateway'
import { native } from '../../lib/native'
import { useRoute } from '../../lib/router'
import { parseProductRoute, routePath } from '../../app/navigation/routes'
import { useResource, errorText } from '../../product/hooks'
import { PageHeader, EmptyState, Segmented } from '../../product/ui/Primitives'
import { Sheet } from '../../product/ui/Sheet'
import { WorkspaceService, type WorkspaceFile } from './workspace.service'
import { SkillCatalog } from '../skills/SkillCatalog'

const workspaceService = new WorkspaceService(gateway)

export function WorkspacePage() {
  const { path, navigate } = useRoute()
  const section = parseProductRoute(path).section || 'files'
  const [agentId, setAgentId] = useState('main')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [content, setContent] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(0)
  const agents = useResource<{
    agents: { id: string; name?: string; identity?: { name?: string } }[]
  }>('agents.list')
  const files = useResource<{ files: WorkspaceFile[] }>(
    'agents.files.list',
    { agentId },
    0,
    { enabled: section === 'files' },
  )
  const filteredFiles = files.data?.files.filter((file) =>
    file.name.toLowerCase().includes(query.toLowerCase()),
  )
  async function open(file: WorkspaceFile) {
    const generation = ++request.current
    setSelected(file.name)
    setContent('')
    setPending(true)
    setError('')
    try {
      const result = await workspaceService.file(agentId, file.name)
      if (request.current === generation) setContent(result.file.content || '')
    } catch (cause) {
      if (request.current === generation) setError(errorText(cause))
    } finally {
      if (request.current === generation) setPending(false)
    }
  }
  return (
    <div className="page-content">
      <PageHeader
        eyebrow="YOUR ASSISTANT’S RESOURCES"
        title="Workspace"
        description="Explore the files and skills available to your assistant."
      />
      <label>
        Assistant workspace
        <select
          aria-label="Workspace agent"
          value={agentId}
          disabled={!!selected}
          onChange={(event) => {
            request.current++
            setAgentId(event.target.value)
            setQuery('')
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
            section === 'files' ? 'Find an assistant file' : 'Find a skill'
          }
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {section === 'files' ? (
        <section>
          <div className="section-heading">
            <div>
              <h2>Assistant files</h2>
              <p>
                Canonical files exposed by OpenClaw. Personalize them in Mind.
              </p>
            </div>
          </div>
          {files.pending && (
            <p className="inline-status" role="status">
              <span className="spinner" />
              Loading files…
            </p>
          )}
          {files.error && (
            <p className="error" role="alert">
              {files.error}
            </p>
          )}
          {!files.pending && !files.error && !filteredFiles?.length && (
            <EmptyState icon={Files} title="No matching files">
              Try a different search or assistant workspace.
            </EmptyState>
          )}
          <div className="settings-list surface-panel">
            {filteredFiles?.map((file) => (
              <button
                className="setting-row"
                key={file.name}
                disabled={file.missing}
                onClick={() => void open(file)}
              >
                <FileText size={20} aria-hidden="true" />
                <span className="setting-copy">
                  <b>{file.name}</b>
                  <small>
                    {file.missing
                      ? 'Not created yet'
                      : file.size !== undefined
                        ? `${Math.ceil(file.size / 1024)} KB`
                        : 'Open file'}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <SkillCatalog agentId={agentId} query={query} />
      )}
      <Sheet
        open={!!selected}
        onClose={() => {
          request.current++
          setSelected('')
          setPending(false)
        }}
        title={selected || 'Assistant file'}
        description="Read from the selected assistant’s canonical workspace."
      >
        {pending ? (
          <p className="inline-status" role="status">
            <span className="spinner" />
            Opening file…
          </p>
        ) : error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : (
          <>
            <pre className="workspace-file-content">
              {content || 'This file is empty.'}
            </pre>
            <button
              className="secondary"
              onClick={() =>
                void native('share', {
                  text: `# ${selected}\n\n${content}`,
                }).catch((cause) => setError(errorText(cause)))
              }
            >
              <Download size={16} />
              Export text
            </button>
          </>
        )}
      </Sheet>
    </div>
  )
}
