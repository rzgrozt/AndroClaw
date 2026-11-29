import { Globe, RefreshCw } from 'lucide-react'
import { useRoute } from '../../lib/router'
import { EmptyState } from '../../product/ui/Primitives'
import { browserPageAddress } from './browser.service'
import { useBrowserController } from './useBrowserController'

export function BrowserPanel() {
  const { navigate } = useRoute()
  const { connection, resource, tabs, busy, error, control, refresh } =
    useBrowserController()
  const status = resource.data
  const disabled =
    busy ||
    resource.pending ||
    resource.refreshing ||
    !!resource.error ||
    connection.status !== 'ready'
  return (
    <section className="browser-panel">
      <div className="section-heading">
        <div>
          <h2>Agent browser</h2>
          <p>
            The engine’s browser on this device. Page content stays outside
            AndroClaw’s application WebView.
          </p>
        </div>
        <button
          className="icon-button"
          aria-label="Refresh browser state"
          disabled={
            busy ||
            resource.pending ||
            resource.refreshing ||
            connection.status !== 'ready' ||
            !connection.supported('browser.request')
          }
          onClick={refresh}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      {resource.pending && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          Reading browser state…
        </p>
      )}
      {(resource.error || error) && (
        <p className="error" role="alert">
          {error || resource.error}
        </p>
      )}
      {status && (
        <div className="surface-panel">
          <div className="section-heading">
            <h3>{status.profile}</h3>
            <span className="tag quiet">
              {status.running
                ? 'Running'
                : status.enabled
                  ? 'Stopped'
                  : 'Disabled in OpenClaw'}
            </span>
          </div>
          {status.detectError && <p className="error">{status.detectError}</p>}
          {!status.running &&
            !status.detectedBrowser &&
            !status.chosenBrowser && (
              <p className="fine-print">
                No compatible local browser was detected. Installing Playwright
                alone does not provide a working browser on Android.
              </p>
            )}
          {status.attachOnly && !status.running && (
            <p className="fine-print">
              This profile attaches to an existing browser. Start that browser
              through its configured host.
            </p>
          )}
          {status.running ? (
            <button
              className="secondary"
              disabled={disabled}
              onClick={() => void control('stop')}
            >
              {busy ? 'Updating…' : 'Stop browser'}
            </button>
          ) : (
            status.enabled &&
            !status.attachOnly &&
            !!(status.detectedBrowser || status.chosenBrowser) && (
              <button
                className="primary"
                disabled={disabled}
                onClick={() => void control('start')}
              >
                {busy ? 'Starting…' : 'Start browser'}
              </button>
            )
          )}
        </div>
      )}
      {tabs.pending && (
        <p className="inline-status" role="status">
          Reading open tabs…
        </p>
      )}
      {tabs.error && (
        <p className="error" role="alert">
          {tabs.error}
        </p>
      )}
      {tabs.data?.running && !tabs.data.tabs.length && (
        <EmptyState icon={Globe} title="No tabs reported">
          Tabs opened by the engine will appear here.
        </EmptyState>
      )}
      {status?.running &&
        tabs.data?.running &&
        tabs.data.tabs.map((tab) => (
          <article className="list-item" key={tab.targetId}>
            <h3>{tab.title || 'Untitled browser tab'}</h3>
            <p className="fine-print selectable">
              {browserPageAddress(tab.url)}
            </p>
          </article>
        ))}
      <button
        className="text-button"
        onClick={() => navigate('/settings/tools')}
      >
        Browser tools & runtime setup
      </button>
    </section>
  )
}
