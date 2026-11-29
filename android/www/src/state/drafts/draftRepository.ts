import { emptyDraft, type Draft } from '../../lib/attachments.ts'

export const DRAFT_STORAGE_KEY = 'androclaw.drafts.v1'
const MAX_TEXT = 100_000
const MAX_SERIALIZED = 512_000
const MAX_SAVED_DRAFTS = 32

interface Storage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}
interface SavedDraft {
  text: string
  model?: string
  deliveryId?: string
  hadAttachments: boolean
}

/** A bounded text cache, never a transcript store. Attachment bytes stay in memory. */
export class DraftRepository {
  private drafts = new Map<string, Draft>()
  private notices = new Map<string, string>()
  private storage: Storage
  private storageFailed = false

  constructor(storage: Storage) {
    this.storage = storage
    try {
      const raw = storage.getItem(DRAFT_STORAGE_KEY)
      if (!raw) return
      if (raw.length > MAX_SERIALIZED) throw new Error('Oversized draft cache')
      const saved: unknown = JSON.parse(raw)
      if (!Array.isArray(saved) || saved.length > MAX_SAVED_DRAFTS)
        throw new Error('Invalid draft cache')
      for (const entry of saved) {
        if (!Array.isArray(entry) || entry.length !== 2) continue
        const [key, value] = entry as [unknown, Partial<SavedDraft> | null]
        if (
          typeof key !== 'string' ||
          key.length > 2048 ||
          !value ||
          typeof value.text !== 'string' ||
          value.text.length > MAX_TEXT
        )
          continue
        const model =
          typeof value.model === 'string' && value.model.length <= 512
            ? value.model
            : undefined
        const deliveryId =
          typeof value.deliveryId === 'string' &&
          /^[a-zA-Z0-9-]{1,128}$/.test(value.deliveryId)
            ? value.deliveryId
            : undefined
        this.drafts.set(key, {
          text: value.text,
          attachments: [],
          model,
          deliveryId,
        })
        if (value.hadAttachments)
          this.notices.set(
            key,
            'Draft text restored. Select the original attachments again before sending.',
          )
      }
    } catch {
      this.storageFailed = true
    }
  }

  get(key: string): Draft {
    return this.drafts.get(key) || emptyDraft()
  }
  needsAttachments(key: string): boolean {
    return this.notices.has(key)
  }
  notice(key: string): string {
    return (
      this.notices.get(key) ||
      (this.storageFailed
        ? 'Drafts are available while this app is open, but could not be saved on this device.'
        : '')
    )
  }
  otherAttachmentBytes(key: string): number {
    return [...this.drafts]
      .filter(([owner]) => owner !== key)
      .reduce(
        (sum, [, value]) =>
          sum +
          value.attachments.reduce((bytes, file) => bytes + file.sizeBytes, 0),
        0,
      )
  }
  set(key: string, value: Draft): void {
    this.drafts.set(key, value)
    if (value.attachments.length || !value.text) this.notices.delete(key)
    this.persist()
  }
  remove(key: string): void {
    this.drafts.delete(key)
    this.notices.delete(key)
    this.persist()
  }
  private persist(): void {
    try {
      const entries = [...this.drafts]
        .filter(
          ([, value]) => value.text || value.attachments.length || value.model,
        )
        .map(([key, value]) => [
          key,
          {
            text: value.text,
            model: value.model,
            deliveryId: value.deliveryId,
            hadAttachments:
              value.attachments.length > 0 || this.notices.has(key),
          },
        ])
      const raw = JSON.stringify(entries)
      if (entries.length > MAX_SAVED_DRAFTS || raw.length > MAX_SERIALIZED)
        throw new Error('Draft storage limit')
      this.storage.setItem(DRAFT_STORAGE_KEY, raw)
      this.storageFailed = false
    } catch {
      this.storageFailed = true
    }
  }
}
