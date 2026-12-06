import { useTheme } from '../lib/theme'
import { track } from '../lib/track'

// FirstRun's Product Hunt launch. Before it goes live the hero shows a plain teaser line
// (the launch page isn't public yet, so there's nothing to link to). From launch on,
// the hero shows Product Hunt's badge for good.
const POST_ID = '1346292'
const POST_URL =
  'https://www.producthunt.com/posts/firstrun-2?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-firstrun-2'
const LAUNCH_AT = Date.parse('2026-12-09T08:01:00Z') // 12:01 AM Pacific
const LAUNCH_DAY = 'December 9'

type Mode = 'teaser' | 'badge'

/** `?ph=teaser` or `?ph=badge` forces a state, for checking the layout. */
function forced(): Mode | null {
  try {
    const v = new URLSearchParams(window.location.search).get('ph')
    return v === 'teaser' || v === 'badge' ? v : null
  } catch {
    return null
  }
}

export function productHuntMode(now = Date.now()): Mode {
  return forced() ?? (now < LAUNCH_AT ? 'teaser' : 'badge')
}

export function ProductHuntBadge() {
  const { theme } = useTheme()

  if (productHuntMode() === 'teaser') {
    return (
      <p className="ph-teaser">
        <span className="ph-dot" aria-hidden />
        Launching on Product Hunt on {LAUNCH_DAY}
      </p>
    )
  }

  return (
    <a className="ph-badge" href={POST_URL} target="_blank" rel="noopener noreferrer" onClick={() => track('Product Hunt badge clicked')}>
      <img
        src={`https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=${POST_ID}&theme=${theme === 'dark' ? 'dark' : 'light'}`}
        alt="FirstRun on Product Hunt"
        width={250}
        height={54}
        referrerPolicy="no-referrer"
        decoding="async"
      />
    </a>
  )
}
