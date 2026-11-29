const PRIVATE_FILES = new Set([
  'openclaw.json',
  'auth-profiles.json',
  'credentials.json',
  'id_rsa',
  'id_ed25519',
])

/** Product-level path validation; the existing Gateway enforces filesystem confinement. */
export function visibleWorkspacePath(value: string): string | null {
  if (!value) return ''
  if (
    value.length > 2048 ||
    value.includes('\\') ||
    [...value].some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  )
    return null
  const parts = value.split('/')
  if (
    parts.some(
      (part) =>
        !part ||
        part.startsWith('.') ||
        PRIVATE_FILES.has(part.toLowerCase()) ||
        /\.(?:pem|key)$/i.test(part),
    )
  )
    return null
  return value
}

export function checkedWorkspacePath(value: string): string {
  const checked = visibleWorkspacePath(value)
  if (checked === null)
    throw new Error('This path is not available in the workspace browser.')
  return checked
}
