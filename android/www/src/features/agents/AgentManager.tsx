import { Bot, Plus, Pencil, MessageCircle, FolderOpen } from 'lucide-react'
import { usePageActive } from '../../app/lifecycle/PageActivity'
import { useRoute } from '../../lib/router'
import { routePath } from '../../app/navigation/routes'
import { Sheet } from '../../product/ui/Sheet'
import { EmptyState } from '../../product/ui/Primitives'
import { ModelPicker } from '../assistant/ModelPicker'
import type { AgentSummary } from './agents.service'
import { useAgentsController } from './useAgentsController'

export function AgentManager({
  agents,
  pending,
  error,
  onSelect,
  onChanged,
}: {
  agents: AgentSummary[]
  pending: boolean
  error?: string
  onSelect(agentId: string): void
  onChanged(): void
}) {
  const active = usePageActive()
  const { navigate } = useRoute()
  const controller = useAgentsController(onChanged)
  const {
    connection,
    editor,
    name,
    setName,
    model,
    changeModel,
    busy,
    models,
    begin,
    close,
    save,
    start,
  } = controller
  return (
    <section className="agent-manager">
      <div className="section-heading">
        <div>
          <h2>Your assistants</h2>
          <p>
            Specialized assistants have their own workspace, identity and model
            settings.
          </p>
        </div>
        <button
          className="text-button"
          disabled={
            busy ||
            connection.status !== 'ready' ||
            !connection.supported('agents.create')
          }
          onClick={() => begin()}
        >
          <Plus size={16} />
          New assistant
        </button>
      </div>
      {pending && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          Reading assistants…
        </p>
      )}
      {(error || controller.error) && !editor && (
        <p className="error" role="alert">
          {error || controller.error}
        </p>
      )}
      {controller.notice && (
        <p className="notice" role="status">
          {controller.notice}
        </p>
      )}
      {!pending && !error && !agents.length && (
        <EmptyState icon={Bot} title="No assistants returned">
          Reconnect or create an assistant if your engine supports it.
        </EmptyState>
      )}
      {agents.map((agent) => (
        <article
          className="surface-panel agent-card"
          key={agent.id}
          data-agent-id={agent.id}
        >
          <div className="section-heading">
            <h3>
              <span aria-hidden="true">{agent.identity?.emoji}</span>{' '}
              <span className="agent-name">
                {agent.name || agent.identity?.name || agent.id}
              </span>
            </h3>
            {agent.status && (
              <span className="tag warning">Needs attention</span>
            )}
          </div>
          {agent.identity?.theme && <p>{agent.identity.theme}</p>}
          <p className="fine-print">
            {agent.model?.primary || 'Uses the engine’s default model'}
          </p>
          {agent.defaultPermissionMode && (
            <p className="fine-print">
              Permission default: {agent.defaultPermissionMode}. New AndroClaw
              conversations require command approvals.
            </p>
          )}
          <div className="button-row">
            <button
              className="text-button"
              disabled={
                busy ||
                connection.status !== 'ready' ||
                !connection.supported('sessions.create')
              }
              onClick={() => void start(agent)}
            >
              <MessageCircle size={15} />
              Start conversation
            </button>
            <button
              className="text-button"
              disabled={busy}
              onClick={() => onSelect(agent.id)}
            >
              Memory & identity
            </button>
            <button
              className="text-button"
              onClick={() =>
                navigate(
                  routePath({
                    destination: 'workspace',
                    section: 'files',
                    workspaceAgentId: agent.id,
                  }),
                )
              }
            >
              <FolderOpen size={15} />
              Workspace
            </button>
            <button
              className="text-button"
              disabled={
                busy ||
                connection.status !== 'ready' ||
                !connection.supported('agents.update')
              }
              onClick={() => begin(agent)}
            >
              <Pencil size={15} />
              Configure
            </button>
          </div>
          <details>
            <summary>Assistant details</summary>
            <p className="fine-print selectable">ID: {agent.id}</p>
            {agent.workspace && (
              <p className="fine-print selectable">
                Workspace: {agent.workspace}
              </p>
            )}
            {!!agent.model?.fallbacks?.length && (
              <p className="fine-print">
                Fallback models: {agent.model.fallbacks.join(', ')}
              </p>
            )}
          </details>
        </article>
      ))}
      <Sheet
        open={active && !!editor}
        onClose={() => void close()}
        title={editor?.agent ? 'Configure assistant' : 'New assistant'}
        description="Memory and instructions remain canonical workspace files. Configure those from Memory & identity."
      >
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <label>
            Name
            <input
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={busy}
            />
          </label>
          <p className="fine-print">
            Model for future turns using this assistant. Existing conversations
            can keep their own model override.
          </p>
          <ModelPicker
            label="Assistant model"
            description="Use the engine default or select a configured model. Provider verification is managed in Settings."
            value={model}
            onChange={changeModel}
            models={models.data?.models || []}
            disabled={busy || models.pending}
            pending={models.pending}
            error={models.error}
          />
          {!editor?.agent && (
            <p className="fine-print">
              OpenClaw creates the workspace. Provider access follows your
              existing OpenClaw configuration.
            </p>
          )}
          {controller.error && (
            <p className="error" role="alert">
              {controller.error}
            </p>
          )}
          <button
            className="primary wide"
            type="submit"
            disabled={
              busy ||
              !name.trim() ||
              connection.status !== 'ready' ||
              !connection.supported(
                editor?.agent ? 'agents.update' : 'agents.create',
              )
            }
          >
            {busy
              ? 'Saving…'
              : editor?.agent
                ? 'Save assistant'
                : 'Create assistant'}
          </button>
        </form>
      </Sheet>
    </section>
  )
}
