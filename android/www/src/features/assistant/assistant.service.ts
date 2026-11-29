import {
  attachmentWire,
  restoreAttachments,
  type Draft,
} from '../../lib/attachments.ts'

import type { GatewayClient } from '../../services/gateway/contracts'

export type AssistantClient = GatewayClient

export interface Session {
  key: string
  label?: string
  displayName?: string
  derivedTitle?: string
  updatedAt?: number
  model?: string
  modelProvider?: string
}

/** Canonical session operations. Uncertain sends retain the same idempotency key. */
export class AssistantService {
  private pending = new Map<string, { signature: string; key: string }>()
  private client: AssistantClient
  private newId: () => string

  constructor(client: AssistantClient, newId = () => crypto.randomUUID()) {
    this.client = client
    this.newId = newId
  }

  create(agentId = 'main') {
    return this.client.request<{ key: string }>('sessions.create', {
      displayName: 'New conversation',
      agentId,
      permissionMode: 'guarded',
      idempotencyKey: this.newId(),
    })
  }

  setModel(key: string, model: string) {
    return this.client.request('sessions.patch', { key, model: model || null })
  }

  rename(key: string, label: string) {
    return this.client.request('sessions.patch', { key, label: label.trim() })
  }

  async remove(key: string) {
    await this.client.request('sessions.delete', {
      key,
      deleteTranscript: true,
    })
    this.pending.delete(key)
  }

  stop(sessionKey: string, runId: string) {
    return this.client.request('chat.abort', { sessionKey, runId })
  }

  async send(sessionKey: string, outgoing: Draft, guarded = false) {
    const message = outgoing.text.trim()
    const signature = JSON.stringify({
      message,
      files: outgoing.attachments.map((file) => file.id),
    })
    const saved = this.pending.get(sessionKey)
    const delivery =
      saved?.signature === signature
        ? saved
        : { signature, key: outgoing.deliveryId || this.newId() }
    this.pending.set(sessionKey, delivery)
    const result = await this.client.request<{ runId?: string }>('chat.send', {
      sessionKey,
      message,
      idempotencyKey: delivery.key,
      ...(guarded ? { expectedPermissionMode: 'guarded' } : {}),
      ...(outgoing.attachments.length
        ? { attachments: outgoing.attachments.map(attachmentWire) }
        : {}),
    })
    if (this.pending.get(sessionKey) === delivery)
      this.pending.delete(sessionKey)
    return result
  }

  async fork(
    sessionKey: string,
    entryId: string,
  ): Promise<{ key: string; draft: Draft }> {
    const result = await this.client.request<{
      sessionKey: string
      editorText?: string
      editorAttachments?: { mimeType: string; data: string }[]
    }>('sessions.fork', { sessionKey, entryId })
    // The admitted engine does not consistently inherit permissions when forking.
    await this.client.request('sessions.patch', {
      key: result.sessionKey,
      permissionMode: 'guarded',
    })
    return {
      key: result.sessionKey,
      draft: {
        text: result.editorText || '',
        attachments: restoreAttachments(result.editorAttachments || []),
      },
    }
  }
}
