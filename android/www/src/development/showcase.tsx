import '../styles/global.css'
import '../styles/product.css'
import './showcase.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Router } from '../lib/router'
import { ProductApp } from '../product/ProductApp'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { LocaleContext } from '../i18n'
import { applyAppearance } from '../lib/appearance'
import { consumeBack } from '../lib/backNavigation'
import { Switch } from '../product/ui/Primitives'
import { scenarios, installFixtures, type Scenario } from './fixtures'

export function Showcase() {
  const [scenario, setScenario] = useState<Scenario>('Conversation')
  const [theme, setTheme] = useState('dark')
  const [width, setWidth] = useState('411')
  const [reduced, setReduced] = useState(false)
  const source = new URLSearchParams({ frame: '1', scenario, theme, reduced: reduced ? '1' : '0' })
  return <main className="showcase">
    <header className="showcase-toolbar">
      <div><h1>AndroClaw UI lab</h1><p>Isolated development fixtures · no Android build or model calls</p></div>
      <label>Scenario<select aria-label="Scenario" value={scenario} onChange={event => setScenario(event.target.value as Scenario)}>{scenarios.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Theme<select aria-label="Theme" value={theme} onChange={event => setTheme(event.target.value)}><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <label>Viewport<select aria-label="Viewport" value={width} onChange={event => setWidth(event.target.value)}><option value="320">Small phone · 320</option><option value="411">Phone · 411</option><option value="900">Tablet · 900</option><option value="1280">Large workspace · 1280</option></select></label>
      <label><input type="checkbox" checked={reduced} onChange={event => setReduced(event.target.checked)} />Reduced motion</label>
    </header>
    <div className="showcase-preview"><iframe title="Interactive AndroClaw preview" src={`showcase.html?${source}`} style={{ width: Number(width) }} /></div>
    <section className="showcase-foundations androclaw">
      <h2>Foundations</h2><p>Production semantic tokens and controls. Use the interactive preview for full pages, sheets, attachments, and model selection.</p>
      <div className="showcase-colors">{['canvas', 'ink', 'muted', 'accent', 'surface-solid', 'danger', 'warning'].map(token => <div key={token}><span style={{ background: `var(--${token})` }} />{token}</div>)}</div>
      <h2>Typography</h2><h3>A focused assistant</h3><p>Readable conversation text, clear labels, and a quiet hierarchy.</p><code>Canonical state belongs to OpenClaw.</code>
      <div className="button-row"><button className="primary">Primary</button><button className="secondary">Secondary</button><button className="primary" disabled>Disabled</button><button className="text-button danger">Destructive</button><Switch label="Example switch" checked={reduced} onChange={() => setReduced(value => !value)} /></div>
      <p className="inline-status"><span className="spinner" />Loading state</p><p className="error">A recoverable error with a clear next action.</p>
    </section>
  </main>
}

if (!import.meta.env.DEV) throw new Error('The UI showcase is development-only')
const query = new URLSearchParams(location.search)
const frame = query.get('frame') === '1'
if (frame) {
  const scenario = scenarios.find(value => value === query.get('scenario')) || 'Conversation'
  installFixtures(scenario)
  localStorage.setItem('androclaw.theme', query.get('theme') === 'light' ? 'light' : 'dark')
  localStorage.setItem('androclaw.reduceMotion', query.get('reduced') === '1' ? '1' : '0')
  applyAppearance()
  const destination = scenario === 'Scheduled results' || scenario === 'Approval required' ? '/activity'
    : scenario === 'Connected channels' ? '/workspace/integrations' : scenario.startsWith('Browser') ? '/workspace/browser'
    : scenario.includes('memory') ? '/mind' : scenario === 'Large file list' ? '/workspace'
      : scenario === 'Provider failure' ? '/settings/providers' : '/assistant'
  location.hash = destination
  window.__oc = { emit(type, data) { window.dispatchEvent(new CustomEvent(`native:${type}`, { detail: data })) }, back: consumeBack }
}
createRoot(document.getElementById('root')!).render(frame
  ? <LocaleContext.Provider value="en"><ErrorBoundary><Router><ProductApp /></Router></ErrorBoundary></LocaleContext.Provider>
  : <Showcase />)
