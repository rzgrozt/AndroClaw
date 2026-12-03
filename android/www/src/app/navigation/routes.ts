export const primaryDestinations = [
  'assistant',
  'activity',
  'mind',
  'workspace',
] as const
export type PrimaryDestination = (typeof primaryDestinations)[number]
export type Destination = PrimaryDestination | 'settings'
export const settingsPanels = [
  'providers',
  'appearance',
  'notifications',
  'voice',
  'privacy',
  'runtime',
  'storage',
  'backup',
  'updates',
  'diagnostics',
  'tools',
  'about',
] as const
export type SettingsPanel = (typeof settingsPanels)[number]
export const workspaceSections = [
  'files',
  'skills',
  'plugins',
  'integrations',
  'browser',
] as const
export type WorkspaceSection = (typeof workspaceSections)[number]

export interface ProductRoute {
  destination: Destination
  panel?: SettingsPanel
  section?: WorkspaceSection
  sessionKey?: string
  jobId?: string
  approvalId?: string
  workspacePath?: string
  workspaceAgentId?: string
}

function bounded(value: string | null): string | undefined {
  return value &&
    value.length <= 2048 &&
    ![...value].some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
    ? value
    : undefined
}

export function parseProductRoute(path: string): ProductRoute {
  const [pathname, search] = path.replace(/^#/, '').split('?')
  const [, destination, detail] = pathname.split('/')
  const query = new URLSearchParams(search)
  if (destination === 'settings') {
    return {
      destination,
      panel: settingsPanels.find((panel) => panel === detail),
    }
  }
  if (destination === 'workspace') {
    return {
      destination,
      section:
        workspaceSections.find((section) => section === detail) || 'files',
      workspacePath: bounded(query.get('path')),
      workspaceAgentId: bounded(query.get('agent')),
    }
  }
  if (destination === 'activity') {
    return {
      destination,
      jobId: bounded(query.get('job')),
      approvalId: bounded(query.get('approval')),
    }
  }
  if (destination === 'mind') return { destination }
  return { destination: 'assistant', sessionKey: bounded(query.get('session')) }
}

export function routePath(route: ProductRoute): string {
  const query = new URLSearchParams()
  if (route.destination === 'assistant' && bounded(route.sessionKey || null))
    query.set('session', route.sessionKey!)
  if (route.destination === 'activity') {
    if (bounded(route.jobId || null)) query.set('job', route.jobId!)
    if (bounded(route.approvalId || null))
      query.set('approval', route.approvalId!)
  }
  if (route.destination === 'workspace') {
    if (bounded(route.workspacePath || null))
      query.set('path', route.workspacePath!)
    if (bounded(route.workspaceAgentId || null))
      query.set('agent', route.workspaceAgentId!)
  }
  const detail =
    route.destination === 'settings'
      ? route.panel
      : route.destination === 'workspace'
        ? route.section
        : undefined
  return `/${route.destination}${detail ? `/${detail}` : ''}${query.size ? `?${query}` : ''}`
}
