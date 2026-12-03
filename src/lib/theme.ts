import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

// Must match the inline script in index.html, which sets the theme before first paint.
const STORAGE = 'firstrun-theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

/** Current theme. Follows the system setting until the user picks one, then remembers it. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || 'light')

  useEffect(() => {
    // Keep following the system while the user has not chosen.
    const mq = media()
    const onChange = () => {
      if (stored()) return
      const next: Theme = mq.matches ? 'dark' : 'light'
      apply(next)
      setTheme(next)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    apply(next)
    setTheme(next)
    try {
      localStorage.setItem(STORAGE, next)
    } catch {
      /* private mode: the choice just won't be remembered */
    }
  }

  return { theme, toggle }
}
