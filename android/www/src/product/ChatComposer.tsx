import { useEffect, useRef, useState } from 'react'
import { Plus, Mic, ArrowUp, Square, X, File, Slash } from 'lucide-react'
import { native } from '../lib/native'
import { gateway } from '../lib/gateway'
import { prepareAttachments, type Draft } from '../lib/attachments'
import { errorText, type Model } from './hooks'
import { ModelPicker } from '../features/assistant/ModelPicker'

import { SlashCommandPicker, type SlashPickerHandle } from '../features/assistant/SlashCommandPicker'
import { insertCapability, slashQuery } from '../features/assistant/chatCapabilities'

interface Props {
  sessionKey: string
  draft: Draft
  change(update: (draft: Draft) => Draft): void
  busy: boolean
  online: boolean
  runId: string
  send(): void
  stop(): void
  models: Model[]
  modelsPending?: boolean
  modelsError?: string
  model: string
  changeModel(model: string): void
  modelDisabled: boolean
  otherDraftBytes: number
}
export function ChatComposer(props: Props) {
  const slashPicker = useRef<SlashPickerHandle>(null)
  const [browseCapabilities, setBrowseCapabilities] = useState(false)
  const [dismissedQuery, setDismissedQuery] = useState<string | null>(null)
  const [highlightedCapability, setHighlightedCapability] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [preparing, setPreparing] = useState(false)
  const [nativePreparing, setNativePreparing] = useState(false)
  const [dictating, setDictating] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!input.current) return
    input.current.style.height = 'auto'
    input.current.style.height = `${Math.min(input.current.scrollHeight, 150)}px`
  }, [props.draft.text])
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
  const query = slashQuery(props.draft.text)
  const showCapabilities = !locked && (browseCapabilities || (query !== null && dismissedQuery !== props.draft.text))
  function closeCapabilities() { setBrowseCapabilities(false); setDismissedQuery(props.draft.text); input.current?.focus() }
  function chooseCapability(insertion: string) {
    try {
      props.change(draft => ({ ...draft, text: insertCapability(draft.text, insertion) }))
      closeCapabilities()
      input.current?.focus()
    } catch {
      setError('Shorten your draft before adding a command or tool request.')
    }
  }
  return <>
    {showCapabilities && <SlashCommandPicker ref={slashPicker} sessionKey={props.sessionKey} query={query ?? ''}
      choose={chooseCapability} close={closeCapabilities} highlight={setHighlightedCapability} />}
    {error && <p className="error" role="alert">{error}</p>}
    {(preparing || nativePreparing || dictating) && <p className="fine-print" role="status">{preparing || nativePreparing ? 'Preparing your selected files…' : 'Dictating with your Android speech service…'}</p>}
    <form className="composer glass-chrome" onSubmit={e => { e.preventDefault(); if (!locked) props.send() }}>
      {props.draft.attachments.length > 0 && <ul className="attachment-list" aria-label="Message attachments">{props.draft.attachments.map(file => <li key={file.id}>
        {file.preview ? <img src={file.preview} alt="Selected attachment preview" /> : <File size={18} aria-hidden="true" />}
        <span><b>{file.fileName}</b><small>{Math.ceil(file.sizeBytes / 1024)} KB</small></span>
        <button className="icon-button" type="button" disabled={locked} aria-label={`Remove ${file.fileName}`} onClick={() => props.change(draft => ({ ...draft, attachments: draft.attachments.filter(item => item.id !== file.id) }))}><X size={16} /></button>
      </li>)}</ul>}
      <textarea ref={input} aria-label="Message your assistant" placeholder="Message AndroClaw…" value={props.draft.text} rows={2} maxLength={100_000} disabled={locked}
        aria-expanded={showCapabilities} aria-controls={showCapabilities ? 'assistant-capabilities' : undefined}
        aria-autocomplete="list" aria-activedescendant={showCapabilities && highlightedCapability ? highlightedCapability : undefined}
        onChange={e => { setDismissedQuery(null); props.change(draft => ({ ...draft, text: e.target.value })) }}
        onKeyDown={e => { if (showCapabilities && !e.nativeEvent.isComposing && !e.shiftKey && slashPicker.current?.key(e.key)) { e.preventDefault(); return } if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !locked) { e.preventDefault(); props.send() } }} />
      <div className="composer-controls">
        <div className="composer-input-actions">
          <button className="icon-button" type="button" aria-label="Browse skills and tools" aria-expanded={showCapabilities} disabled={locked}
            onClick={() => { if (showCapabilities) closeCapabilities(); else setBrowseCapabilities(true) }}><Slash size={18} /></button>
          <input ref={picker} type="file" multiple hidden aria-label="Select attachments" onChange={e => { const files = Array.from(e.target.files || []); e.target.value = ''; void attach(files) }} />
          <button className="icon-button" type="button" aria-label="Attach files or photos" disabled={locked} onClick={() => picker.current?.click()}><Plus size={20} /></button>
          <button className="icon-button voice-button" type="button" aria-label="Dictate a message" disabled={locked} onClick={() => void dictate()}><Mic size={19} aria-hidden="true" /></button>
          <ModelPicker models={props.models} value={props.model} disabled={props.modelDisabled || locked}
            pending={props.modelsPending} error={props.modelsError} onChange={props.changeModel} />
        </div>
        {props.runId ? <button className="send-button" aria-label="Stop generation" type="button" disabled={!props.online || props.busy} onClick={props.stop}><Square size={15} fill="currentColor" /></button> : <button className="send-button" type="submit" aria-label="Send message" disabled={locked || (!props.draft.text.trim() && !props.draft.attachments.length) || !props.online}><ArrowUp size={20} /></button>}
      </div>
    </form>
    <p className="composer-caption">{props.draft.attachments.length ? 'Selected files are sent to your chosen model with this message.' : 'Your workspace stays here. Your chosen model does the thinking.'}</p>
  </>
}
