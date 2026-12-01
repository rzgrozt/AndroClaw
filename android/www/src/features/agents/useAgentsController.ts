import { useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { useRoute } from '../../lib/router'
import { routePath } from '../../app/navigation/routes'
import { confirmAction } from '../../lib/confirmAction'
import {
  errorText,
  useGateway,
  useResource,
  type Model,
} from '../../product/hooks'
import { AssistantService } from '../assistant/assistant.service'
import { AgentsService, type AgentSummary } from './agents.service'

const service = new AgentsService(gateway)
const assistant = new AssistantService(gateway)
export function useAgentsController(onChanged: () => void) {
  const connection = useGateway()
  const { navigate } = useRoute()
  const [editor, setEditor] = useState<{ agent?: AgentSummary } | null>(null)
  const [name, setName] = useState('')
  const [model, setModel] = useState('')
  const [modelChanged, setModelChanged] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const models = useResource<{ models: Model[] }>('models.list', {}, 0, {
    enabled: !!editor,
  })
  function begin(agent?: AgentSummary) {
    setName(agent?.name || agent?.identity?.name || '')
    setModel(agent?.model?.primary || '')
    setModelChanged(false)
    setError('')
    setNotice('')
    setEditor({ agent })
  }
  async function close() {
    if (pending.current) return
    const changed =
      name !== (editor?.agent?.name || editor?.agent?.identity?.name || '') ||
      modelChanged
    if (
      changed &&
      !(await confirmAction({
        title: 'Discard assistant changes?',
        description: 'Your changes have not been saved.',
        confirmLabel: 'Discard changes',
        destructive: true,
      }))
    )
      return
    setEditor(null)
  }
  async function save() {
    if (pending.current || !editor || !name.trim()) return
    pending.current = true
    setBusy(true)
    setError('')
    let saved = false
    try {
      let agentId = editor.agent?.id
      const expectedModel = editor.agent
        ? modelChanged
          ? model
          : undefined
        : model || undefined
      if (agentId)
        await service.update(agentId, name, modelChanged ? model : undefined)
      else agentId = (await service.create(name, model)).agentId
      saved = true
      setEditor(null)
      setNotice('Saved to OpenClaw. Refreshing your assistants…')
      await service.waitForAgent(agentId, name, expectedModel)
      setNotice('Saved to OpenClaw.')
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      if (saved) onChanged()
      pending.current = false
      setBusy(false)
    }
  }
  async function start(agent: AgentSummary) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const session = await assistant.create(agent.id)
      navigate(routePath({ destination: 'assistant', sessionKey: session.key }))
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return {
    connection,
    editor,
    name,
    setName,
    model,
    changeModel: (value: string) => {
      setModel(value)
      setModelChanged(true)
    },
    busy,
    error,
    notice,
    models,
    begin,
    close,
    save,
    start,
  }
}
