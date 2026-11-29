import type { GatewayClient } from '../../services/gateway/contracts'

export interface AgentSummary {
  id: string
  name?: string
  identity?: { name?: string; theme?: string; emoji?: string }
  workspace?: string
  model?: { primary?: string; fallbacks?: string[] }
  defaultPermissionMode?: string
  status?: 'degraded'
}
export interface AgentRoster {
  defaultId?: string
  agents: AgentSummary[]
}

export class AgentsService {
  private client: GatewayClient
  constructor(client: GatewayClient) {
    this.client = client
  }
  create(name: string, model: string) {
    // Omit workspace: the existing engine allocates and confines it.
    return this.client.request<{ agentId: string }>('agents.create', {
      name: name.trim(),
      ...(model ? { model } : {}),
    })
  }
  update(agentId: string, name: string, model?: string) {
    return this.client.request('agents.update', {
      agentId,
      name: name.trim(),
      ...(model === undefined ? {} : { model: model || null }),
    })
  }
}
