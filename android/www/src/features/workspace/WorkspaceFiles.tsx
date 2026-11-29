import { useMemo } from 'react'
import { FileText, Folder, Download, ChevronRight } from 'lucide-react'
import { transferText, MAX_TRANSFER_TEXT_CHARS } from '../../lib/native'
import { errorText } from '../../product/hooks'
import { EmptyState, Segmented } from '../../product/ui/Primitives'
import { Sheet } from '../../product/ui/Sheet'
import { MessageContent } from '../assistant/MessageContent'
import { useWorkspaceFiles, type PreviewFile } from './useWorkspaceFiles'
const PAGE_SIZE = 100

function imageSource(file: PreviewFile): string {
  if (
    file.encoding !== 'base64' ||
    !/^image\/(?:png|jpeg|gif|webp|avif|bmp)$/.test(file.mimeType) ||
    file.size === undefined ||
    file.size > 5 * 1024 * 1024 ||
    file.content.length > 7 * 1024 * 1024 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(file.content)
  )
    return ''
  return `data:${file.mimeType};base64,${file.content}`
}

export function WorkspaceFiles({
  agentId,
  query,
  onNavigate,
}: {
  agentId: string
  query: string
  onNavigate(): void
}) {
  const {
    scoped,
    folder,
    resource,
    listing,
    visible,
    selected,
    mode,
    setMode,
    open,
    go,
    checkedPath,
    supported,
    setAssistantOnly,
    connection,
    active,
    file,
    offset,
    reload,
    previous,
    next,
    closePreview,
    failPreview,
  } = useWorkspaceFiles(agentId, query, onNavigate)
  const image = useMemo(() => (file ? imageSource(file) : ''), [file])
  const readableMarkdown =
    !!file && /\.md$/i.test(file.name) && file.content.length <= 200_000
  return (
    <section
      className="workspace-files"
      data-workspace-browser={scoped ? 'scoped' : 'assistant'}
    >
      <div className="section-heading">
        <div>
          <h2>{scoped ? 'Files & outputs' : 'Assistant files'}</h2>
          <p>
            {scoped
              ? 'Read from this assistant’s scoped workspace.'
              : 'Canonical memory and identity files. Edit these in Mind.'}
          </p>
        </div>
      </div>
      {scoped && (
        <nav className="workspace-breadcrumbs" aria-label="Workspace folders">
          <button onClick={() => go('')}>Workspace</button>
          {folder
            .split('/')
            .filter(Boolean)
            .map((part, index, parts) => (
              <span key={index}>
                <ChevronRight size={13} aria-hidden="true" />
                <button onClick={() => go(parts.slice(0, index + 1).join('/'))}>
                  {part}
                </button>
              </span>
            ))}
        </nav>
      )}
      {checkedPath === null && (
        <p className="error" role="alert">
          This workspace link is invalid or refers to a hidden/private file.
          Showing the root folder.
        </p>
      )}
      {resource.pending && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          Loading files…
        </p>
      )}
      {resource.error && (
        <>
          <p className="error" role="alert">
            {resource.error}
          </p>
          <button
            className="text-button"
            disabled={connection.status !== 'ready'}
            onClick={reload}
          >
            Retry loading files
          </button>
          {scoped && (
            <button
              className="text-button"
              onClick={() => {
                setAssistantOnly(true)
                go('')
              }}
            >
              View assistant files instead
            </button>
          )}
        </>
      )}
      {!scoped && supported && (
        <button className="text-button" onClick={() => setAssistantOnly(false)}>
          Browse the full workspace
        </button>
      )}
      {!resource.pending && !resource.error && !visible.length && (
        <EmptyState
          icon={Folder}
          title={query ? 'No matching files on this page' : 'No visible files'}
        >
          Hidden and runtime credential files are excluded from this browser.
        </EmptyState>
      )}
      <div className="settings-list surface-panel">
        {visible.map((entry) => (
          <button
            className="setting-row"
            key={entry.path}
            disabled={'missing' in entry && entry.missing === true}
            onClick={() => void open(entry)}
          >
            {entry.kind === 'directory' ? (
              <Folder size={20} aria-hidden="true" />
            ) : (
              <FileText size={20} aria-hidden="true" />
            )}
            <span className="setting-copy">
              <b>{entry.name}</b>
              <small>
                {entry.kind === 'directory'
                  ? 'Folder'
                  : 'missing' in entry && entry.missing
                    ? 'Not created yet'
                    : entry.size !== undefined
                      ? `${Math.ceil(entry.size / 1024)} KB`
                      : 'Open file'}
              </small>
            </span>
          </button>
        ))}
      </div>
      {scoped && listing.data && listing.data.totalEntries > PAGE_SIZE && (
        <div className="button-row">
          <button
            className="secondary"
            disabled={!offset || resource.pending}
            onClick={previous}
          >
            Previous files
          </button>
          <span className="fine-print">
            {offset + 1}–
            {Math.min(offset + PAGE_SIZE, listing.data.totalEntries)} of{' '}
            {listing.data.totalEntries}
          </span>
          <button
            className="secondary"
            disabled={
              offset + PAGE_SIZE >= listing.data.totalEntries ||
              resource.pending
            }
            onClick={next}
          >
            Next files
          </button>
        </div>
      )}
      <Sheet
        open={active && !!selected}
        onClose={closePreview}
        title={selected?.name || 'Workspace file'}
        description="Read from the selected assistant’s canonical workspace."
        className="workspace-preview"
      >
        {selected?.pending ? (
          <p className="inline-status" role="status">
            <span className="spinner" />
            Opening file…
          </p>
        ) : selected?.error ? (
          <p className="error" role="alert">
            {selected.error}
          </p>
        ) : file?.encoding === 'utf8' ? (
          <>
            {readableMarkdown && (
              <Segmented
                id="workspace-file-mode"
                label="File preview mode"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'preview', label: 'Read' },
                  { value: 'source', label: 'Source' },
                ]}
              />
            )}
            {readableMarkdown && mode === 'preview' ? (
              <MessageContent text={file.content || 'This file is empty.'} />
            ) : (
              <pre className="workspace-file-content">
                {file.content || 'This file is empty.'}
              </pre>
            )}
            {file.content.length > MAX_TRANSFER_TEXT_CHARS && (
              <p className="fine-print">
                This file exceeds the Android text export limit. Its source
                remains readable here.
              </p>
            )}
            <button
              className="secondary"
              disabled={
                !file.content || file.content.length > MAX_TRANSFER_TEXT_CHARS
              }
              onClick={() =>
                void transferText('share', file.content).catch((cause) =>
                  failPreview(file, errorText(cause)),
                )
              }
            >
              <Download size={16} />
              Export text
            </button>
          </>
        ) : image ? (
          <img
            className="workspace-image"
            src={image}
            alt={file?.name || 'Workspace image'}
            onError={() =>
              failPreview(
                file,
                'This image format could not be displayed on this device.',
              )
            }
          />
        ) : (
          file && (
            <p className="fine-print">
              This file cannot be previewed safely on this device.
            </p>
          )
        )}
      </Sheet>
    </section>
  )
}
