import type { GatewayClient } from '../../services/gateway/contracts'

export class PluginActionError extends Error {}

export interface Plugin {
  id: string
  name: string
  description?: string
  version?: string
  installed: boolean
  enabled: boolean
  state?: string
  removable?: boolean
  origin?: string
  install?: { source: 'clawhub'; packageName: string } | { source: 'official'; pluginId: string }
}
export const capabilityGroups = ['tools', 'skills', 'channels', 'providers', 'mcpServers', 'hooks', 'cliCommands', 'cliBackends', 'contracts', 'dangerousConfigFlags'] as const
type CapabilityGroup = (typeof capabilityGroups)[number]
export interface PluginCredential {
  path: string[]
  label: string
  status: 'configured' | 'missing' | 'invalid' | 'unresolved'
  envVars?: string[]
  requiresCredential?: boolean
}
export interface PluginReview {
  ok: true
  plugin: Plugin
  declared: Record<CapabilityGroup, string[]>
  reviewToken?: string
  declaredSurfaceStatus?: 'partial' | 'unavailable'
  source?: { kind: string; packageName?: string; spec?: string; integrity?: string }
  overview?: { publisherName?: string }
  credentials?: PluginCredential[]
  mcpAuth?: { serverName: string; state: string }[]
  trust?: { disposition: string; reasons?: string[]; pending?: boolean; stale?: boolean }
  catalog?: { detail?: { selectedRelease?: { version: string }; downloadability?: { status: string; reason?: string } } }
}
export type PluginTarget = { pluginId: string } | { source: 'clawhub'; packageName: string; version: string }
export interface PluginMutationResult {
  ok: true
  plugin?: Plugin
  pluginId?: string
  restartRequired: boolean
  runtime?: { operationId: string; generation: number; pluginIds: string[] }
}
export interface PluginSearchEntry {
  package: { name: string; displayName: string; summary?: string; latestVersion?: string; isOfficial?: boolean }
}

export function completeReview(review: PluginReview): boolean {
  return review?.ok === true && !!review.plugin?.id &&
    typeof review.reviewToken === 'string' && review.reviewToken.length > 0 &&
    !review.declaredSurfaceStatus && !review.trust?.pending && !review.trust?.stale &&
    (!review.trust || ['clean', 'review-recommended', 'review-required'].includes(review.trust.disposition)) && capabilityGroups.every(key =>
      Array.isArray(review.declared?.[key]) && review.declared[key].length <= 1000 &&
      review.declared[key].every(item => typeof item === 'string' && item.length <= 4000))
}

export function installReviewReady(target: PluginTarget, review: PluginReview): boolean {
  if (review?.ok !== true || !review.plugin?.id || review.trust?.pending || review.trust?.stale ||
    review.trust?.disposition === 'blocked' || review.catalog?.detail?.downloadability?.status === 'unavailable') return false
  if ('source' in target) return review.source?.kind === 'clawhub' && review.source.packageName === target.packageName &&
    review.plugin.version === target.version && !!target.version &&
    (!review.catalog?.detail?.selectedRelease || review.catalog.detail.selectedRelease.version === target.version)
  return review.source?.kind === 'official-catalog' && review.plugin.id === target.pluginId && completeReview(review)
}

function reviewed(review: PluginReview, acknowledged: boolean) {
  if (!acknowledged || !completeReview(review)) throw new PluginActionError('Review the complete current plugin capabilities before continuing.')
  return { reviewToken: review.reviewToken! }
}

function receipt(result: PluginMutationResult, pluginId: string, removal = false): PluginMutationResult {
  if (result?.ok !== true || typeof result.restartRequired !== 'boolean' ||
    (removal ? result.pluginId !== pluginId : result.plugin?.id !== pluginId)) {
    throw new PluginActionError('The plugin result could not be verified. Refresh its state before retrying.')
  }
  if (!result.restartRequired && (typeof result.runtime?.operationId !== 'string' || !result.runtime.operationId ||
    !Number.isSafeInteger(result.runtime.generation) || result.runtime.generation < 0 ||
    !Array.isArray(result.runtime.pluginIds) || !result.runtime.pluginIds.every(id => typeof id === 'string') || !result.runtime.pluginIds.includes(pluginId))) {
    throw new PluginActionError('OpenClaw did not confirm the applied plugin runtime. Refresh before retrying.')
  }
  return result
}

export function mutationNotice(result: PluginMutationResult): string {
  return result.restartRequired ? 'Saved in OpenClaw. Restart the assistant from Runtime settings to apply this change.' : 'OpenClaw confirmed the plugin change in its active runtime.'
}

export class PluginsService {
  private client: GatewayClient
  constructor(client: GatewayClient) { this.client = client }

  inspect(target: PluginTarget, signal?: AbortSignal) {
    return this.client.request<PluginReview>('plugins.inspect', target, { signal, timeoutMs: 60_000 })
  }

  async setEnabled(review: PluginReview, enabled: boolean, acknowledged: boolean) {
    if (!review.plugin.installed) throw new PluginActionError('Install this plugin before changing its state.')
    const consent = enabled ? reviewed(review, acknowledged) : undefined
    const result = await this.client.request<PluginMutationResult>('plugins.setEnabled', {
      pluginId: review.plugin.id, enabled, allowlistPolicy: 'preserve',
      ...(consent ? { acknowledgeCapabilities: consent } : {}),
    }, { timeoutMs: 120_000 })
    if (result.plugin?.enabled !== enabled) throw new PluginActionError('The requested enablement state was not confirmed. Refresh this plugin.')
    return receipt(result, review.plugin.id)
  }

  async install(target: PluginTarget, review: PluginReview, acknowledged: boolean, policyAcknowledged: boolean) {
    if (!acknowledged || !installReviewReady(target, review)) throw new PluginActionError('Review the selected package source, release and reported policy before installing.')
    const registry = 'source' in target && target.source === 'clawhub'
    const official = 'pluginId' in target && review.source?.kind === 'official-catalog' && target.pluginId === review.plugin.id
    if (!official && (!registry || !target.packageName || !target.version ||
      review.source?.kind !== 'clawhub' || review.source.packageName !== target.packageName ||
      review.plugin.version !== target.version)) {
      throw new PluginActionError('Inspect the exact registry release or official catalog entry before installing.')
    }
    if (review.trust?.disposition && review.trust.disposition !== 'clean' && !policyAcknowledged) {
      throw new PluginActionError('Review the package policy findings before installing.')
    }
    const local = await this.client.request<{ plugins: Plugin[] }>('plugins.list')
    const installed = local.plugins.some(plugin => plugin.id === review.plugin.id && plugin.installed)
    const source = registry ? {
      source: 'clawhub', packageName: target.packageName, version: target.version,
      expectedPluginId: review.plugin.id,
      ...(review.source?.integrity ? { expectedIntegrity: review.source.integrity } : {}),
    } : { source: 'official', pluginId: review.plugin.id, pin: true }
    const result = await this.client.request<PluginMutationResult>('plugins.install', {
      ...source, enable: false, mode: installed ? 'update' : 'install',
      ...(completeReview(review) ? { acknowledgeCapabilities: { reviewToken: review.reviewToken! } } : {}),
      ...(policyAcknowledged ? { acknowledgeInstallPolicyWarning: true } : {}),
    }, { timeoutMs: 300_000 })
    return receipt(result, review.plugin.id)
  }

  async uninstall(review: PluginReview, keepFiles: boolean) {
    if (!review.plugin.installed) throw new PluginActionError('This plugin is not installed.')
    const result = await this.client.request<PluginMutationResult>('plugins.uninstall', {
      pluginId: review.plugin.id, keepFiles,
    }, { timeoutMs: 120_000 })
    return receipt(result, review.plugin.id, true)
  }

  async saveCredential(review: PluginReview, field: PluginCredential, value: string | null) {
    if (!credentialOwned(review, field.path)) throw new PluginActionError('This credential must be configured through its owning integration.')
    if (value !== null && (!value.trim() || value.length > 16_384)) throw new PluginActionError('Enter a valid credential.')
    const current = await this.inspect({ pluginId: review.plugin.id })
    if (!current.plugin.installed || !completeReview(current) || !credentialOwned(current, field.path) ||
      !current.credentials?.some(item => JSON.stringify(item.path) === JSON.stringify(field.path))) {
      throw new PluginActionError('The plugin credential declarations changed. Refresh before saving.')
    }
    const config = await this.client.request<{ hash: string }>('config.get')
    if (typeof config.hash !== 'string' || !config.hash) throw new PluginActionError('The configuration revision is unavailable.')
    const inspected = await this.client.request<{ baseHash: string; credential: { kind: string } }>('plugins.credentials.inspect', {
      pluginId: current.plugin.id, path: field.path, baseHash: config.hash, reveal: false,
    })
    if (inspected.baseHash !== config.hash || !['literal', 'missing', 'invalid'].includes(inspected.credential?.kind)) {
      throw new PluginActionError('This credential is managed by an environment variable or secret reference. Change it through that source.')
    }
    if (value === null && inspected.credential.kind !== 'literal') throw new PluginActionError('There is no saved inline credential to remove.')
    let patch: unknown = value === null ? null : value.trim()
    for (const segment of [...field.path].reverse()) patch = { [segment]: patch }
    const saved = await this.client.request<{ ok: boolean }>('config.patch', { baseHash: config.hash, raw: JSON.stringify(patch) })
    if (saved?.ok !== true) throw new PluginActionError('The credential write was not confirmed. Refresh before retrying.')
  }
}

/** Restrict merge-patch writes to the plugin's own config or its declared integration namespace. */
export function credentialOwned(review: PluginReview, segments: unknown): segments is string[] {
  if (!Array.isArray(segments) || segments.length < 3 || segments.length > 20 ||
    !segments.every(value => typeof value === 'string' && value.length > 0 && value.length <= 200 &&
      !['__proto__', 'prototype', 'constructor'].includes(value))) return false
  const [root, key, id, child] = segments
  return root === 'plugins' && key === 'entries' && id === review.plugin.id && child === 'config' && segments.length > 4 ||
    root === 'channels' && (review.declared?.channels || []).includes(key) ||
    root === 'models' && key === 'providers' && (review.declared?.providers || []).includes(id) && segments.length > 3 ||
    root === 'mcp' && key === 'servers' && (review.declared?.mcpServers || []).includes(id) && segments.length > 3
}
