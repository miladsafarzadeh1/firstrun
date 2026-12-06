import { ProductHuntBadge } from './components/ProductHuntBadge'
import { useEffect } from 'react'
import { useRoute, useSettings } from './lib/hooks'
import { pageview, track } from './lib/track'
import { isMockMode } from './lib/settings'
import { BrandMark, Icon, ToastHost } from './components/ui'
import { ThemeToggle } from './components/ThemeToggle'
import { Landing } from './pages/Landing'
import { Dashboard } from './pages/Dashboard'
import { NewAudit } from './pages/NewAudit'
import { AuditPage } from './pages/AuditPage'
import { Settings } from './pages/Settings'
import { Privacy } from './pages/Privacy'
import { LibraryAudit, LibraryList, useLibraryIndex } from './pages/Library'

export default function App() {
  const route = useRoute()
  const { hasKey } = useSettings()
  const mock = isMockMode()
  const [first, second] = route.parts
  const library = useLibraryIndex()

  useEffect(() => {
    pageview(window.location.hash)
    if (first === 'audit' && second?.startsWith('sample-')) track('Sample opened', { sample: second.replace(/^sample-/, '') })
  }, [route.path, first, second])

  let page
  if (!first) page = <Landing />
  else if (first === 'audits') page = <Dashboard />
  else if (first === 'new') page = <NewAudit fromId={route.query.get('from') || undefined} />
  else if (first === 'audit' && second) page = <AuditPage id={second} />
  else if (first === 'settings') page = <Settings />
  else if (first === 'privacy') page = <Privacy />
  else if (first === 'library') page = second ? <LibraryAudit slug={second} /> : <LibraryList />
  else
    page = (
      <div className="page narrow stack">
        <h2>Page not found</h2>
        <p className="muted">This link does not point to anything in FirstRun.</p>
        <p>
          <a className="btn" href="#/">
            Go to the home page
          </a>
        </p>
      </div>
    )

  const cur = (p: string) => (first === p ? 'page' : undefined)

  return (
    <>
      <a
        href="#main"
        className="sr-only"
        onClick={(e) => {
          // Hash routing: a plain #main link would be read as a route.
          e.preventDefault()
          const m = document.getElementById('main')
          m?.setAttribute('tabindex', '-1')
          m?.focus()
        }}
      >
        Skip to content
      </a>
      <header className="topbar no-print">
        <div className="topbar-inner">
          <a className="brand" href="#/">
            <BrandMark />
            FirstRun
          </a>
          {mock && <span className="tag tag-medium">Mock mode</span>}
          <nav className="nav" aria-label="Main">
            {!!library?.length && (
              <a href="#/library" aria-current={cur('library')} className="hide-sm">
                Library
              </a>
            )}
            <a href="#/audits" aria-current={cur('audits') || cur('audit')}>
              Audits
            </a>
            <a href="#/settings" aria-current={cur('settings')} className="key-pill" title={hasKey ? 'API key saved' : 'No API key yet'}>
              <span className={`key-ico ${hasKey || mock ? 'has-key' : ''}`} aria-hidden>
                <Icon name="key" size={15} />
              </span>
              <span className="hide-sm">Settings</span>
              <span className="sr-only">{hasKey ? '(API key saved)' : '(no API key)'}</span>
            </a>
            <ThemeToggle />
            <a href="#/new" aria-current={cur('new')} className="btn btn-cta nav-cta" title="New audit" onClick={() => track('New audit clicked', { where: 'nav' })}>
              <Icon name="plus" />
              <span className="nav-cta-label">New audit</span>
            </a>
          </nav>
        </div>
      </header>
      <main id="main">{page}</main>
      <footer className="site no-print">
        <div className="inner">
          <span>
            FirstRun is free and runs in your browser. Made by{' '}
            <a href="https://milaad.net" target="_blank" rel="noreferrer">
              Milad Safarzadeh
            </a>
            .
          </span>
          <span className="row" style={{ gap: 16 }}>
            <a href="#/privacy">Privacy</a>
            {!!library?.length && <a href="#/library">Library</a>}
            <a href="#/audit/sample-taskloom-v1">Sample audit</a>
            <ProductHuntBadge where="footer" />
          </span>
        </div>
      </footer>
      <ToastHost />
    </>
  )
}
