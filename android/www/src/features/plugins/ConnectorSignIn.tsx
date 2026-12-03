import { useState, useSyncExternalStore } from 'react'
import { connectorLogin, providerLogin } from '../../lib/providerAuth'
import { useGateway } from '../../product/hooks'
import { ProviderSignIn } from '../../product/ProviderSignIn'
import { completeReview, type PluginReview } from './plugins.service'

/** Only plugin-owned, operator-configured OAuth servers reported by canonical inspection are offered. */
export function ConnectorSignIn({ review }: { review: PluginReview }) {
  const connection = useGateway()
  const login = useSyncExternalStore(connectorLogin.subscribe, connectorLogin.snapshot)
  const modelLogin = useSyncExternalStore(providerLogin.subscribe, providerLogin.snapshot)
  const [selected, select] = useState(login.owner?.provider || '')
  const server = review.mcpAuth?.find(value => value.serverName === selected)
  const supported = ['mcp.authLogin', 'wizard.next', 'wizard.cancel'].every(method => connection.supported(method))
  const ready = completeReview(review) && review.plugin.enabled && connection.status === 'ready' && supported && !modelLogin.owner
  return <section aria-label="Connector accounts">
    <h3>MCP authorization</h3>
    {review.mcpAuth?.map(auth => <div key={auth.serverName}>
      <p className="fine-print">{auth.serverName} · {auth.state}</p>
      {['requires-authorization', 'pending-authorization', 'unauthenticated'].includes(auth.state) && <button className="secondary wide" disabled={!ready || !!login.owner && login.owner.provider !== auth.serverName} onClick={() => { if (!login.owner && login.phase === 'success') connectorLogin.connectionReset(); select(auth.serverName) }}>Sign in to {auth.serverName}</button>}
    </div>)}
    {!supported && <p className="fine-print">This engine does not expose browser sign-in for these connectors.</p>}
    {modelLogin.owner && <p className="fine-print">Finish or cancel your model-provider sign-in before connecting another account.</p>}
    {!!login.owner && !review.mcpAuth?.some(value => value.serverName === login.owner?.provider) && <p className="fine-print">Another connector sign-in is open. Return to that connector to resume or cancel it.</p>}
    {(server && ready || login.owner?.provider === selected) && selected && <ProviderSignIn provider={selected} option={{ id: selected, label: selected, kind: 'oauth' }} controller={connectorLogin} connector />}
    <p className="fine-print">Complete sign-in in your system browser, then return here. Refresh plugin details afterward to read the saved authorization state. Saved authorization does not grant extra tool permissions.</p>
  </section>
}
