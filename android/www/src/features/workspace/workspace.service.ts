import type { GatewayClient } from '../../services/gateway/contracts'
import { checkedWorkspacePath } from './workspacePaths.ts'

export interface WorkspaceEntry {
  path: string
  name: string
  kind: 'file' | 'directory'
  size?: number
  updatedAtMs?: number
}
export interface WorkspaceListing {
  agentId: string
  path: string
  parentPath?: string
  entries: WorkspaceEntry[]
  totalEntries: number
  offset: number
}
export interface WorkspacePreview {
  path: string
  name: string
  size: number
  updatedAtMs: number
  mimeType: string
  encoding: 'utf8' | 'base64'
  content: string
}

export interface WorkspaceFile {
  name: string
  missing?: boolean
  content?: string
  size?: number
}
export interface MemoryMatch {
  path?: string
  snippet?: string
  text?: string
  startLine?: number
}

/** Uses existing agent-scoped APIs; never accepts arbitrary native filesystem paths. */
export class WorkspaceService {
  private client: GatewayClient
  constructor(client: GatewayClient) {
    this.client = client
  }
  file(agentId: string, name: string) {
    return this.client.request<{ file: WorkspaceFile }>('agents.files.get', {
      agentId,
      name,
    })
  }
  preview(agentId: string, path: string) {
    return this.client.request<{ agentId: string; file: WorkspacePreview }>(
      'agents.workspace.get',
      { agentId, path: checkedWorkspacePath(path) },
    )
  }
  save(agentId: string, name: string, content: string) {
    return this.client.request('agents.files.set', { agentId, name, content })
  }
  search(agentId: string, query: string) {
    return this.client.request<{ results?: MemoryMatch[] }>('memory.search', {
      agentId,
      query: query.trim(),
      maxResults: 20,
    })
  }
}
