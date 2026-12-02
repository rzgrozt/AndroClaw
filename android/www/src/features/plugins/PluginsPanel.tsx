import { useState, useSyncExternalStore } from 'react'
import { Puzzle, RefreshCw, Search, Download, ShieldCheck } from 'lucide-react'
import { gateway } from '../../lib/gateway'
import { confirmAction } from '../../lib/confirmAction'
import { useGateway, useResource } from '../../product/hooks'
import { EmptyState, Segmented } from '../../product/ui/Primitives'
import { Sheet } from '../../product/ui/Sheet'
import { pluginOperations } from './plugins.operations'
import { capabilityGroups, completeReview, installReviewReady, credentialOwned, mutationNotice, PluginsService, type Plugin, type PluginCredential, type PluginReview, type PluginSearchEntry, type PluginTarget } from './plugins.service'

const service = new PluginsService(gateway)
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
const groupLabels: Record<string, string> = { tools: 'Tools', skills: 'Skills', channels: 'Channels', providers: 'Model providers', mcpServers: 'MCP servers', hooks: 'Hooks', cliCommands: 'Commands', cliBackends: 'CLI backends', contracts: 'Integration contracts', dangerousConfigFlags: 'Sensitive configuration flags' }

export function PluginsPanel() {
  const connection = useGateway()
  const operation = useSyncExternalStore(pluginOperations.subscribe, pluginOperations.snapshot)
  const [mode, setMode] = useState('installed')
  const [search, setSearch] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [revision, refresh] = useState(0)
  const [target, setTarget] = useState<PluginTarget | null>(null)
  const installed = useResource<{ plugins: Plugin[] }>('plugins.list', {}, revision + operation.revision)
  const results = useResource<{ results: PluginSearchEntry[] }>('plugins.search', { query: submitted, limit: 30 }, revision, { enabled: mode === 'discover' && !!submitted })
  const online = connection.status === 'ready'
  const plugins = (installed.data?.plugins || []).filter(plugin => `${plugin.name} ${plugin.id} ${plugin.description || ''}`.toLowerCase().includes(search.toLowerCase()))
  return <section className="plugins-panel">
    <div className="section-heading"><div><h2>Plugins</h2><p>Extend your assistant with capabilities managed by OpenClaw.</p></div>
      <button className="icon-button" aria-label="Refresh plugins" disabled={!online || operation.busy} onClick={() => refresh(value => value + 1)}><RefreshCw size={18} /></button>
    </div>
    <Segmented id="plugin-catalog-tabs" label="Plugin catalog" value={mode} onChange={value => { setMode(value); setSearch(''); setSubmitted('') }} options={[{ value: 'installed', label: 'On this phone', icon: Puzzle }, { value: 'discover', label: 'Discover', icon: Search }]} />
    {!target && operation.busy && <p className="inline-status" role="status"><span className="spinner" />{operation.label} You can leave this page; the operation continues.</p>}
    {!target && operation.error && <p className="error" role="alert">{operation.error}</p>}
    {!target && operation.notice && <p className="notice" role="status">{operation.notice}</p>}
    <form className="plugin-search" onSubmit={event => { event.preventDefault(); if (mode === 'discover' && search.trim()) setSubmitted(search.trim()) }}>
      <label className="search-field"><Search size={16} aria-hidden="true" /><input type="search" aria-label={mode === 'installed' ? 'Search local plugins' : 'Search plugin registry'} placeholder={mode === 'installed' ? 'Find a plugin' : 'Search the plugin registry'} value={search} maxLength={200} onChange={event => setSearch(event.target.value)} /></label>
      {mode === 'discover' && <button className="primary-button" type="submit" disabled={!online || !connection.supported('plugins.search') || !search.trim() || results.pending}>Search registry</button>}
    </form>
    {mode === 'installed' ? <>
      {installed.pending && <p className="inline-status" role="status">Reading plugins…</p>}
      {installed.error && <p className="error" role="alert">Plugin state is unavailable. Reconnect and refresh; the installed engine must support plugin management.</p>}
      {!installed.pending && !installed.error && !plugins.length && <EmptyState icon={Puzzle} title="No matching plugins">OpenClaw will list installed and bundled capabilities here.</EmptyState>}
      {plugins.map(plugin => <article className="surface-panel plugin-card" key={plugin.id}>
        <div className="section-heading"><h3>{plugin.name || plugin.id}</h3><span className="tag quiet">{plugin.state || 'Runtime status not reported'}</span></div>
        {plugin.description && <p>{plugin.description}</p>}<p className="fine-print">{plugin.id}{plugin.version ? ` · ${plugin.version}` : ''}{plugin.origin ? ` · ${plugin.origin}` : ''}</p>
        <button className="text-button" disabled={!online || !connection.supported('plugins.inspect')} onClick={() => setTarget({ pluginId: plugin.id })}>Manage plugin</button>
      </article>)}
    </> : <>
      <p className="fine-print">Searching sends your query to OpenClaw’s plugin registry. Installation requires a separate source and capability review.</p>
      {!connection.supported('plugins.search') && <p className="notice">Registry search is unavailable in this engine.</p>}
      {results.pending && <p className="inline-status" role="status">Searching the registry…</p>}
      {results.error && <p className="error" role="alert">The registry could not be read. Check the connection and retry.</p>}
      {!!submitted && !results.pending && !results.error && !results.data?.results.length && <p className="fine-print">No matching registry packages were reported.</p>}
      {results.data?.results.map(entry => <article className="surface-panel plugin-card" key={entry.package.name}>
        <h3>{entry.package.displayName || entry.package.name}</h3><p>{entry.package.summary}</p>
        <p className="fine-print">{entry.package.name} · {entry.package.latestVersion || 'No release reported'}{entry.package.isOfficial ? ' · Official registry listing' : ''}</p>
        <button className="text-button" disabled={!entry.package.latestVersion || !online || !connection.supported('plugins.inspect')} onClick={() => setTarget({ source: 'clawhub', packageName: entry.package.name, version: entry.package.latestVersion! })}><ShieldCheck size={15} /> Review release</button>
      </article>)}
    </>}
    <Sheet open={target !== null} onClose={() => setTarget(null)} title="Plugin details" description="Review the source, declared capabilities and current setup before making changes.">
      {target && <PluginDetails removable={'pluginId' in target && installed.data?.plugins.some(plugin => plugin.id === target.pluginId && plugin.removable === true) === true} key={`${JSON.stringify(target)}:${connection.epoch}`} target={target} />}
    </Sheet>
  </section>
}

function PluginDetails({ target, removable }: { target: PluginTarget; removable: boolean }) {
  const operation = useSyncExternalStore(pluginOperations.subscribe, pluginOperations.snapshot)
  const [revision, refresh] = useState(0)
  const resource = useResource<PluginReview>('plugins.inspect', target, revision + operation.revision, { timeoutMs: 60_000, resetOnRefresh: true })
  return <>
    {operation.busy && <p className="inline-status" role="status"><span className="spinner" />{operation.label}</p>}
    {operation.error && <p className="error" role="alert">{operation.error}</p>}
    {operation.notice && <p className="notice" role="status">{operation.notice}</p>}
    <button className="text-button" disabled={operation.busy || resource.pending || resource.status === 'offline' || resource.status === 'unavailable'} onClick={() => refresh(value => value + 1)}><RefreshCw size={15} /> Refresh review</button>
    {resource.pending && <p className="inline-status" role="status">Inspecting this plugin…</p>}
    {resource.error && <p className="error" role="alert">The plugin review could not be refreshed. Reconnect and try again.</p>}
    {resource.status === 'ready' && resource.data?.ok === true && <PluginReviewBody removable={removable} key={`${revision}:${operation.revision}`} review={resource.data} target={target} />}
  </>
}

function PluginReviewBody({ review, target, removable }: { review: PluginReview; target: PluginTarget; removable: boolean }) {
  const connection = useGateway()
  const operation = useSyncExternalStore(pluginOperations.subscribe, pluginOperations.snapshot)
  const [acknowledged, acknowledge] = useState(false)
  const [policyAcknowledged, acknowledgePolicy] = useState(false)
  const ready = connection.status === 'ready' && !operation.busy
  const complete = completeReview(review)
  const remote = 'source' in target
  const installReady = installReviewReady(target, review)
  const installable = remote || (!review.plugin.installed && review.source?.kind === 'official-catalog')
  async function enable() {
    const enabled = !review.plugin.enabled
    if (!await confirmAction({ title: enabled ? 'Enable this plugin?' : 'Disable this plugin?', description: enabled ? 'OpenClaw may load this plugin’s code and expose its reviewed capabilities. Existing allowlist policy will be preserved.' : 'Its capabilities may become unavailable to conversations and automations.', confirmLabel: enabled ? 'Enable plugin' : 'Disable plugin' })) return
    await pluginOperations.perform(enabled ? 'Enabling plugin…' : 'Disabling plugin…', async () => mutationNotice(await service.setEnabled(review, enabled, acknowledged)))
  }
  async function install() {
    if (!await confirmAction({ title: 'Install this reviewed release?', description: 'Plugin code will be downloaded and may run locally under OpenClaw’s existing enablement policy. Registry capability summaries are partial. OpenClaw checks the selected package and installation policy.', confirmLabel: 'Install release' })) return
    await pluginOperations.perform('Installing reviewed plugin release…', async () => mutationNotice(await service.install(target, review, acknowledged, policyAcknowledged)))
  }
  async function remove(keepFiles: boolean) {
    if (!await confirmAction({ title: 'Remove this plugin?', description: keepFiles ? 'Remove its registration and retain installed files. Conversations and automations may lose its capabilities.' : 'Remove its registration and installed plugin files through OpenClaw. This action cannot be undone.', confirmLabel: keepFiles ? 'Remove registration' : 'Remove plugin and files', destructive: true })) return
    await pluginOperations.perform('Removing plugin…', async () => mutationNotice(await service.uninstall(review, keepFiles)))
  }
  return <div className="plugin-review">
    <div><h3>{review.plugin.name || review.plugin.id}</h3><p>{review.plugin.description}</p><p className="fine-print">{review.plugin.id} · {review.plugin.version || 'Version not reported'} · {review.source?.kind || review.plugin.origin || 'Source not reported'}</p></div>
    {review.overview?.publisherName && <p className="fine-print">Publisher: {review.overview.publisherName}</p>}
    {review.source?.packageName && <p className="fine-print">Package: {review.source.packageName}</p>}
    {review.source?.integrity && <details><summary>Reviewed artifact integrity</summary><code className="plugin-integrity">{review.source.integrity}</code></details>}
    <p className="notice">Plugins can execute local code. These are declared capabilities, not a sandbox guarantee; OpenClaw retains tool permissions and approval controls.</p>
    <div className="plugin-capabilities">{capabilityGroups.map(group => {
      const items = strings(review.declared?.[group])
      return !!items.length && <details key={group}><summary>{groupLabels[group]} · {items.length}</summary><ul>{items.map((item, index) => <li key={`${item}:${index}`}>{item}</li>)}</ul></details>
    })}</div>
    {review.trust?.disposition && <p className="notice">Package review: {review.trust.disposition}{review.trust.pending ? ' · Pending' : ''}{review.trust.stale ? ' · Refresh required' : ''}</p>}
    {strings(review.trust?.reasons).map((reason, index) => <p className="fine-print" key={index}>{reason}</p>)}
    {!complete && <p className="notice">Activation requires a complete current package review and accepted policy. Registry summaries are partial; inspect the installed plugin and refresh after any pending checks.</p>}
    {(complete || installable && installReady) && <label className="plugin-consent"><input type="checkbox" checked={acknowledged} onChange={event => acknowledge(event.target.checked)} disabled={!ready} /> {complete ? 'I reviewed this plugin’s source and all declared capabilities.' : 'I trust this package source and authorize this selected release; its registry capability summary is partial.'}</label>}
    {installable && installReady && review.trust?.disposition !== undefined && review.trust.disposition !== 'clean' && <label className="plugin-consent"><input type="checkbox" checked={policyAcknowledged} onChange={event => acknowledgePolicy(event.target.checked)} disabled={!ready} /> I reviewed the package policy findings shown above.</label>}
    <div className="button-row">
      {installable && <button className="primary-button" disabled={!ready || !connection.supported('plugins.install') || !acknowledged || !installReady || (!!review.trust?.disposition && review.trust.disposition !== 'clean' && !policyAcknowledged)} onClick={() => void install()}><Download size={15} />{review.plugin.installed ? 'Update to reviewed release' : 'Install reviewed release'}</button>}
      {!remote && review.plugin.installed && <button className="primary-button" disabled={!ready || !connection.supported('plugins.setEnabled') || (!review.plugin.enabled && (!acknowledged || !complete))} onClick={() => void enable()}>{review.plugin.enabled ? 'Disable plugin' : 'Enable plugin'}</button>}
      {!remote && review.plugin.installed && removable && <>
        <button className="text-button" disabled={!ready || !connection.supported('plugins.uninstall')} onClick={() => void remove(true)}>Remove registration</button>
        <button className="text-button destructive" disabled={!ready || !connection.supported('plugins.uninstall')} onClick={() => void remove(false)}>Remove plugin and files</button>
      </>}
    </div>
    {review.plugin.installed && !!review.credentials?.length && <section className="plugin-credentials"><h3>Connection credentials</h3><p className="fine-print">Status indicates configuration presence, not a successful provider connection.</p>{review.credentials.map(field => <CredentialForm key={JSON.stringify(field.path)} review={review} field={field} />)}</section>}
    {!!review.mcpAuth?.length && <section><h3>MCP authorization</h3>{review.mcpAuth.map(auth => <p className="fine-print" key={auth.serverName}>{auth.serverName} · {auth.state}</p>)}<p className="fine-print">Browser authorization must be completed through the server’s supported account flow.</p></section>}
  </div>
}

function CredentialForm({ review, field }: { review: PluginReview; field: PluginCredential }) {
  const connection = useGateway()
  const operation = useSyncExternalStore(pluginOperations.subscribe, pluginOperations.snapshot)
  const [value, setValue] = useState('')
  const owned = credentialOwned(review, field.path)
  const ready = !operation.busy && completeReview(review) && connection.status === 'ready' && connection.supported('plugins.credentials.inspect') && connection.supported('config.get') && connection.supported('config.patch') && owned
  async function save(remove: boolean) {
    if (remove && !await confirmAction({ title: 'Remove the saved credential?', description: 'Only an inline credential in OpenClaw configuration can be removed here. Environment variables and secret references stay managed by their source.', confirmLabel: 'Remove credential', destructive: true })) return
    const ok = await pluginOperations.perform(remove ? 'Removing saved credential…' : 'Saving plugin credential…', async () => {
      await service.saveCredential(review, field, remove ? null : value)
      return 'The configuration change was saved to OpenClaw. Refresh readiness after reconnecting; the connection has not been tested.'
    })
    if (ok) setValue('')
  }
  return <form className="surface-panel plugin-credential" onSubmit={event => { event.preventDefault(); void save(false) }}>
    <label>{field.label}<input type="password" autoComplete="off" aria-label={`Credential for ${field.label}`} value={value} maxLength={16_384} onChange={event => setValue(event.target.value)} disabled={!ready} placeholder="Enter a new credential" /></label>
    <p className="fine-print">Reported state: {field.status}. Saved values are never loaded into this field.</p>
    {!completeReview(review) && <p className="fine-print">Credentials can be changed after this installed package’s review is current.</p>}
    {!owned && <p className="fine-print">Configure this field through its owning integration. This path cannot be safely changed here.</p>}
    <div className="button-row"><button type="submit" disabled={!ready || !value.trim()}>Save credential</button><button type="button" className="text-button" disabled={!ready} onClick={() => void save(true)}>Remove saved credential</button></div>
  </form>
}
