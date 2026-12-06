/**
 * Privacy-safe product analytics.
 *
 * Works with either provider, enabled at build time:
 * - GoatCounter (free for non-commercial use): VITE_GOATCOUNTER_CODE=yourcode
 * - Plausible: VITE_PLAUSIBLE_DOMAIN=your.domain
 * With neither set, nothing is loaded and every call here is a no-op.
 *
 * Never send screenshots, product names, audit text, keys or anything a user typed:
 * only an event name, a normalized route, and coarse non-identifying props.
 */
type Props = Record<string, string | number | boolean>

declare global {
  interface Window {
    plausible?: (event: string, options?: { props?: Props; u?: string }) => void
    goatcounter?: {
      count?: (vars: { path: string; title?: string; event?: boolean }) => void
      no_onload?: boolean
      allow_local?: boolean
    }
  }
}

export type TrackEvent =
  | 'Sample opened'
  | 'Sample screens loaded'
  | 'Audit started'
  | 'Audit completed'
  | 'Audit failed'
  | 'Claude handoff opened'
  | 'Claude pack downloaded'
  | 'Claude screens downloaded'
  | 'Claude prompt copied'
  | 'Claude opened'
  | 'Claude result imported'
  | 'Claude import failed'
  | 'Funnel saved'
  | 'Funnel cleared'
  | 'Reminder added'
  | 'Report exported'

const GOAT = import.meta.env?.VITE_GOATCOUNTER_CODE as string | undefined
const PLAUSIBLE = import.meta.env?.VITE_PLAUSIBLE_DOMAIN as string | undefined

export const analyticsProvider: 'goatcounter' | 'plausible' | null = GOAT ? 'goatcounter' : PLAUSIBLE ? 'plausible' : null

/** Load the provider script. Called once from main.tsx. */
export function initAnalytics() {
  try {
    if (GOAT) {
      // We count pages ourselves (hash routes), so turn off the automatic page-load count.
      window.goatcounter = { no_onload: true }
      const s = document.createElement('script')
      s.async = true
      s.dataset.goatcounter = `https://${GOAT}.goatcounter.com/count`
      s.src = 'https://gc.zgo.at/count.js'
      s.addEventListener('load', () => {
        pageview(window.location.hash)
        // Events fired before the script finished loading (e.g. landing straight on the sample).
        for (const v of queue.splice(0)) window.goatcounter?.count?.(v)
      })
      document.head.appendChild(s)
    } else if (PLAUSIBLE) {
      const s = document.createElement('script')
      s.defer = true
      s.dataset.domain = PLAUSIBLE
      // The hash variant counts hash-route changes as page views by itself.
      s.src = (import.meta.env.VITE_PLAUSIBLE_SRC as string | undefined) || 'https://plausible.io/js/script.hash.js'
      document.head.appendChild(s)
    }
  } catch {
    /* analytics must never break the app */
  }
}

/** Turn "#/audit/a_k3j…?x" into "/audit/:id" so audit IDs never reach analytics. */
export function normalizeRoute(hash: string): string {
  const path = (hash.replace(/^#/, '').split('?')[0] || '/').replace(/\/+$/, '') || '/'
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'audit' && parts[1]) return parts[1].startsWith('sample-') ? `/audit/${parts[1]}` : '/audit/:id'
  return '/' + parts.slice(0, 1).join('/')
}

type GoatVars = { path: string; title?: string; event?: boolean }
const queue: GoatVars[] = []

let lastPage = ''
export function pageview(hash: string) {
  if (analyticsProvider !== 'goatcounter') return // Plausible's hash script handles its own page views
  const path = normalizeRoute(hash)
  if (path === lastPage) return
  try {
    if (window.goatcounter?.count) {
      window.goatcounter.count({ path })
      lastPage = path
    }
  } catch {
    /* ignore */
  }
}

export function track(event: TrackEvent, props?: Props) {
  try {
    if (analyticsProvider === 'goatcounter') {
      const detail = props
        ? Object.entries(props)
            .map(([k, v]) => `${k}=${v}`)
            .join(' ')
        : ''
      const vars = { path: event, title: detail || event, event: true }
      if (window.goatcounter?.count) window.goatcounter.count(vars)
      else if (queue.length < 20) queue.push(vars)
    } else if (analyticsProvider === 'plausible') {
      window.plausible?.(event, props ? { props } : undefined)
    }
  } catch {
    /* analytics must never break the app */
  }
}

/** Bucket a count so analytics never carries exact numbers. */
export function bucket(n: number): string {
  if (n <= 5) return '1-5'
  if (n <= 10) return '6-10'
  if (n <= 20) return '11-20'
  return '21+'
}
