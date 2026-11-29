import { useEffect, useState } from 'react'
import { bridge } from '../../lib/bridge'
import { errorText } from '../../product/hooks'
import { Sheet } from '../../product/ui/Sheet'

const notices = [
  { id: 'androclaw', name: 'AndroClaw source · MIT' },
  { id: 'lowlight', name: 'lowlight · MIT' },
  { id: 'highlight.js', name: 'highlight.js · BSD 3-Clause' },
]
interface AppInfo {
  versionName: string
  versionCode: number
  packageName: string
}

export function AboutPanel() {
  const [app] = useState(() => bridge.callJson<AppInfo>('getAppInfo'))
  const [selected, setSelected] = useState('')
  const [resource, setResource] = useState<{
    id: string
    text?: string
    error?: string
  }>({ id: '' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!selected) return
    const abort = new AbortController()
    let current = true
    void fetch(new URL(`./licenses/${selected}.txt`, location.href), {
      signal: abort.signal,
    })
      .then((response) => {
        if (!response.ok)
          throw new Error('This bundled notice could not be opened.')
        return response.text()
      })
      .then((text) => {
        if (current) setResource({ id: selected, text })
      })
      .catch((cause) => {
        if (current) setResource({ id: selected, error: errorText(cause) })
      })
    return () => {
      current = false
      abort.abort()
    }
  }, [selected, revision])
  const notice = resource.id === selected ? resource : undefined
  return (
    <section className="about-panel">
      <div className="surface-panel">
        <h2>AndroClaw</h2>
        <p>Your assistant, hosted on your device.</p>
        <dl className="about-metadata">
          <dt>App version</dt>
          <dd>
            {app
              ? `${app.versionName} (${app.versionCode})`
              : 'Available in the Android app'}
          </dd>
          <dt>Application ID</dt>
          <dd>{app?.packageName || 'Available in the Android app'}</dd>
        </dl>
        <button
          className="text-button"
          onClick={() => bridge.call('openSystemSettings', 'app_info')}
        >
          Android app information
        </button>
      </div>
      <div className="section-heading">
        <h2>Source & notices</h2>
      </div>
      <p className="fine-print">
        AndroClaw’s source license and the syntax renderer notices are bundled
        below. Runtime and other dependencies retain their own licenses,
        available with their source packages.
      </p>
      <div className="settings-list surface-panel">
        {notices.map((notice) => (
          <button
            className="setting-row"
            key={notice.id}
            onClick={() => {
              setSelected(notice.id)
              setResource({ id: '' })
            }}
          >
            <span className="setting-copy">
              <b>{notice.name}</b>
              <small>Read the bundled license</small>
            </span>
          </button>
        ))}
      </div>
      <button
        className="text-button"
        onClick={() =>
          bridge.call('openUrl', 'https://github.com/rzgrozt/AndroClaw')
        }
      >
        AndroClaw source & releases
      </button>
      <Sheet
        open={!!selected}
        onClose={() => setSelected('')}
        title={
          notices.find((notice) => notice.id === selected)?.name ||
          'License notice'
        }
      >
        {notice?.error ? (
          <>
            <p className="error" role="alert">
              {notice.error}
            </p>
            <button
              className="secondary"
              onClick={() => {
                setResource({ id: '' })
                setRevision((value) => value + 1)
              }}
            >
              Retry opening notice
            </button>
          </>
        ) : notice?.text !== undefined ? (
          <pre className="workspace-file-content">{notice.text}</pre>
        ) : (
          <p className="inline-status" role="status">
            <span className="spinner" />
            Opening notice…
          </p>
        )}
      </Sheet>
    </section>
  )
}
