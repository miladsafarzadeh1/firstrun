import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initAnalytics } from './lib/track'

// The app started, so any asset-recovery reload (see index.html) worked: reset it and tidy the URL.
try {
  sessionStorage.removeItem('firstrun-asset-reload')
  const u = new URL(window.location.href)
  if (u.searchParams.has('r')) {
    u.searchParams.delete('r')
    window.history.replaceState(null, '', u.pathname + u.search + u.hash)
  }
} catch {
  /* ignore */
}

// Optional, cookie-free analytics (GoatCounter or Plausible), enabled by build-time env vars.
initAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
