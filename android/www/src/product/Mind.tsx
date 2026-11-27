import { useRef, useState } from 'react'
import { gateway } from '../lib/gateway'
import { native } from '../lib/native'
import { useResource, errorText } from './hooks'

interface WorkspaceFile { name: string; missing?: boolean; content?: string; size?: number }
interface Agent { id: string; name?: string; identity?: { name?: string } }
export function Mind() {
  const [agentId, setAgentId] = useState('main')
  const ownerRef = useRef(agentId)
  ownerRef.current = agentId
  const fileGeneration = useRef(0)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState('')
  const [content, setContent] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ path?: string; snippet?: string; text?: string; startLine?: number }[]>([])
  const agents = useResource<{ agents: Agent[] }>('agents.list', {}, revision)
  const files = useResource<{ files: WorkspaceFile[] }>('agents.files.list', { agentId }, revision)
  const skills = useResource<{ skills?: { name: string; description?: string; disabled?: boolean; eligible?: boolean; skillKey?: string }[] }>('skills.status', { agentId }, revision)
  const labels: Record<string, string> = { 'MEMORY.md': 'What stays with me', 'SOUL.md': 'Identity & personality', 'USER.md': 'A little about you', 'AGENTS.md': 'Standing instructions', 'BOOTSTRAP.md': 'First-run guidance' }
  async function openFile(name: string) {
    if (dirty && !window.confirm('Discard your unsaved changes?')) return
    setBusy(true); setError(''); setNotice('')
    const owner = agentId
    const generation = ++fileGeneration.current
    try {
      const result = await gateway.request<{ file: WorkspaceFile }>('agents.files.get', { agentId: owner, name })
      if (owner === ownerRef.current && generation === fileGeneration.current) { setSelected(name); setContent(result.file.content || ''); setDirty(false) }
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function save(value = content) {
    setBusy(true); setError('')
    try {
      await gateway.request('agents.files.set', { agentId, name: selected, content: value })
      setContent(value); setDirty(false); setNotice('Saved in your OpenClaw workspace.'); setRevision(v => v + 1)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function search() {
    if (!query.trim()) return
    setBusy(true); setError('')
    try {
      const result = await gateway.request<{ results?: typeof results }>('memory.search', { agentId, query: query.trim(), maxResults: 20 })
      setResults(result.results || []); if (!result.results?.length) setNotice('No matching memories were returned. Memory indexing may require a configured embedding model.')
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <div className="page-content">
    <div className="page-intro"><p className="eyebrow">A FAMILIAR THREAD, OVER TIME</p><h1>A place<br />to <em>remember.</em></h1><p>See what your assistant carries with it. Shape it together.</p></div>
    <label>Assistant<select disabled={busy} value={agentId} onChange={e => { if (!dirty || window.confirm('Discard your unsaved changes?')) { setAgentId(e.target.value); setSelected(''); setDirty(false); setResults([]) } }}>{agents.data?.agents.map(agent => <option key={agent.id} value={agent.id}>{agent.identity?.name || agent.name || agent.id}</option>) || <option value="main">Main assistant</option>}</select></label>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}
    <section><h2>A thought to find</h2><form className="search-form" onSubmit={e => { e.preventDefault(); void search() }}><input aria-label="Search memories" placeholder="Search memories…" value={query} onChange={e => setQuery(e.target.value)} /><button className="secondary" type="submit" disabled={busy}>Search</button></form>{results.map((result, index) => <article className="list-item" key={index}><b>{result.path || 'Memory'}{result.startLine ? ` · line ${result.startLine}` : ''}</b><p className="selectable">{result.snippet || result.text}</p></article>)}</section>
    <section><h2>The things that make it yours</h2>{files.error && <p className="error">{files.error}</p>}{files.data?.files.map(file => <button className="file-row" key={file.name} disabled={busy} onClick={() => void openFile(file.name)}><span className="file-symbol" aria-hidden="true">{file.name === 'MEMORY.md' ? '✳' : '≡'}</span><span><b>{labels[file.name] || file.name}</b><small>{file.name}{file.missing ? ' · not created yet' : ''}</small></span><span>↗</span></button>)}</section>
    {selected && <section className="file-editor"><div className="section-heading"><h2>{labels[selected] || selected}</h2><button className="text-button" onClick={() => { if (!dirty || window.confirm('Discard unsaved changes?')) { setSelected(''); setDirty(false) } }}>Close</button></div><p className="fine-print">This edits the actual {selected} file used by OpenClaw.</p><textarea aria-label={`Edit ${selected}`} value={content} rows={14} spellCheck={false} onChange={e => { setContent(e.target.value); setDirty(true); setNotice('') }} /><div className="button-row"><button className="primary" disabled={busy || !dirty} onClick={() => void save()}>Save changes</button><button className="secondary" disabled={busy} onClick={() => void native('share', { text: `# ${selected}\n\n${content}` }).catch(e => setError(errorText(e)))}>Export</button><button className="text-button danger" disabled={busy} onClick={() => { if (window.confirm(`Clear the contents of ${selected}?`)) void save('') }}>Clear contents</button></div></section>}
    <section><h2>Ways to lend a hand</h2><p className="fine-print">Skills installed in this OpenClaw environment. Eligibility comes from the engine.</p>{skills.error && <p className="error">{skills.error}</p>}{skills.data?.skills?.length === 0 && <p className="muted">No skills are installed.</p>}{skills.data?.skills?.map(skill => <article className="list-item" key={skill.skillKey || skill.name}><div className="section-heading"><h3>{skill.name}</h3><span className="tag">{skill.disabled ? 'Disabled' : skill.eligible ? 'Available' : 'Needs setup'}</span></div><p>{skill.description}</p></article>)}</section>
  </div>
}
