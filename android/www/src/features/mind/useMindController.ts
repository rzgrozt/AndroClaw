import { useDeferredValue, useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { confirmAction } from '../../lib/confirmAction'
import { useResource, errorText } from '../../product/hooks'
import {
  WorkspaceService,
  type WorkspaceFile,
} from '../workspace/workspace.service'
interface Agent {
  id: string
  name?: string
  identity?: { name?: string }
}
const workspaceService = new WorkspaceService(gateway)

export function useMindController() {
  const [agentId, setAgentId] = useState('main')
  const ownerRef = useRef(agentId)
  ownerRef.current = agentId
  const fileGeneration = useRef(0)
  const [revision, setRevision] = useState(0)
  const [tab, setTab] = useState('files')
  const [selected, setSelected] = useState('')
  const [content, setContent] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [filePending, setFilePending] = useState(false)
  const [readFailed, setReadFailed] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [skillQuery, setSkillQuery] = useState('')
  const deferredSkillQuery = useDeferredValue(skillQuery)
  const [results, setResults] = useState<
    { path?: string; snippet?: string; text?: string; startLine?: number }[]
  >([])
  const agents = useResource<{ agents: Agent[] }>('agents.list', {}, revision)
  const files = useResource<{ files: WorkspaceFile[] }>(
    'agents.files.list',
    { agentId },
    revision,
    { enabled: tab === 'files' },
  )
  const skills = useResource<{
    skills?: {
      name: string
      description?: string
      disabled?: boolean
      eligible?: boolean
      skillKey?: string
    }[]
  }>('skills.status', { agentId }, revision, { enabled: tab === 'skills' })
  async function discardChanges() {
    return (
      !dirty ||
      (await confirmAction({
        title: 'Discard unsaved changes?',
        description: 'Your edits to this workspace file have not been saved.',
        confirmLabel: 'Discard edits',
        destructive: true,
      }))
    )
  }
  async function openFile(name: string) {
    if (busy || !(await discardChanges())) return
    const owner = agentId
    const generation = ++fileGeneration.current
    setSelected(name)
    setContent('')
    setDirty(false)
    setBusy(true)
    setFilePending(true)
    setReadFailed(false)
    setError('')
    setNotice('')
    try {
      const result = await workspaceService.file(owner, name)
      if (owner === ownerRef.current && generation === fileGeneration.current)
        setContent(result.file.content || '')
    } catch (e) {
      if (generation === fileGeneration.current) {
        setError(errorText(e))
        setReadFailed(true)
      }
    } finally {
      setBusy(false)
      setFilePending(false)
    }
  }
  async function closeFile() {
    if (await discardChanges()) {
      fileGeneration.current++
      setSelected('')
      setDirty(false)
      setError('')
    }
  }
  async function save(value = content) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await workspaceService.save(agentId, selected, value)
      setContent(value)
      setDirty(false)
      setNotice('Saved in your OpenClaw workspace.')
      setRevision((v) => v + 1)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  async function search() {
    if (!query.trim() || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await workspaceService.search(agentId, query)
      setResults(result.results || [])
      if (!result.results?.length)
        setNotice(
          'No matching memories were returned. Memory search may need an embedding model configured in OpenClaw.',
        )
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const filteredSkills = (skills.data?.skills || []).filter((skill) =>
    `${skill.name} ${skill.description}`
      .toLowerCase()
      .includes(deferredSkillQuery.toLowerCase()),
  )
  async function changeAgent(next: string) {
    if (await discardChanges()) {
      fileGeneration.current++
      setAgentId(next)
      setSelected('')
      setDirty(false)
      setResults([])
      setNotice('')
      setError('')
    }
  }
  async function clearFile() {
    if (
      await confirmAction({
        title: 'Clear this file?',
        description: `All content in ${selected} will be removed from the workspace. This cannot be undone.`,
        confirmLabel: 'Clear contents',
        destructive: true,
      })
    )
      await save('')
  }
  return {
    agentId,
    agents,
    files,
    selected,
    content,
    dirty,
    busy,
    filePending,
    readFailed,
    error,
    setError,
    notice,
    query,
    setQuery,
    results,
    openFile,
    closeFile,
    save,
    search,
    tab,
    setTab,
    skills,
    skillQuery,
    setSkillQuery,
    filteredSkills,
    changeAgent,
    clearFile,
    editContent: (value: string) => {
      setContent(value)
      setDirty(true)
      setNotice('')
    },
  }
}
