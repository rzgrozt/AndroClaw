import { useDeferredValue, useRef, useState } from 'react'
import { BrainCircuit, Search, Files, Puzzle, UserRound, Fingerprint, NotebookPen, FileText, ChevronDown, Download, Save, Trash2, Bot } from 'lucide-react'
import { gateway } from '../lib/gateway'
import { native } from '../lib/native'
import { confirmAction } from '../lib/confirmAction'
import { useResource, errorText } from './hooks'
import { PageHeader, IconTile, EmptyState, Segmented } from './ui/Primitives'
import { Sheet } from './ui/Sheet'

interface WorkspaceFile { name: string; missing?: boolean; content?: string; size?: number }
interface Agent { id: string; name?: string; identity?: { name?: string } }
export function Mind() {
  const [agentId, setAgentId] = useState('main')
  const ownerRef = useRef(agentId); ownerRef.current = agentId
  const fileGeneration = useRef(0)
  const [revision, setRevision] = useState(0)
  const [tab, setTab] = useState('files')
  const [selected, setSelected] = useState('')
  const [content, setContent] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [filePending, setFilePending] = useState(false)
  const [readFailed, setReadFailed] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [skillQuery, setSkillQuery] = useState('')
  const deferredSkillQuery = useDeferredValue(skillQuery)
  const [results, setResults] = useState<{ path?: string; snippet?: string; text?: string; startLine?: number }[]>([])
  const agents = useResource<{ agents: Agent[] }>('agents.list', {}, revision)
  const files = useResource<{ files: WorkspaceFile[] }>('agents.files.list', { agentId }, revision)
  const skills = useResource<{ skills?: { name: string; description?: string; disabled?: boolean; eligible?: boolean; skillKey?: string }[] }>('skills.status', { agentId }, revision)
  const labels: Record<string, string> = { 'MEMORY.md': 'Long-term memory', 'SOUL.md': 'Identity & personality', 'USER.md': 'Your profile', 'AGENTS.md': 'Instructions', 'BOOTSTRAP.md': 'First-run guidance' }
  const icons = { 'MEMORY.md': BrainCircuit, 'SOUL.md': Fingerprint, 'USER.md': UserRound, 'AGENTS.md': NotebookPen, 'BOOTSTRAP.md': FileText }
  async function discardChanges() { return !dirty || await confirmAction({ title: 'Discard unsaved changes?', description: 'Your edits to this workspace file have not been saved.', confirmLabel: 'Discard edits', destructive: true }) }
  async function openFile(name: string) {
    if (busy || !await discardChanges()) return
    const owner = agentId; const generation = ++fileGeneration.current
    setSelected(name); setContent(''); setDirty(false); setBusy(true); setFilePending(true); setReadFailed(false); setError(''); setNotice('')
    try {
      const result = await gateway.request<{ file: WorkspaceFile }>('agents.files.get', { agentId: owner, name })
      if (owner === ownerRef.current && generation === fileGeneration.current) setContent(result.file.content || '')
    } catch (e) { if (generation === fileGeneration.current) { setError(errorText(e)); setReadFailed(true) } }
    finally { setBusy(false); setFilePending(false) }
  }
  async function closeFile() { if (await discardChanges()) { fileGeneration.current++; setSelected(''); setDirty(false); setError('') } }
  async function save(value = content) {
    if (busy) return
    setBusy(true); setError('')
    try { await gateway.request('agents.files.set', { agentId, name: selected, content: value }); setContent(value); setDirty(false); setNotice('Saved in your OpenClaw workspace.'); setRevision(v => v + 1) }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function search() {
    if (!query.trim() || busy) return
    setBusy(true); setError(''); setNotice('')
    try { const result = await gateway.request<{ results?: typeof results }>('memory.search', { agentId, query: query.trim(), maxResults: 20 }); setResults(result.results || []); if (!result.results?.length) setNotice('No matching memories were returned. Memory search may need an embedding model configured in OpenClaw.') }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const filteredSkills = (skills.data?.skills || []).filter(skill => `${skill.name} ${skill.description}`.toLowerCase().includes(deferredSkillQuery.toLowerCase()))
  return <div className="page-content">
    <PageHeader eyebrow="A LITTLE MORE UNDERSTANDING" title="Mind" description="The memories, preferences, and capabilities that make your assistant yours." />
    <div className="agent-select surface-panel"><IconTile icon={Bot} tone="violet" /><span><small>Assistant workspace</small><select aria-label="Assistant workspace" disabled={busy} value={agentId} onChange={async event => { const next = event.target.value; if (await discardChanges()) { fileGeneration.current++; setAgentId(next); setSelected(''); setDirty(false); setResults([]); setNotice(''); setError('') } }}>{agents.data?.agents.map(agent => <option key={agent.id} value={agent.id}>{agent.identity?.name || agent.name || agent.id}</option>) || <option value="main">Main assistant</option>}</select></span></div>
    {error && !selected && <p className="error" role="alert">{error}</p>}{notice && !selected && <p className="notice" role="status">{notice}</p>}
    <form className="search-form" onSubmit={event => { event.preventDefault(); void search() }}><Search size={17} aria-hidden="true" /><input aria-label="Search memories" placeholder="Find a thought, a detail, a memory…" value={query} disabled={busy} onChange={e => setQuery(e.target.value)} /><button className="primary" type="submit" disabled={busy || !query.trim()}>{busy && !selected ? <span className="spinner" /> : 'Search'}</button></form>
    {results.length > 0 && <section className="surface-panel"><div className="section-heading"><h2>Found in memory</h2><span className="tag quiet">{results.length} results</span></div>{results.map((result, index) => <article className="list-item" key={index}><h3>{result.path || 'Memory'}{result.startLine ? ` · line ${result.startLine}` : ''}</h3><p className="selectable">{result.snippet || result.text}</p></article>)}</section>}
    <Segmented id="mind-tabs" label="Mind view" value={tab} onChange={setTab} options={[{ value: 'files', label: 'Workspace', icon: Files }, { value: 'skills', label: 'Skills', icon: Puzzle }]} />
    {tab === 'files' ? <section><div className="section-heading"><div><h2>What makes it yours</h2><p>OpenClaw’s actual memory and identity files.</p></div></div>{files.error && <p className="error" role="alert">{files.error}</p>}{files.pending && <div className="inline-status" role="status"><span className="spinner" />Reading your workspace…</div>}<div className="file-grid">{files.data?.files.map(file => <button className="memory-tile" key={file.name} disabled={busy} onClick={() => void openFile(file.name)}><IconTile icon={icons[file.name as keyof typeof icons] || FileText} tone={file.name === 'SOUL.md' ? 'violet' : file.name === 'USER.md' ? 'blue' : ''} /><span className="memory-tile-label"><b>{labels[file.name] || file.name}</b><small>{file.name}</small></span><span className="file-state">{file.missing ? 'Create when you’re ready' : 'Open to explore'}</span></button>)}</div></section> : <section><div className="section-heading"><div><h2>A few more possibilities</h2><p>Installed skills and their current eligibility.</p></div></div><div className="search-field"><Search size={16} /><input aria-label="Search installed skills" type="search" placeholder="Search capabilities…" value={skillQuery} onChange={event => setSkillQuery(event.target.value)} /></div>{skills.error && <p className="error" role="alert">{skills.error}</p>}{skills.pending && <div className="inline-status" role="status"><span className="spinner" />Loading installed skills…</div>}{!skills.pending && filteredSkills.length === 0 && <EmptyState icon={Puzzle} title={skillQuery ? 'No matching skills' : 'Room to grow'}>{skillQuery ? 'Try another name or a shorter search.' : 'Installed OpenClaw skills will appear here.'}</EmptyState>}{filteredSkills.map(skill => <details className="skill-card surface-panel" key={skill.skillKey || skill.name}><summary><span><h3>{skill.name}</h3></span><span className={`tag ${skill.disabled || !skill.eligible ? 'quiet' : ''}`}>{skill.disabled ? 'Disabled' : skill.eligible ? 'Available' : 'Needs setup'}</span><ChevronDown className="skill-chevron" size={15} /></summary><p>{skill.description}</p></details>)}</section>}
    <Sheet open={!!selected} onClose={() => { void closeFile() }} title={labels[selected] || selected || 'Workspace file'} description={`Changes are saved to ${selected} in your OpenClaw workspace.`} className="file-editor">
      {filePending ? <div className="inline-status" role="status"><span className="spinner" />Opening file…</div> : readFailed ? <><p className="error" role="alert">{error}</p><button className="secondary wide" onClick={() => void openFile(selected)}>Retry opening file</button></> : <>{error && <p className="error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}<textarea aria-label={`Edit ${selected}`} value={content} rows={13} spellCheck={false} disabled={busy} onChange={e => { setContent(e.target.value); setDirty(true); setNotice('') }} /><div className="button-row"><button className="primary" disabled={busy || !dirty} onClick={() => void save()}><Save size={15} />Save changes</button><button className="secondary" disabled={busy} onClick={() => void native('share', { text: `# ${selected}\n\n${content}` }).catch(e => setError(errorText(e)))}><Download size={15} />Export</button><button className="text-button danger" disabled={busy} onClick={async () => { if (await confirmAction({ title: 'Clear this file?', description: `All content in ${selected} will be removed from the workspace. This cannot be undone.`, confirmLabel: 'Clear contents', destructive: true })) void save('') }}><Trash2 size={14} />Clear contents</button></div></>}
    </Sheet>
  </div>
}
