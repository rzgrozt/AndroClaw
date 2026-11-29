import type { GatewayClient } from '../../services/gateway/contracts'

export interface Skill {
  name: string
  description?: string
  disabled?: boolean
  eligible?: boolean
  skillKey?: string
  missing?: {
    bins?: string[]
    env?: string[]
    config?: string[]
    os?: string[]
  }
}

/** The admitted schema's enabled preference is global, not scoped to an agent. */
export function setSkillEnabled(
  client: GatewayClient,
  skillKey: string,
  enabled: boolean,
) {
  return client.request('skills.update', { skillKey, enabled })
}
