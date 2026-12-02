import type { GatewayClient } from '../../services/gateway/contracts'

export type CapabilityKind = 'command' | 'skill' | 'tool' | 'plugin'
export interface ChatCapability {
  id: string
  kind: CapabilityKind
  label: string
  description: string
  detail: string
  insertion?: string
}
export interface ChatCapabilities {
  entries: ChatCapability[]
  warnings: string[]
}
type RecordValue = Record<string, unknown>
const object = (value: unknown): RecordValue => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {}
const array = (value: unknown): RecordValue[] => Array.isArray(value) ? value.slice(0, 500).map(object) : []
const text = (value: unknown, max = 500): string => typeof value === 'string' ? value.slice(0, max) : ''

/** Agent keys are canonical; never reuse another conversation's capability catalog. */
export function capabilityAgent(sessionKey: string): string | undefined {
  return sessionKey ? /^agent:([^:]+):/.exec(sessionKey)?.[1] : 'main'
}

/** Selecting a suggestion edits the draft only. It never invokes a tool or sends a message. */
export function insertCapability(draft: string, insertion: string): string {
  const remainder = draft.startsWith('/') ? draft.replace(/^\/\S*\s?/, '') : draft
  const result = `${insertion.trimEnd()} ${remainder}`
  if (result.length > 100_000) throw new Error('Shorten your draft before adding a command or tool request.')
  return result
}

export function slashQuery(draft: string): string | null {
  const match = /^\/([^\s/]*)$/.exec(draft)
  return match?.[0] === draft ? match[1] : null
}

export function normalizeChatCapabilities(
  commands: unknown,
  tools: unknown,
  skills: unknown,
  plugins: unknown,
  effective: boolean,
): ChatCapability[] {
  const entries: ChatCapability[] = []
  const skillNames = new Set<string>()
  for (const command of array(object(commands).commands)) {
    if (command.scope !== 'text' && command.scope !== 'both') continue
    const aliases = Array.isArray(command.textAliases) ? command.textAliases : []
    const alias = aliases.find(item => typeof item === 'string' && !/\s/.test(item) && /^\/[a-zA-Z0-9][a-zA-Z0-9_:-]{0,199}$/.test(item))
    if (typeof alias !== 'string') continue
    const kind = command.source === 'skill' ? 'skill' : command.source === 'plugin' ? 'plugin' : 'command'
    const skillName = text(command.skillDisplayName, 200)
    if (kind === 'skill') {
      skillNames.add(skillName.toLowerCase())
      skillNames.add(text(command.name, 200).toLowerCase())
    }
    entries.push({
      id: `command:${alias}`, kind, label: alias,
      description: text(command.description),
      detail: [skillName, kind === 'plugin' ? 'Plugin command' : kind === 'skill' ? 'Skill' : 'OpenClaw command'].filter(Boolean).join(' · '),
      insertion: alias,
    })
  }
  let toolCount = 0
  for (const group of array(object(tools).groups)) {
    if (toolCount >= 500) break
    for (const tool of array(group.tools)) {
      if (toolCount++ >= 500) break
      const id = text(tool.id, 201)
      if (/\s/.test(id) || !/^[a-zA-Z0-9_.:-]{1,200}$/.test(id)) continue
      const denied = tool.deniedBySession === true
      const origin = text(tool.pluginId, 200) || text(tool.mcpServer, 200) || text(group.label, 200)
      entries.push({
        id: `tool:${id}`, kind: 'tool', label: text(tool.label, 200) || id,
        description: text(tool.description),
        detail: `${id}${origin ? ` · ${origin}` : ''} · ${denied ? 'Blocked for this conversation' : effective ? 'Available to this conversation' : 'Availability checked by OpenClaw on send'}`,
        ...(!denied ? { insertion: `Use the "${id}" tool to` } : {}),
      })
    }
  }
  for (const skill of array(object(skills).skills)) {
    const name = text(skill.name, 200)
    if (!name || skillNames.has(name.toLowerCase())) continue
    const missing = object(skill.missing)
    const requirements = ['bins', 'anyBins', 'env', 'config', 'os'].flatMap(key => Array.isArray(missing[key]) ? (missing[key] as unknown[]).map(item => text(item, 100)).filter(Boolean) : [])
    const reason = skill.disabled === true ? 'Disabled in OpenClaw' : skill.blockedByAgentFilter === true ? 'Not enabled for this assistant' : skill.blockedByAllowlist === true ? 'Blocked by skill policy' : requirements.length ? `Needs: ${requirements.join(', ')}` : skill.userInvocable === false ? 'Model-only skill' : 'Not exposed as a chat command'
    entries.push({ id: `skill:${name}`, kind: 'skill', label: name, description: text(skill.description), detail: reason })
  }
  for (const plugin of array(object(plugins).plugins)) {
    const id = text(plugin.id, 200)
    if (!id) continue
    entries.push({
      id: `plugin:${id}`, kind: 'plugin', label: text(plugin.name, 200) || id,
      description: text(plugin.description),
      detail: `${id} · ${text(plugin.state, 100) || (plugin.enabled === true ? 'Enabled' : 'Disabled')} · Commands and tools appear separately`,
    })
  }
  return [...new Map(entries.map(entry => [entry.id, entry])).values()].slice(0, 1500)
}

/** Advertised RPCs only. Read failures remain visible; a failed effective query never falls back to an unrestricted catalog. */
export async function loadChatCapabilities(
  client: GatewayClient,
  supported: (method: string) => boolean,
  sessionKey: string,
  signal?: AbortSignal,
): Promise<ChatCapabilities> {
  signal?.throwIfAborted()
  const agentId = capabilityAgent(sessionKey)
  const scope = { ...(agentId ? { agentId } : {}), ...(sessionKey ? { sessionKey } : {}) }
  const effective = !!sessionKey && supported('tools.effective')
  const toolMethod = effective ? 'tools.effective' : 'tools.catalog'
  const requests: [string, unknown][] = [
    ['commands.list', { ...scope, scope: 'text', includeArgs: true }],
    [toolMethod, effective ? scope : { ...(agentId ? { agentId } : {}), includePlugins: true }],
    ['skills.status', scope], ['plugins.list', {}],
  ]
  const results = await Promise.all(requests.map(async ([method, params]) => {
    if (!supported(method)) return { value: {}, warning: `${method} is not available in this engine.` }
    try {
      const value = await client.request(method, params, { signal })
      return { value, warning: '' }
    } catch {
      signal?.throwIfAborted()
      return { value: {}, warning: `Could not refresh ${method}. Retry when connected.` }
    }
  }))
  signal?.throwIfAborted()
  return {
    entries: normalizeChatCapabilities(results[0].value, results[1].value, results[2].value, results[3].value, effective),
    warnings: results.map(result => result.warning).filter(Boolean),
  }
}
