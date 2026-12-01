import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Optional, cookie-free analytics. Set VITE_PLAUSIBLE_DOMAIN at build time to enable.
const plausible = import.meta.env.VITE_PLAUSIBLE_DOMAIN as string | undefined
if (plausible) {
  const s = document.createElement('script')
  s.defer = true
  s.dataset.domain = plausible
  s.src = (import.meta.env.VITE_PLAUSIBLE_SRC as string | undefined) || 'https://plausible.io/js/script.hash.js'
  document.head.appendChild(s)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
