export const releasesUrl = 'https://github.com/rzgrozt/AndroClaw/releases'
export interface RuntimeCompatibility {
  appVersion: string
  engine: string | null
  node: string | null
  admittedEngine: string
  admittedNode: string
  matchesPolicy: boolean
}
interface Version { parts: number[]; preview: string[] }
export interface AppRelease { tag: string; url: string; preview: boolean }
export interface ReleaseSelection {
  status: 'available' | 'current' | 'no-release' | 'unknown-version'
  release?: AppRelease
}
function version(value: unknown): Version | undefined {
  if (typeof value !== 'string' || value.length > 64) return
  const match = /^v?(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})(?:\.(0|[1-9][0-9]{0,8}))?(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value)
  if (!match) return
  const preview = match[4]?.split('.') || []
  if (preview.some(part => /^[0-9]+$/.test(part) && part.length > 1 && part.startsWith('0'))) return
  return { parts: [Number(match[1]), Number(match[2]), Number(match[3] || 0)], preview }
}
function compare(left: Version, right: Version): number {
  for (let i = 0; i < 3; i++) if (left.parts[i] !== right.parts[i]) return left.parts[i] - right.parts[i]
  if (!left.preview.length || !right.preview.length) return Number(!left.preview.length) - Number(!right.preview.length)
  for (let i = 0; i < Math.max(left.preview.length, right.preview.length); i++) {
    const a = left.preview[i], b = right.preview[i]
    if (a === b) continue
    if (a === undefined || b === undefined) return a === undefined ? -1 : 1
    const numericA = /^[0-9]+$/.test(a), numericB = /^[0-9]+$/.test(b)
    if (numericA && numericB) return a.length !== b.length ? a.length - b.length : a < b ? -1 : 1
    if (numericA !== numericB) return numericA ? -1 : 1
    return a < b ? -1 : 1
  }
  return 0
}
export function selectAppRelease(catalog: unknown, current: string, previews: boolean): ReleaseSelection {
  const data = catalog as { error?: unknown; releases?: unknown } | null
  if (data?.error === 'rate_limit') throw new Error('GitHub is limiting update checks. Please try again later.')
  if (data?.error !== undefined || !Array.isArray(data?.releases) || data.releases.length > 20) throw new Error('Release information is unavailable. Please retry.')
  const entries = data.releases.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const entry = item as Record<string, unknown>, parsed = version(entry.tag)
    if (!parsed || entry.draft !== false || typeof entry.preview !== 'boolean' || entry.hasApk !== true) return []
    if ((entry.preview || parsed.preview.length) && !previews) return []
    const url = `${releasesUrl}/tag/${entry.tag}`
    if (entry.url !== url) return []
    return [{ version: parsed, release: { tag: entry.tag as string, url, preview: entry.preview || parsed.preview.length > 0 } }]
  }).sort((a, b) => compare(b.version, a.version))
  const selected = entries[0]
  if (!selected) return { status: 'no-release' }
  const installed = version(current)
  return { status: !installed ? 'unknown-version' : compare(selected.version, installed) > 0 ? 'available' : 'current', release: selected.release }
}
/** Share an in-flight read across view recreation; a later explicit check starts a fresh request. */
export function createReleaseReader(read: () => Promise<unknown>) {
  let pending: Promise<unknown> | undefined
  return () => {
    if (!pending) pending = Promise.resolve().then(read).finally(() => { pending = undefined })
    return pending
  }
}
