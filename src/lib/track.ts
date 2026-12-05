/**
 * Privacy-safe product events.
 *
 * Sends a named event to Plausible only when this deployment has Plausible enabled
 * (VITE_PLAUSIBLE_DOMAIN). Never send screenshots, product names, audit text, keys
 * or anything a user typed — only the event name and coarse, non-identifying props.
 *
 * To see these in Plausible, add each event name as a custom-event goal.
 */
type Props = Record<string, string | number | boolean>

declare global {
  interface Window {
    plausible?: (event: string, options?: { props?: Props }) => void
  }
}

export type TrackEvent =
  | 'Claude handoff opened'
  | 'Claude screens downloaded'
  | 'Claude prompt copied'
  | 'Claude opened'
  | 'Claude result imported'
  | 'Claude import failed'
  | 'Funnel saved'
  | 'Funnel cleared'

export function track(event: TrackEvent, props?: Props) {
  try {
    window.plausible?.(event, props ? { props } : undefined)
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
