import type { GatewayClient } from '../../services/gateway/contracts'

export interface Skill {
  name: string
  description?: string
  disabled?: boolean
  eligible?: boolean
  skillKey?: string
  source?: string
  bundled?: boolean
  platformIncompatible?: boolean
  blockedByAllowlist?: boolean
  blockedByAgentFilter?: boolean
  install?: SkillInstaller[]
  missing?: {
    bins?: string[]
    anyBins?: string[]
    env?: string[]
    config?: string[]
    os?: string[]
  }
}
export interface SkillInstaller {
  id: string
  kind: string
  label: string
  bins?: string[]
}

export function installSkillDependencies(
  client: GatewayClient,
  agentId: string,
  name: string,
  installId: string,
) {
  // Select only an installer advertised by canonical status. Never send a force-policy bypass.
  return client.request<{ ok: boolean; message?: string }>(
    'skills.install',
    { agentId, name, installId, timeoutMs: 180_000 },
    { timeoutMs: 190_000 },
  )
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
