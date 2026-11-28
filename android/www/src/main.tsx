import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Router } from './lib/router'
import { ProductApp } from './product/ProductApp'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LocaleContext, getLocale } from './i18n'
import './styles/global.css'
import { consumeBack } from './lib/backNavigation'
import { applyAppearance } from './lib/appearance'

applyAppearance()

// Existing debt: entry file with a local component; moving it is a refactor with no behavior gain
// eslint-disable-next-line react-refresh/only-export-components
function Root() {
  const [locale] = useState(getLocale)
  return (
    <StrictMode>
      <LocaleContext.Provider value={locale}>
        <ErrorBoundary>
          <Router>
            <ProductApp />
          </Router>
        </ErrorBoundary>
      </LocaleContext.Provider>
    </StrictMode>
  )
}

window.__oc = { emit(type, data) { window.dispatchEvent(new CustomEvent('native:' + type, { detail: data })) }, back: consumeBack }

createRoot(document.getElementById('root')!).render(<Root />)
