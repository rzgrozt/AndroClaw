import { useEffect, useRef, useState } from 'react'
import { native } from '../lib/native'
import { gateway } from '../lib/gateway'
import { prepareAttachments, type Draft } from '../lib/attachments'
import { errorText, type Model } from './hooks'

interface Props {
  draft: Draft
  change(update: (draft: Draft) => Draft): void
  busy: boolean
  online: boolean
  runId: string
  send(): void
  stop(): void
  models: Model[]
  model: string
  changeModel(model: string): void
  modelDisabled: boolean
  otherDraftBytes: number
}
export function ChatComposer(props: Props) {
  const picker = useRef<HTMLInputElement>(null)
  const [preparing, setPreparing] = useState(false)
  const [nativePreparing, setNativePreparing] = useState(false)
  const [dictating, setDictating] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const listener = (event: Event) => {
      const state = (event as CustomEvent<{ preparing: boolean; error?: string }>).detail
      setNativePreparing(state.preparing)
      if (state.error) setError(state.error)
    }
    window.addEventListener('native:attachment_state', listener)
    return () => window.removeEventListener('native:attachment_state', listener)
  }, [])
  async function attach(files: File[]) {
    if (!files.length) return
    setPreparing(true); setError('')
    try {
      const prepared = await prepareAttachments(files, props.draft.attachments, gateway.policy.attachments, props.otherDraftBytes)
      props.change(draft => ({ ...draft, attachments: [...draft.attachments, ...prepared] }))
    } catch (e) { setError(errorText(e)) } finally { setPreparing(false) }
  }
  async function dictate() {
    setDictating(true); setError('')
    try {
      const result = await native<{ status: string; text?: string }>('dictate', {}, 120_000)
      if (result.status === 'ok' && result.text) props.change(draft => ({ ...draft, text: [draft.text, result.text].filter(Boolean).join(' ').slice(0, 100_000) }))
      else if (result.status === 'unavailable') setError('No Android speech recognition app is available. You can also use the microphone on your keyboard.')
      else if (result.status === 'busy') setError('Another voice request is active. Finish it before starting again.')
    } catch (e) { setError(errorText(e)) } finally { setDictating(false) }
  }
  const locked = props.busy || preparing || nativePreparing || dictating
  return <>
    {error && <p className="error" role="alert">{error}</p>}
    {(preparing || nativePreparing || dictating) && <p className="fine-print" role="status">{preparing || nativePreparing ? 'Preparing your selected files…' : 'Dictating with your Android speech service…'}</p>}
    <form className="composer" onSubmit={e => { e.preventDefault(); if (!locked) props.send() }}>
      {props.draft.attachments.length > 0 && <ul className="attachment-list" aria-label="Message attachments">{props.draft.attachments.map(file => <li key={file.id}>
        {file.preview ? <img src={file.preview} alt="Selected attachment preview" /> : <span aria-hidden="true">↥</span>}
        <span><b>{file.fileName}</b><small>{Math.ceil(file.sizeBytes / 1024)} KB</small></span>
        <button className="icon-button" type="button" disabled={locked} aria-label={`Remove ${file.fileName}`} onClick={() => props.change(draft => ({ ...draft, attachments: draft.attachments.filter(item => item.id !== file.id) }))}>×</button>
      </li>)}</ul>}
      <textarea aria-label="Message your assistant" placeholder="A thought, a question, a little help…" value={props.draft.text} rows={2} maxLength={100_000} disabled={locked}
        onChange={e => props.change(draft => ({ ...draft, text: e.target.value }))}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !locked) { e.preventDefault(); props.send() } }} />
      <div className="composer-controls">
        <div className="composer-input-actions">
          <input ref={picker} type="file" multiple hidden aria-label="Select attachments" onChange={e => { const files = Array.from(e.target.files || []); e.target.value = ''; void attach(files) }} />
          <button className="icon-button" type="button" aria-label="Attach files or photos" disabled={locked} onClick={() => picker.current?.click()}>＋</button>
          <button className="icon-button voice-button" type="button" aria-label="Dictate a message" disabled={locked} onClick={() => void dictate()}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M6 11v1a6 6 0 0 0 12 0v-1M12 18v3M8 21h8" /></svg></button>
          <select aria-label="Conversation model" value={props.model} disabled={props.modelDisabled || locked} onChange={e => props.changeModel(e.target.value)}><option value="">Default model</option>{props.models.map(item => <option key={`${item.provider}/${item.id}`} value={`${item.provider}/${item.id}`}>{item.name || item.id}</option>)}</select>
        </div>
        {props.runId ? <button className="send-button" aria-label="Stop generation" type="button" disabled={!props.online || props.busy} onClick={props.stop}>■</button> : <button className="send-button" type="submit" aria-label="Send message" disabled={locked || (!props.draft.text.trim() && !props.draft.attachments.length) || !props.online}>↑</button>}
      </div>
    </form>
    <p className="composer-caption">{props.draft.attachments.length ? 'Selected files are sent to your chosen model with this message.' : 'Your workspace stays here. Your chosen model does the thinking.'}</p>
  </>
}
