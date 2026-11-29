import { useEffect, useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { useRoute } from '../../lib/router'
import { useBackHandler } from '../../lib/backNavigation'
import { usePageActive } from '../../app/lifecycle/PageActivity'
import { parseProductRoute, routePath } from '../../app/navigation/routes'
import { useGateway, useResource, errorText } from '../../product/hooks'
import { visibleWorkspacePath } from './workspacePaths'
import {
  WorkspaceService,
  type WorkspaceEntry,
  type WorkspaceFile,
  type WorkspaceListing,
  type WorkspacePreview,
} from './workspace.service'

const service = new WorkspaceService(gateway)
const PAGE_SIZE = 100
export type PreviewFile = Omit<WorkspacePreview, 'size' | 'updatedAtMs'> & {
  size?: number
  updatedAtMs?: number
}
interface Preview {
  owner: string
  agentId: string
  path: string
  name: string
  pending: boolean
  file?: PreviewFile
  error?: string
}

export function useWorkspaceFiles(
  agentId: string,
  query: string,
  onNavigate: () => void,
) {
  const connection = useGateway()
  const active = usePageActive()
  const { path, navigate } = useRoute()
  const requestedPath = parseProductRoute(path).workspacePath || ''
  const checkedPath = visibleWorkspacePath(requestedPath)
  const folder = checkedPath || ''
  const [assistantOnly, setAssistantOnly] = useState(false)
  const supported =
    connection.supported('agents.workspace.list') &&
    connection.supported('agents.workspace.get')
  const scoped = supported && !assistantOnly
  const owner = JSON.stringify([agentId, folder])
  const [page, setPage] = useState({ owner: '', offset: 0 })
  const offset = page.owner === owner ? page.offset : 0
  const [revision, setRevision] = useState(0)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [mode, setMode] = useState('preview')
  const request = useRef(0)
  useEffect(
    () => () => {
      request.current++
    },
    [owner],
  )
  const currentOwner = useRef(owner)
  currentOwner.current = owner
  const listing = useResource<WorkspaceListing>(
    'agents.workspace.list',
    { agentId, path: folder, offset, limit: PAGE_SIZE },
    revision,
    { enabled: scoped },
  )
  const canonical = useResource<{ files: WorkspaceFile[] }>(
    'agents.files.list',
    { agentId },
    revision,
    { enabled: !scoped },
  )
  const resource = scoped ? listing : canonical
  const entries = scoped
    ? listing.data?.entries || []
    : (canonical.data?.files || []).map((file) => ({
        path: file.name,
        name: file.name,
        kind: 'file' as const,
        size: file.size,
        missing: file.missing,
      }))
  const visible = entries.filter(
    (entry) =>
      visibleWorkspacePath(entry.path) !== null &&
      entry.name.toLowerCase().includes(query.toLowerCase()),
  )
  const selected = preview?.owner === owner ? preview : null
  function go(target: string) {
    if (visibleWorkspacePath(target) === null) return
    request.current++
    setPreview(null)
    onNavigate()
    navigate(
      routePath({
        destination: 'workspace',
        section: 'files',
        workspaceAgentId: agentId,
        workspacePath: target,
      }),
    )
  }
  useBackHandler(active && !!requestedPath && !selected, () =>
    go(folder.split('/').slice(0, -1).join('/')),
  )
  async function open(entry: WorkspaceEntry) {
    if (entry.kind === 'directory') {
      go(entry.path)
      return
    }
    const generation = ++request.current
    setPreview({
      owner,
      agentId,
      path: entry.path,
      name: entry.name,
      pending: true,
    })
    setMode('preview')
    try {
      let result: PreviewFile
      if (scoped) {
        result = (await service.preview(agentId, entry.path)).file
        if (!result)
          throw new Error('The workspace did not return a file preview.')
      } else {
        const { file } = await service.file(agentId, entry.name)
        result = {
          path: entry.path,
          name: file.name,
          size: file.size,
          mimeType: 'text/plain',
          encoding: 'utf8',
          content: file.content || '',
        }
      }
      if (
        typeof result.content !== 'string' ||
        result.path !== entry.path ||
        !['utf8', 'base64'].includes(result.encoding)
      ) {
        throw new Error('The workspace returned an unsupported file preview.')
      }
      if (generation === request.current && currentOwner.current === owner)
        setPreview({
          owner,
          agentId,
          path: entry.path,
          name: entry.name,
          pending: false,
          file: result,
        })
    } catch (cause) {
      if (generation === request.current && currentOwner.current === owner)
        setPreview({
          owner,
          agentId,
          path: entry.path,
          name: entry.name,
          pending: false,
          error: errorText(cause),
        })
    }
  }
  const file = selected?.file
  return {
    scoped,
    folder,
    resource,
    listing,
    visible,
    selected,
    mode,
    setMode,
    open,
    go,
    checkedPath,
    supported,
    setAssistantOnly,
    connection,
    active,
    file,
    offset,
    reload: () => setRevision((value) => value + 1),
    previous: () => setPage({ owner, offset: Math.max(0, offset - PAGE_SIZE) }),
    next: () => setPage({ owner, offset: offset + PAGE_SIZE }),
    closePreview: () => {
      request.current++
      setPreview(null)
    },
    failPreview: (file: PreviewFile | undefined, message: string) => {
      if (!file) return
      setPreview((current) =>
        current?.file === file && current.owner === owner
          ? { ...current, error: message }
          : current,
      )
    },
  }
}
