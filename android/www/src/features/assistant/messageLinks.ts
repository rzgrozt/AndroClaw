/** Match the existing native HTTPS handoff boundary in every rendering state. */
export function externalMessageLink(value: string): string {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}
