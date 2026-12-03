import type { Plugin, PluginReview } from '../features/plugins/plugins.service'
import type { EventFrame } from '@openclaw/gateway-client/browser'
import type { AssistantClient } from '../features/assistant/assistant.service'
import type { ChatHistory } from '../lib/conversation'
import { gateway } from '../lib/gateway'
import { approvals } from '../lib/approvals'
import type { Job } from '../features/activity/activity.service'
import type { AgentSummary } from '../features/agents/agents.service'

export const scenarios = ['Conversation', 'Long Markdown', 'Long conversation', 'Streaming', 'Tool execution', 'Approval required', 'Failed tool', 'Offline', 'Reconnecting', 'Scheduled results', 'Provider failure', 'Empty memory', 'Populated memory', 'Large file list', 'Connected channels', 'Browser tabs', 'Browser unavailable', 'Interrupted onboarding'] as const
export type Scenario = typeof scenarios[number]
const sessionKey = 'agent:main:showcase'
const longResponse = `## A little room to think\n\nHere is a practical starting point.\n\n- Write down the decision.\n- Identify what you can change.\n- Leave space for new information.\n\n> A good plan can change as you learn.\n\n| Step | Outcome |\n| --- | --- |\n| Explore | Options |\n| Decide | One next action |\n\n\`\`\`typescript\nconst nextStep = { action: 'Explore', ready: true }\n\`\`\`\n\n[Read more](https://docs.openclaw.ai/)`

/** Deterministic UI-only protocol adapter. It never opens a socket or sends inference. */
export class MockGateway implements AssistantClient {
  private listeners = new Set<(event: EventFrame) => void>()
  private scenario: Scenario
  private model = ''
  private pluginRevision = 0
  private pluginCredential = false
  private connectorAuthorized = false
  private connectorWizard?: { id: string; published: boolean; finish?: (value: unknown) => void }
  finishConnectorSignIn() {
    this.connectorAuthorized = true
    this.connectorWizard?.finish?.({ done: true, status: 'done' })
    this.connectorWizard = undefined
  }
  private plugins: Plugin[] = [{ id: 'fixture-calendar', name: 'Calendar plugin', description: 'Isolated plugin management fixture', version: '1.0.0', installed: true, enabled: true, state: 'enabled', removable: true, origin: 'fixture' }]
  private inspectPlugin(id: string, remote = false): PluginReview {
    const plugin = this.plugins.find(item => item.id === id) || { id, name: 'Research fixture', version: '1.0.0', installed: false, enabled: false, state: 'not-installed' }
    return {
      ok: true, plugin: { ...plugin }, ...(remote ? { declaredSurfaceStatus: 'partial' as const, catalog: { detail: { selectedRelease: { version: '1.0.0' }, downloadability: { status: 'unknown' } } } } : { reviewToken: 'fixture-capability-review' }),
      source: remote ? { kind: 'clawhub', packageName: 'fixture/research' } : { kind: 'clawhub', packageName: id === 'fixture-research' ? 'fixture/research' : 'fixture/calendar' },
      trust: { disposition: 'clean' },
      declared: { tools: ['fixture_lookup'], skills: ['fixture-summary'], channels: [], providers: [], mcpServers: [], hooks: [], cliCommands: [], cliBackends: [], contracts: [], dangerousConfigFlags: [] },
      credentials: remote ? [] : [{ path: ['plugins', 'entries', id, 'config', 'apiKey'], label: 'Fixture connection key', status: this.pluginCredential ? 'configured' : 'missing' }],
      ...(!remote && plugin.enabled && id === 'fixture-calendar' ? { mcpAuth: [{ serverName: 'fixture-calendar', state: this.connectorAuthorized ? 'authorized' : 'requires-authorization' }] } : {}),
    }
  }
  private sessions = [{ key: sessionKey, displayName: 'A little room to think', updatedAt: Date.now() }]
  private jobs: Job[] = []
  private agents: AgentSummary[] = [{ id: 'main', name: 'Personal assistant', workspace: 'Development fixture workspace' }]
  private history: ChatHistory

  constructor(scenario: Scenario) {
    this.scenario = scenario
    if (scenario === 'Scheduled results') this.jobs = [{ id: 'fixture-job', name: 'Morning briefing', enabled: true, schedule: { kind: 'cron', expr: '0 9 * * *', tz: 'UTC' }, payload: { kind: 'agentTurn', message: 'Prepare a morning briefing.' }, state: { nextRunAtMs: Date.now() + 3600000 } }]
    this.history = {
      messages: [
        { role: 'user', content: 'Help me make a little room for focused work.', __openclaw: { id: 'fixture-user' } },
        { role: 'assistant', content: scenario === 'Long Markdown' ? longResponse : 'Let’s start with one useful step. What would make the biggest difference today?', __openclaw: { id: 'fixture-assistant' } },
      ],
      ...(scenario === 'Streaming' ? { inFlightRun: { runId: 'fixture-run', text: 'Let’s work through this together…' } } : {}),
      ...(scenario === 'Tool execution' || scenario === 'Failed tool' ? { inFlightRun: { runId: 'fixture-tool', events: [{ stream: 'tool', data: { name: 'workspace search', phase: scenario === 'Failed tool' ? 'error' : 'start' } }] } } : {}),
    }
    if (scenario === 'Long conversation') this.history.messages = Array.from({ length: 120 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', content: index % 2 ? `## Workspace note ${index}\n\n${'A development fixture paragraph with readable context and a practical next step. '.repeat(16)}\n\n` + '```typescript\nconst nextStep = { ready: true }\n```' : `Review development note ${index}.`, __openclaw: { id: `fixture-history-${index}` } }))
    if (scenario === 'Tool execution') this.history.messages?.splice(1, 0, { role: 'toolResult', toolName: 'workspace search', content: 'Development fixture: found three relevant workspace notes.' })
  }
  on = (listener: (event: EventFrame) => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  private emit(event: string, payload: unknown) { this.listeners.forEach(listener => listener({ type: 'event', event, payload })) }
  connect = async () => {
    gateway.status = this.scenario === 'Offline' ? 'offline' : this.scenario === 'Reconnecting' ? 'connecting' : 'ready'
    gateway.epoch++
    window.dispatchEvent(new Event('androclaw:gateway'))
    this.emit('androclaw.reconnected', {})
    if (gateway.status === 'ready') void approvals.refresh()
  }
  disconnect = () => { gateway.status = 'offline'; window.dispatchEvent(new Event('androclaw:gateway')) }
  supported = (method: string) => ['mcp.authLogin', 'wizard.next', 'wizard.cancel', 'plugins.inspect', 'plugins.setEnabled', 'plugins.uninstall', 'plugins.install', 'plugins.search', 'plugins.credentials.inspect', 'config.get', 'config.patch', 'commands.list', 'tools.effective', 'tools.catalog', 'plugins.list', 'sessions.list', 'models.list', 'agents.list', 'agents.create', 'agents.update', 'sessions.create', 'cron.list', 'cron.runs', 'cron.add', 'cron.update', 'cron.remove', 'cron.run', 'models.authStatus', 'sessions.fork', 'sessions.messages.subscribe', 'sessions.messages.unsubscribe', 'agents.files.get', 'agents.files.list', 'agents.workspace.list', 'agents.workspace.get', 'skills.status', 'skills.install', 'last-heartbeat', 'set-heartbeats', 'doctor.memory.status', 'doctor.memory.dreamDiary', 'channels.status', 'browser.request', 'exec.approval.list', 'exec.approval.resolve'].includes(method)
  async request<T = unknown>(method: string, params: unknown = {}): Promise<T> {
    const input = params as Record<string, unknown>
    if (method === 'mcp.authLogin') {
      if (this.connectorWizard) throw new Error('Development fixture: sign-in already in progress')
      this.connectorWizard = { id: String(input.sessionId), published: false }
      return { sessionId: input.sessionId, done: false, status: 'running' } as T
    }
    if (method === 'wizard.next') {
      const wizard = this.connectorWizard
      if (!wizard || wizard.id !== input.sessionId) throw new Error('Wizard not found')
      if (!wizard.published) {
        wizard.published = true
        return { done: false, step: { id: 'fixture-browser', type: 'note', executor: 'client', externalUrl: 'https://connector.example/authorize?state=private-fixture', message: 'Development fixture: finish connector sign-in in the browser.' } } as T
      }
      return await new Promise<unknown>(resolve => { wizard.finish = resolve }) as T
    }
    if (method === 'wizard.cancel') {
      this.connectorWizard?.finish?.({ done: true, status: 'cancelled' })
      this.connectorWizard = undefined
      return { done: true, status: 'cancelled' } as T
    }
    if (gateway.status !== 'ready') throw new Error('Development fixture: assistant is offline.')
    if (method === 'skills.install') throw new Error('Development fixture: dependency installation is not executed.')
    if (method === 'browser.request' && input.method !== 'GET') throw new Error('Development fixture: browser lifecycle operations are not executed.')
    if (method === 'plugins.inspect') return this.inspectPlugin(input.source === 'clawhub' ? 'fixture-research' : String(input.pluginId), input.source === 'clawhub') as T
    if (method === 'plugins.credentials.inspect') {
      if (input.baseHash !== `fixture-config-${this.pluginRevision}`) throw new Error('Development fixture revision changed')
      return { baseHash: input.baseHash, credential: { kind: this.pluginCredential ? 'literal' : 'missing' } } as T
    }
    if (method === 'config.get') return { hash: `fixture-config-${this.pluginRevision}` } as T
    if (method === 'config.patch') {
      if (input.baseHash !== `fixture-config-${this.pluginRevision}`) throw new Error('Development fixture revision changed')
      const patch = JSON.parse(String(input.raw))
      this.pluginCredential = typeof patch.plugins?.entries?.['fixture-calendar']?.config?.apiKey === 'string'
      this.pluginRevision++
      return { ok: true } as T
    }
    if (method === 'plugins.setEnabled' || method === 'plugins.install' || method === 'plugins.uninstall') {
      const id = method === 'plugins.install' ? 'fixture-research' : String(input.pluginId)
      let plugin = this.plugins.find(item => item.id === id)
      if (method === 'plugins.install') {
        if (input.packageName !== 'fixture/research' || input.version !== '1.0.0') throw new Error('Development fixture requires a reviewed release')
        plugin = { id, name: 'Research fixture', description: 'Isolated registry installation fixture', version: '1.0.0', installed: true, enabled: false, removable: true, state: 'disabled' }
        this.plugins = this.plugins.filter(item => item.id !== id).concat(plugin)
      } else if (!plugin) throw new Error('Development fixture plugin missing')
      else if (method === 'plugins.setEnabled') { plugin.enabled = input.enabled === true; plugin.state = plugin.enabled ? 'enabled' : 'disabled' }
      else this.plugins = this.plugins.filter(item => item.id !== id)
      this.pluginRevision++
      return { ok: true, ...(method === 'plugins.uninstall' ? { pluginId: id, removed: ['fixture-registration'] } : { plugin: { ...plugin } }), restartRequired: false, runtime: { operationId: 'fixture-plugin-operation', generation: this.pluginRevision, pluginIds: [id] } } as T
    }
    const resources: Record<string, unknown> = {
      'sessions.list': { sessions: this.sessions.map(session => ({ ...session, ...(this.model ? { modelProvider: 'fixture', model: this.model.replace('fixture/', '') } : {}) })) },
      'chat.history': this.history,
      'models.list': { models: [{ provider: 'fixture', id: 'calm', name: 'Calm assistant', available: true }, { provider: 'fixture', id: 'focus', name: 'Focused assistant', available: true }, { provider: 'fixture', id: 'unavailable', name: 'Unavailable model', available: false, unavailableReason: 'Sign-in required' }] },
      'doctor.memory.status': { agentId: input.agentId, embedding: { ok: false, checked: false }, dreaming: { enabled: false, timezone: 'UTC', promotedTotal: 2, phases: { light: { enabled: false, cron: '0 3 * * *', managedCronPresent: false } } } },
      'doctor.memory.dreamDiary': { agentId: input.agentId, found: true, path: 'DREAMS.md', content: '# Recorded development consolidation\n\nA canonical-shaped fixture record; no work is running.' },
      'agents.list': { defaultId: 'main', agents: this.agents },
      'agents.files.list': { files: this.scenario === 'Empty memory' ? [] : Array.from({ length: this.scenario === 'Large file list' ? 150 : 5 }, (_, index) => ({ name: ['USER.md', 'SOUL.md', 'IDENTITY.md', 'MEMORY.md', 'AGENTS.md'][index] || `Reference ${index}.md`, size: 1024 })) },
      'agents.files.get': { file: { name: input.name, content: this.scenario === 'Empty memory' ? '' : '# Personal assistant\n\nThoughtful, practical, and curious.\n\nThese are development fixtures.' } },
      'agents.workspace.list': (() => {
        const current = typeof input.path === 'string' ? input.path : ''
        const all = current ? [{ path: `${current}/Report.md`, name: 'Report.md', kind: 'file', size: 1024 }] : [
          { path: 'outputs', name: 'outputs', kind: 'directory' },
          ...Array.from({ length: this.scenario === 'Large file list' ? 150 : 5 }, (_, index) => {
            const name = ['USER.md', 'SOUL.md', 'IDENTITY.md', 'MEMORY.md', 'AGENTS.md'][index] || `Reference ${index}.md`
            return { path: name, name, kind: 'file', size: 1024 }
          }),
        ]
        const offset = typeof input.offset === 'number' ? input.offset : 0
        const limit = typeof input.limit === 'number' ? input.limit : 100
        return { agentId: input.agentId, path: current, parentPath: '', entries: all.slice(offset, offset + limit), totalEntries: all.length, offset }
      })(),
      'agents.workspace.get': { agentId: input.agentId, file: { path: input.path, name: String(input.path).split('/').at(-1), size: 1024, updatedAtMs: Date.now(), mimeType: 'text/markdown', encoding: 'utf8', content: '# Development workspace\n\nA scoped file preview fixture.' } },

      'last-heartbeat': this.scenario === 'Populated memory' ? { ts: Date.now() - 120000, status: 'ok-empty', durationMs: 340 } : null,
      'set-heartbeats': { ok: true, enabled: input.enabled },
      'channels.status': { channelOrder: this.scenario === 'Connected channels' ? ['fixture'] : [], channelLabels: { fixture: 'Development channel' }, channelAccounts: { fixture: [{ accountId: 'fixture-account', configured: true, linked: true, running: true, connected: true, dmPolicy: 'pairing' }] } },
      'browser.request': input.path === '/tabs' ? { running: true, tabs: [{ targetId: 'fixture-tab', title: 'Research notes', url: 'https://example.com/report?token=fixture#private' }] } : { enabled: true, running: this.scenario === 'Browser tabs', profile: 'openclaw', detectedBrowser: this.scenario === 'Browser tabs' ? 'chromium' : null, attachOnly: false },
      'skills.status': { skills: [{ name: 'Workspace search', description: 'Find relevant information in assistant files.', eligible: true }, { name: 'Web research', description: 'Search and collect sources.', eligible: false, missing: { bins: ['fixture-program'] }, install: [{ id: 'fixture-install', kind: 'node', label: 'Install fixture dependency', bins: ['fixture-program'] }] }] },
      'cron.list': { jobs: this.jobs },
      'cron.runs': { entries: this.scenario === 'Scheduled results' ? [{ jobId: 'fixture-job', jobName: 'Morning briefing', ts: Date.now(), status: 'ok', summary: 'Development fixture: your briefing is ready.' }] : [] },
      'exec.approval.list': this.scenario === 'Approval required' ? [{ id: 'fixture-approval', request: { command: 'echo development-fixture', sessionKey }, createdAtMs: Date.now(), expiresAtMs: Date.now() + 300000 }] : [],
      'commands.list': { commands: [
        { name: 'help', textAliases: ['/help'], scope: 'both', source: 'native', description: 'Show available commands', acceptsArgs: false },
        { name: 'research_2', textAliases: ['/research_2'], scope: 'both', source: 'skill', skillDisplayName: 'Research', description: 'Compare sources for a question', acceptsArgs: true },
        { name: 'calendar', textAliases: ['/calendar'], scope: 'both', source: 'plugin', description: 'Calendar plugin command', acceptsArgs: true },
      ] },
      'tools.effective': { groups: [{ label: 'Fixture tools', source: 'plugin', tools: [
        { id: 'calendar.lookup', label: 'Find a calendar event', description: 'Read-only event lookup', pluginId: 'fixture-calendar' },
        { id: 'exec', label: 'Run a command', deniedBySession: true, description: 'Blocked in this fixture conversation' },
      ] }] },
      'tools.catalog': { groups: [{ label: 'Fixture tools', tools: [{ id: 'calendar.lookup', label: 'Find a calendar event', pluginId: 'fixture-calendar' }] }] },
      'plugins.list': { plugins: this.plugins.map(plugin => ({ ...plugin })) },
      'plugins.search': { results: [{ package: { name: 'fixture/research', displayName: 'Research fixture', latestVersion: '1.0.0', summary: 'Development-only registry result', isOfficial: false } }] },
      'health': { ok: true },
    }
    if (method === 'models.authStatus' && this.scenario === 'Provider failure') throw new Error('Development fixture: provider authorization has expired.')
    if (Object.hasOwn(resources, method)) return resources[method] as T
    if (method === 'agents.create') { const agent = { id: `fixture-${crypto.randomUUID()}`, name: String(input.name), identity: { name: 'A separate identity', emoji: '🔎' }, workspace: 'Development fixture workspace', ...(typeof input.model === 'string' ? { model: { primary: input.model } } : {}) }; this.agents.push(agent); return { agentId: agent.id } as T }
    if (method === 'agents.update') { const agent = this.agents.find(agent => agent.id === input.agentId); if (!agent) throw new Error('Development assistant not found'); if (typeof input.name === 'string') agent.name = input.name; if ('model' in input) agent.model = typeof input.model === 'string' ? { primary: input.model } : undefined; return {} as T }
    if (method === 'cron.add') { const job = { ...input, id: crypto.randomUUID() } as unknown as Job; this.jobs.push(job); return job as T }
    if (method === 'cron.update') { const job = this.jobs.find(job => job.id === input.id); if (!job) throw new Error('Development schedule not found'); Object.assign(job, input.patch); return job as T }
    if (method === 'cron.remove') { this.jobs = this.jobs.filter(job => job.id !== input.id); return {} as T }
    if (method === 'cron.run') throw new Error('Development fixture: scheduled inference is not executed.')
    if (method === 'sessions.create') {
      const key = `agent:${typeof input.agentId === 'string' ? input.agentId : 'main'}:fixture-${crypto.randomUUID()}`
      this.sessions.push({ key, displayName: 'New conversation', updatedAt: Date.now() })
      this.history = { messages: [] }
      return { key } as T
    }
    if (method === 'sessions.patch') { if (typeof input.model === 'string') this.model = input.model; return {} as T }
    if (method === 'sessions.messages.subscribe' || method === 'sessions.messages.unsubscribe') return {} as T
    if (method === 'exec.approval.resolve') return {} as T
    if (method === 'chat.abort') { this.history.inFlightRun = undefined; this.emit('chat', { sessionKey: input.sessionKey, runId: input.runId, state: 'aborted' }); return {} as T }
    if (method === 'chat.send') {
      const runId = crypto.randomUUID()
      this.history.messages?.push({ role: 'user', content: String(input.message), __openclaw: { id: crypto.randomUUID() } })
      this.history.inFlightRun = { runId, text: 'A development response…' }
      this.emit('session.message', { sessionKey: input.sessionKey })
      setTimeout(() => {
        this.history.messages?.push({ role: 'assistant', content: 'This response comes from the isolated UI fixture. No model request was made.', __openclaw: { id: crypto.randomUUID() } })
        this.history.inFlightRun = undefined
        this.emit('chat', { sessionKey: input.sessionKey, runId, state: 'final' })
      }, 1800)
      return { runId } as T
    }
    throw new Error(`Development fixture does not implement ${method}.`)
  }
}

export function installFixtures(scenario: Scenario) {
  if (!import.meta.env.DEV) throw new Error('Fixtures are development-only')
  if (window.AndroClaw || window.OpenClaw) throw new Error('Never replace a native Android bridge')
  const mock = new MockGateway(scenario)
  Object.assign(gateway, { connect: mock.connect, disconnect: mock.disconnect, on: mock.on, request: mock.request.bind(mock), supported: mock.supported })
  window.OpenClaw = {
    openUrl: (url: string) => { sessionStorage.setItem('androclaw.fixture.openedUrl', url); if (url.startsWith('https://connector.example/authorize?')) mock.finishConnectorSignIn() },
    getAppInfo: () => JSON.stringify({ versionName: 'UI fixture', versionCode: 0, packageName: 'development.fixture.only' }),
    getSetupStatus: () => JSON.stringify({ bootstrapInstalled: true, platformInstalled: scenario !== 'Interrupted onboarding' }),
    getSetupState: () => JSON.stringify({ running: false, phase: 'done' }),
    getRunState: () => JSON.stringify(scenario === 'Interrupted onboarding' ? { kind: 'SETUP', phase: 'failed', reason: 'INTERRUPTED', stage: 4 } : {}),
    getSetupResult: () => JSON.stringify({ managed: true }),
  } as NonNullable<Window['OpenClaw']>
  let runtimeChange: import('../features/updates/RuntimeChangesPanel').RuntimeChangeStatus = { phase: 'idle', message: '', busy: false, canCancel: false }
  const pair = { engine: '2026.10.2', node: '24.21.0' }
  const changed = () => window.dispatchEvent(new CustomEvent('native:runtime_change', { detail: structuredClone(runtimeChange) }))
  window.AndroClaw = { request(id, operation, argumentsJSON) {
    const args = JSON.parse(argumentsJSON)
    let accepted = true
    if (operation === 'runtimeChangePrepare') {
      runtimeChange = { phase: 'ready', message: 'Development fixture: candidate checked. No runtime installation occurred.', busy: true, canCancel: true, preview: { id: crypto.randomUUID(), from: pair, to: pair } }
      changed()
    } else if (operation === 'runtimeChangeCancel') {
      runtimeChange = { phase: 'cancelled', message: 'Development fixture: runtime change cancelled.', busy: false, canCancel: false }
      changed()
    } else if (operation === 'runtimeChangeApply') {
      accepted = runtimeChange.phase === 'ready' && runtimeChange.preview?.id === args.id
      if (accepted) { runtimeChange = { phase: 'complete', message: 'Development fixture: runtime applied.', busy: false, canCancel: false, previous: pair, changeId: crypto.randomUUID() }; changed() }
    } else if (operation === 'runtimeChangeRollback') {
      accepted = args.confirmDataRollback === true && !!runtimeChange.previous
      if (accepted) { runtimeChange = { phase: 'complete', message: 'Development fixture: previous runtime and data restored.', busy: false, canCancel: false, changeId: crypto.randomUUID() }; changed() }
    }
    const values: Record<string, unknown> = {
      runtimeChangeStatus: runtimeChange,
      runtimeChangePrepare: accepted, runtimeChangeCancel: accepted, runtimeChangeApply: accepted, runtimeChangeRollback: accepted,
      runtime: { state: { phase: 'running', message: 'Development fixture', restarts: 0 }, enabled: true, boot: false, wakeLock: false },
      runtimeCompatibility: { appVersion: '0.2', engine: '2026.10.2', node: '24.21.0', admittedEngine: '2026.10.2', admittedNode: '24.21.0', matchesPolicy: true },
      appUpdates: { releases: [{ tag: 'v0.3', url: 'https://github.com/rzgrozt/AndroClaw/releases/tag/v0.3', draft: false, preview: true, hasApk: true }] },
      appearance: {}, backupStatus: {}, consumeNotificationRoute: {}, copy: {}, share: {}, dictate: { status: 'unavailable' },
    }
    queueMicrotask(() => window.dispatchEvent(new CustomEvent('native:assistant_result', { detail: {
      id, ...(Object.hasOwn(values, operation) ? { value: values[operation] } : { error: 'Unavailable in this development fixture.' }),
    } })))
  } }
  localStorage.setItem('androclaw.onboarded', '1')
  localStorage.setItem('androclaw.selectedSession', sessionKey)
}
