import type { GatewayClient } from '../../services/gateway/contracts'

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
