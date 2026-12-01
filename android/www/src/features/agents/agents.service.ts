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
  async waitForAgent(
    agentId: string,
    name: string,
    model?: string,
    timeoutMs = 15_000,
  ) {
    const deadline = Date.now() + timeoutMs
    do {
      const roster = await this.client.request<AgentRoster>(
        'agents.list',
        {},
        {
          timeoutMs: Math.max(1, Math.min(3_000, deadline - Date.now())),
        },
      )
      const agent = roster.agents.find((item) => item.id === agentId)
      if (
        agent?.name === name.trim() &&
        (model === undefined || (agent.model?.primary || '') === model)
      )
        return
      if (Date.now() >= deadline) break
      await new Promise((resolve) => setTimeout(resolve, 250))
    } while (Date.now() < deadline)
    throw new Error(
      'Your assistant was saved, but its refreshed configuration is not available yet. Reopen Assistants to check it before making another change.',
    )
  }
}
