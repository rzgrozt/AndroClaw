import { useState } from 'react'
import {
  BrainCircuit,
  Search,
  Files,
  Puzzle,
  UserRound,
  Fingerprint,
  NotebookPen,
  FileText,
  ChevronDown,
  Download,
  Save,
  Trash2,
  Bot,
} from 'lucide-react'
import { native } from '../lib/native'
import { errorText } from './hooks'
import { PageHeader, IconTile, EmptyState, Segmented } from './ui/Primitives'
import { Sheet } from './ui/Sheet'
import { useMindController } from '../features/mind/useMindController'
import { MessageContent } from '../features/assistant/MessageContent'

export function Mind() {
  const {
    agentId,
    agents,
    files,
    selected,
    content,
    dirty,
    busy,
    filePending,
    readFailed,
    error,
    setError,
    notice,
    query,
    setQuery,
    results,
    openFile,
    closeFile,
    save,
    search,
    tab,
    setTab,
    skills,
    skillQuery,
    setSkillQuery,
    filteredSkills,
    changeAgent,
    clearFile,
    editContent,
  } = useMindController()
  const [mode, setMode] = useState('read')
  const labels: Record<string, string> = {
    'MEMORY.md': 'Long-term memory',
    'SOUL.md': 'Personality',
    'IDENTITY.md': 'Assistant identity',
    'USER.md': 'About you',
    'AGENTS.md': 'Working instructions',
    'BOOTSTRAP.md': 'First-run guidance',
  }
  const icons = {
    'MEMORY.md': BrainCircuit,
    'SOUL.md': Fingerprint,
    'USER.md': UserRound,
    'AGENTS.md': NotebookPen,
    'BOOTSTRAP.md': FileText,
  }
  return (
    <div className="page-content">
      <PageHeader
        eyebrow="A LITTLE MORE UNDERSTANDING"
        title="Mind"
        description="Memory, identity, and instructions for your assistant."
      />
      <div className="agent-select surface-panel">
        <IconTile icon={Bot} tone="violet" />
        <span>
          <small>Assistant workspace</small>
          <select
            aria-label="Assistant workspace"
            disabled={busy}
            value={agentId}
            onChange={(event) => void changeAgent(event.target.value)}
          >
            {agents.data?.agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.identity?.name || agent.name || agent.id}
              </option>
            )) || <option value="main">Main assistant</option>}
          </select>
        </span>
      </div>
      {error && !selected && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && !selected && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <form
        className="search-form"
        onSubmit={(event) => {
          event.preventDefault()
          void search()
        }}
      >
        <Search size={17} aria-hidden="true" />
        <input
          aria-label="Search memories"
          placeholder="Find a thought, a detail, a memory…"
          value={query}
          disabled={busy}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          className="primary"
          type="submit"
          disabled={busy || !query.trim()}
        >
          {busy && !selected ? <span className="spinner" /> : 'Search'}
        </button>
      </form>
      {results.length > 0 && (
        <section className="surface-panel">
          <div className="section-heading">
            <h2>Found in memory</h2>
            <span className="tag quiet">{results.length} results</span>
          </div>
          {results.map((result, index) => (
            <article className="list-item" key={index}>
              <h3>
                {result.path || 'Memory'}
                {result.startLine ? ` · line ${result.startLine}` : ''}
              </h3>
              <p className="selectable">{result.snippet || result.text}</p>
            </article>
          ))}
        </section>
      )}
      <Segmented
        id="mind-tabs"
        label="Mind view"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'files', label: 'Workspace', icon: Files },
          { value: 'skills', label: 'Skills', icon: Puzzle },
        ]}
      />
      {tab === 'files' ? (
        <section>
          <div className="section-heading">
            <div>
              <h2>What makes it yours</h2>
              <p>OpenClaw’s actual memory and identity files.</p>
            </div>
          </div>
          {files.error && (
            <p className="error" role="alert">
              {files.error}
            </p>
          )}
          {files.pending && (
            <div className="inline-status" role="status">
              <span className="spinner" />
              Reading your workspace…
            </div>
          )}
          <div className="file-grid">
            {files.data?.files.map((file) => (
              <button
                className="memory-tile"
                key={file.name}
                disabled={busy}
                onClick={() => {
                  setMode('read')
                  void openFile(file.name)
                }}
              >
                <IconTile
                  icon={icons[file.name as keyof typeof icons] || FileText}
                  tone={
                    file.name === 'SOUL.md'
                      ? 'violet'
                      : file.name === 'USER.md'
                        ? 'blue'
                        : ''
                  }
                />
                <span className="memory-tile-label">
                  <b>{labels[file.name] || file.name}</b>
                  <small>{file.name}</small>
                </span>
                <span className="file-state">
                  {file.missing
                    ? 'Create when you’re ready'
                    : 'Open to explore'}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section>
          <div className="section-heading">
            <div>
              <h2>A few more possibilities</h2>
              <p>Installed skills and their current eligibility.</p>
            </div>
          </div>
          <div className="search-field">
            <Search size={16} />
            <input
              aria-label="Search installed skills"
              type="search"
              placeholder="Search capabilities…"
              value={skillQuery}
              onChange={(event) => setSkillQuery(event.target.value)}
            />
          </div>
          {skills.error && (
            <p className="error" role="alert">
              {skills.error}
            </p>
          )}
          {skills.pending && (
            <div className="inline-status" role="status">
              <span className="spinner" />
              Loading installed skills…
            </div>
          )}
          {!skills.pending && filteredSkills.length === 0 && (
            <EmptyState
              icon={Puzzle}
              title={skillQuery ? 'No matching skills' : 'Room to grow'}
            >
              {skillQuery
                ? 'Try another name or a shorter search.'
                : 'Installed OpenClaw skills will appear here.'}
            </EmptyState>
          )}
          {filteredSkills.map((skill) => (
            <details
              className="skill-card surface-panel"
              key={skill.skillKey || skill.name}
            >
              <summary>
                <span>
                  <h3>{skill.name}</h3>
                </span>
                <span
                  className={`tag ${skill.disabled || !skill.eligible ? 'quiet' : ''}`}
                >
                  {skill.disabled
                    ? 'Disabled'
                    : skill.eligible
                      ? 'Available'
                      : 'Needs setup'}
                </span>
                <ChevronDown className="skill-chevron" size={15} />
              </summary>
              <p>{skill.description}</p>
            </details>
          ))}
        </section>
      )}
      <Sheet
        open={!!selected}
        onClose={() => {
          void closeFile()
        }}
        title={labels[selected] || selected || 'Workspace file'}
        description={`Changes are saved to ${selected} in your OpenClaw workspace.`}
        className="file-editor"
      >
        {filePending ? (
          <div className="inline-status" role="status">
            <span className="spinner" />
            Opening file…
          </div>
        ) : readFailed ? (
          <>
            <p className="error" role="alert">
              {error}
            </p>
            <button
              className="secondary wide"
              onClick={() => void openFile(selected)}
            >
              Retry opening file
            </button>
          </>
        ) : (
          <>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="notice" role="status">
                {notice}
              </p>
            )}
            <Segmented
              id="memory-file-view"
              label="Memory file view"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'read', label: 'Read' },
                { value: 'edit', label: 'Edit Markdown' },
              ]}
            />
            {mode === 'read' ? (
              <MessageContent
                text={
                  content ||
                  'This file is empty. Switch to Edit Markdown to add content.'
                }
              />
            ) : (
              <textarea
                aria-label={`Edit ${selected}`}
                value={content}
                rows={13}
                spellCheck={false}
                disabled={busy}
                onChange={(event) => editContent(event.target.value)}
              />
            )}
            <div className="button-row">
              <button
                className="primary"
                disabled={busy || !dirty}
                onClick={() => void save()}
              >
                <Save size={15} />
                Save changes
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void native('share', {
                    text: `# ${selected}\n\n${content}`,
                  }).catch((e) => setError(errorText(e)))
                }
              >
                <Download size={15} />
                Export
              </button>
              <button
                className="text-button danger"
                disabled={busy}
                onClick={() => void clearFile()}
              >
                <Trash2 size={14} />
                Clear contents
              </button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  )
}
