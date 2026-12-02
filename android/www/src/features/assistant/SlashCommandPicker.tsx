import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { useGateway } from '../../product/hooks'
import { useBackHandler } from '../../lib/backNavigation'
import { usePageActive } from '../../app/lifecycle/PageActivity'
import { loadChatCapabilities, type ChatCapabilities, type CapabilityKind } from './chatCapabilities'

export interface SlashPickerHandle { key(key: string): boolean }
interface Props {
  sessionKey: string
  query: string
  choose(insertion: string): void
  close(): void
  highlight(id: string): void
}
const categories = ['all', 'command', 'skill', 'tool', 'plugin'] as const
const categoryLabels = ['All', 'Commands', 'Skills', 'Tools', 'Plugins']

const optionId = (id: string) => `chat-capability-${encodeURIComponent(id)}`

export const SlashCommandPicker = forwardRef<SlashPickerHandle, Props>(function SlashCommandPicker(props, ref) {
  const root = useRef<HTMLElement>(null)
  const gateway = useGateway()
  const active = usePageActive()
  const [revision, refresh] = useState(0)
  const [category, setCategory] = useState<'all' | CapabilityKind>('all')
  const [selection, setSelection] = useState({ query: '', category: '', index: 0 })
  const [resource, setResource] = useState<{ owner: string; data: ChatCapabilities }>()
  const [search, setSearch] = useState({ owner: props.query, value: props.query })
  const owner = `${gateway.epoch}:${props.sessionKey}:${revision}`
  useBackHandler(active, props.close)
  useEffect(() => {
    if (!active || gateway.status !== 'ready') return
    const controller = new AbortController()
    void loadChatCapabilities(gateway, method => gateway.supported(method), props.sessionKey, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResource({ owner, data }) })
      .catch(() => { /* Cancellation belongs to the previous page, connection or conversation. */ })
    return () => controller.abort()
  }, [active, owner, gateway, gateway.status, props.sessionKey])
  const data = resource?.owner === owner && gateway.status === 'ready' ? resource.data : undefined
  const searchValue = search.owner === props.query ? search.value : props.query
  const query = searchValue.toLowerCase()
  const visible = (data?.entries || []).filter(entry =>
    (category === 'all' || entry.kind === category) &&
    `${entry.label} ${entry.description} ${entry.detail}`.toLowerCase().includes(query))
  const shown = visible.slice(0, 100)
  const selectable = shown.filter(entry => entry.insertion)
  const selected = selection.query === query && selection.category === category ? selection.index : 0
  const index = Math.min(selected, Math.max(0, selectable.length - 1))
  const highlighted = selectable[index]?.id
  useEffect(() => { props.highlight(highlighted ? optionId(highlighted) : '') }, [highlighted, props.highlight])
  function handleKey(key: string): boolean {
      if (key === 'Escape') { props.close(); return true }
      if (key === 'Enter') {
        const entry = selectable[index]
        if (entry?.insertion) props.choose(entry.insertion)
        return true // Never submit a slash search while discovery is open or loading.
      }
      if (key !== 'ArrowDown' && key !== 'ArrowUp') return false
      const next = selectable.length ? (index + (key === 'ArrowDown' ? 1 : -1) + selectable.length) % selectable.length : 0
      setSelection({ query, category, index: next })
      const entry = selectable[next]
      if (entry) document.getElementById(optionId(entry.id))?.scrollIntoView({ block: 'nearest' })
      return true
  }
  useImperativeHandle(ref, () => ({ key: handleKey }))
  useEffect(() => {
    if (!active) return
    function outside(event: PointerEvent) {
      const target = event.target
      if (!(target instanceof Element) || root.current?.contains(target)) return
      if (target.closest('.composer textarea, .composer [aria-label="Browse skills and tools"]')) return
      props.close()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [active, props.close])
  return <section ref={root} className="slash-picker glass-chrome" aria-label="Skills, tools and plugin commands">
    <div className="slash-picker-heading">
      <div><strong>Skills & tools</strong><small>Choose to add to your message</small></div>
      <button type="button" className="icon-button" aria-label="Refresh skills and tools" onClick={() => refresh(value => value + 1)}><RefreshCw size={16} /></button>
      <button type="button" className="icon-button" aria-label="Close skills and tools" onClick={props.close}><X size={16} /></button>
    </div>
    <div className="slash-picker-tabs" role="group" aria-label="Capability categories">
      {categories.map((item, i) => <button type="button" key={item} aria-pressed={category === item} onClick={() => { setCategory(item) }}>{categoryLabels[i]}</button>)}
    </div>
    <input role="combobox" aria-expanded="true" aria-controls="assistant-capabilities" aria-autocomplete="list" aria-activedescendant={highlighted ? optionId(highlighted) : undefined} className="slash-picker-search" aria-label="Search skills and tools" placeholder="Search commands, skills, tools…" value={searchValue}
      onKeyDown={event => { if (!event.nativeEvent.isComposing && !event.shiftKey && handleKey(event.key)) event.preventDefault() }}
      onChange={event => { setSearch({ owner: props.query, value: event.target.value }); setSelection({ query: event.target.value.toLowerCase(), category, index: 0 }) }} />
    <div className="slash-picker-results" role="listbox" id="assistant-capabilities" aria-label="OpenClaw capabilities">
      {!data && <p className="fine-print" role="status">{gateway.status === 'ready' ? 'Discovering this assistant’s capabilities…' : 'Connect to OpenClaw to discover skills and tools.'}</p>}
      {data && !visible.length && <p className="fine-print">No matching capabilities. Check Skills in Workspace for disabled skills or missing dependencies.</p>}
      {shown.map(entry => <button type="button" role="option" aria-selected={entry.id === highlighted} id={optionId(entry.id)} key={entry.id}
        disabled={!entry.insertion} className="slash-picker-option" onPointerDown={event => event.preventDefault()}
        onClick={() => { if (entry.insertion) props.choose(entry.insertion) }}>
        <span><b>{entry.label}</b><em>{entry.kind === 'tool' ? 'Tool request' : entry.kind}</em></span>
        {entry.description && <small>{entry.description}</small>}<small>{entry.detail}</small>
      </button>)}
      {visible.length > shown.length && <p className="fine-print">Showing the first 100 matches. Narrow your search to find more.</p>}
    </div>
    {!!data?.warnings.length && <details className="slash-picker-status"><summary>Some discovery information is unavailable</summary>{data.warnings.map(warning => <p key={warning}>{warning}</p>)}</details>}
    <p className="slash-picker-footer">OpenClaw applies permissions when you send. Tool suggestions ask your assistant to use a tool.</p>
  </section>
})
