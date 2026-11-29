import { Plug, RefreshCw } from 'lucide-react'
import { EmptyState } from '../../product/ui/Primitives'
import { channelState } from './integrations.service'
import { useIntegrationsController } from './useIntegrationsController'

export function IntegrationsPanel() {
  const { connection, resource, busy, error, act, refresh } =
    useIntegrationsController()
  const channels = resource.data?.channelOrder || []
  const disabled =
    busy ||
    resource.pending ||
    resource.refreshing ||
    !!resource.error ||
    connection.status !== 'ready'
  return (
    <section className="integrations-panel">
      <div className="section-heading">
        <div>
          <h2>Connected channels</h2>
          <p>Accounts reported by your installed OpenClaw channel plugins.</p>
        </div>
        <button
          className="icon-button"
          aria-label="Check connections"
          disabled={
            busy ||
            resource.pending ||
            resource.refreshing ||
            connection.status !== 'ready' ||
            !connection.supported('channels.status')
          }
          onClick={refresh}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      {resource.pending && (
        <p className="inline-status" role="status">
          <span className="spinner" />
          Reading connections…
        </p>
      )}
      {resource.refreshing && (
        <p className="inline-status" role="status">
          Checking connection state…
        </p>
      )}
      {(error || resource.error) && (
        <p className="error" role="alert">
          {error || resource.error}
        </p>
      )}
      {resource.data?.partial && (
        <p className="notice" role="status">
          Some plugins did not return a complete status. Refresh to try again.
        </p>
      )}
      {!resource.pending && !resource.error && !channels.length && (
        <EmptyState icon={Plug} title="No channels reported">
          Installed channel plugins will appear here when OpenClaw returns them.
        </EmptyState>
      )}
      {channels.map((channel) => (
        <article className="surface-panel integration-card" key={channel}>
          <h3>{resource.data?.channelLabels[channel] || channel}</h3>
          {!resource.data?.channelAccounts[channel]?.length && (
            <p className="fine-print">No accounts reported for this channel.</p>
          )}
          {resource.data?.channelAccounts[channel]?.map((account) => (
            <div className="list-item" key={account.accountId}>
              <div className="section-heading">
                <b>{account.name || account.accountId}</b>
                <span className="tag quiet">{channelState(account)}</span>
              </div>
              {account.lastError && (
                <p className="error" role="alert">
                  {account.lastError}
                </p>
              )}
              {resource.data?.statusIssues
                ?.filter(
                  (issue) =>
                    issue.channel === channel &&
                    issue.accountId === account.accountId,
                )
                .map((issue, index) => (
                  <p className="notice" key={index}>
                    {issue.message}
                    {issue.fix ? ` ${issue.fix}` : ''}
                  </p>
                ))}
              <details>
                <summary>Access & activity</summary>
                <p className="fine-print">Account: {account.accountId}</p>
                {account.dmPolicy && (
                  <p className="fine-print">
                    Direct message policy: {account.dmPolicy}
                  </p>
                )}
                {account.lastInboundAt && (
                  <p className="fine-print">
                    Last incoming activity:{' '}
                    {new Date(account.lastInboundAt).toLocaleString()}
                  </p>
                )}
                {account.lastOutboundAt && (
                  <p className="fine-print">
                    Last outgoing activity:{' '}
                    {new Date(account.lastOutboundAt).toLocaleString()}
                  </p>
                )}
                <p className="fine-print">
                  Authentication and detailed permissions are owned by the
                  channel plugin. This view does not expand its access.
                </p>
              </details>
              <div className="button-row">
                {account.configured === true && account.enabled !== false && (
                  <button
                    className="text-button"
                    disabled={
                      disabled ||
                      !connection.supported(
                        account.running ? 'channels.stop' : 'channels.start',
                      )
                    }
                    onClick={() =>
                      void act(
                        account.running ? 'stop' : 'start',
                        channel,
                        account.accountId,
                      )
                    }
                  >
                    {account.running ? 'Pause connection' : 'Resume connection'}
                  </button>
                )}
                {account.linked === true &&
                  connection.supported('channels.logout') && (
                    <button
                      className="text-button danger"
                      disabled={disabled}
                      onClick={() =>
                        void act('logout', channel, account.accountId)
                      }
                    >
                      Sign out
                    </button>
                  )}
              </div>
            </div>
          ))}
        </article>
      ))}
    </section>
  )
}
