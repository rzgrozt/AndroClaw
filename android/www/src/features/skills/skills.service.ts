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

/** Configuration adoption can lag the successful write. Keep the read canonical. */
export async function waitForSkillPreference(
  client: GatewayClient,
  agentId: string,
  skillKey: string,
  enabled: boolean,
  signal: AbortSignal,
  timeoutMs = 15_000,
) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    const report = await client.request<{ skills?: Skill[] }>(
      'skills.status',
      { agentId },
      { signal, timeoutMs: Math.min(5_000, deadline - Date.now()) },
    )
    const skill = report.skills?.find((skill) => skill.skillKey === skillKey)
    if (skill && !skill.disabled === enabled) return
    await new Promise<void>((resolve, reject) => {
      const aborted = () => {
        clearTimeout(timer)
        reject(new DOMException('Aborted', 'AbortError'))
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', aborted)
        resolve()
      }, 350)
      signal.addEventListener('abort', aborted, { once: true })
      if (signal.aborted) aborted()
    })
  }
  throw new Error(
    'OpenClaw accepted the preference, but skill availability has not refreshed. Retry loading skills.',
  )
}
