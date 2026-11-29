export interface Attachment {
  id: string
  type: 'image' | 'file'
  mimeType: string
  fileName: string
  content: string
  sizeBytes: number
  preview?: string
}
export interface Draft { text: string; attachments: Attachment[]; model?: string; deliveryId?: string }
export interface AttachmentPolicy { maxBytes: number; maxImageBytes: number }
export const emptyDraft = (): Draft => ({ text: '', attachments: [] })
export const MAX_DRAFT_BYTES = 24 * 1024 * 1024
const MAX_FILE_BYTES = 8 * 1024 * 1024
const MAX_MESSAGE_BYTES = 12 * 1024 * 1024
const MAX_FILES = 4

function read(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the selected file.'))
    reader.onerror = () => reject(new Error('Could not read the selected file. Choose it again from Android Files.'))
    reader.onabort = () => reject(new Error('File preparation was cancelled.'))
    reader.readAsDataURL(file)
  })
}
export async function prepareAttachments(files: File[], existing: Attachment[], policy?: AttachmentPolicy, otherDraftBytes = 0): Promise<Attachment[]> {
  if (files.length + existing.length > MAX_FILES) throw new Error('Choose up to four files per message.')
  let total = existing.reduce((sum, file) => sum + file.sizeBytes, 0)
  for (const file of files) {
    const ceiling = Math.min(MAX_FILE_BYTES, policy ? file.type.startsWith('image/') ? policy.maxImageBytes : policy.maxBytes : MAX_FILE_BYTES)
    if (file.size > ceiling) throw new Error(`${file.name} is too large. The current limit is ${(ceiling / 1024 / 1024).toFixed(1)} MB per file.`)
    total += file.size
  }
  if (total > MAX_MESSAGE_BYTES) throw new Error('Keep the combined attachments below 12 MB per message.')
  if (total + otherDraftBytes > MAX_DRAFT_BYTES) throw new Error('Send or remove some draft attachments before adding more files.')
  const prepared: Attachment[] = []
  for (const file of files) {
    const data = await read(file)
    const mimeType = file.type || 'application/octet-stream'
    prepared.push({ id: crypto.randomUUID(), type: mimeType.startsWith('image/') ? 'image' : 'file', mimeType,
      fileName: file.name.replace(/^.*[\\/]/, '').slice(0, 200), content: data.slice(data.indexOf(',') + 1), sizeBytes: file.size,
      ...(/^image\/(png|jpeg|gif|webp)$/.test(mimeType) ? { preview: data } : {}) })
  }
  return prepared
}
export function attachmentWire(file: Attachment) {
  return { type: file.type, mimeType: file.mimeType, fileName: file.fileName, content: file.content, sizeBytes: file.sizeBytes, origin: 'file' }
}
/** The canonical fork API returns image data for editing; do not fetch arbitrary media URLs. */
export function restoreAttachments(items: { mimeType: string; data: string }[]): Attachment[] {
  let total = 0
  if (items.length > MAX_FILES) throw new Error('This retry contains too many attachments. Select them again.')
  return items.map((item, index) => {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(item.mimeType) || item.data.length > Math.ceil(MAX_FILE_BYTES / 3) * 4) throw new Error('Select the original attachments again to retry this message.')
    const sizeBytes = atob(item.data).length
    total += sizeBytes
    if (total > MAX_MESSAGE_BYTES) throw new Error('The retry attachments exceed the message limit. Select smaller files.')
    const preview = `data:${item.mimeType};base64,${item.data}`
    return { id: crypto.randomUUID(), type: 'image', mimeType: item.mimeType, fileName: `Image ${index + 1}.${item.mimeType.split('/')[1]}`, content: item.data, sizeBytes, preview }
  })
}
