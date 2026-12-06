import { useTheme } from '../lib/theme'
import { track } from '../lib/track'

// FirstRun's Product Hunt launch. The badge stays hidden until the launch is public,
// sits in the hero for launch week, then moves to the footer for good.
const POST_ID = '1346292'
const POST_URL =
  'https://www.producthunt.com/posts/firstrun-2?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-firstrun-2'
const LAUNCH_AT = Date.parse('2026-12-09T08:01:00Z') // 12:01 AM Pacific
const HERO_UNTIL = LAUNCH_AT + 7 * 24 * 60 * 60 * 1000

type Placement = 'hero' | 'footer'

/** `?ph=hero` or `?ph=footer` forces a placement, for checking the layout before launch. */
function forced(): Placement | null {
  try {
    const v = new URLSearchParams(window.location.search).get('ph')
    return v === 'hero' || v === 'footer' ? v : null
  } catch {
    return null
  }
}

export function badgePlacement(now = Date.now()): Placement | null {
  const f = forced()
  if (f) return f
  if (now < LAUNCH_AT) return null
  return now < HERO_UNTIL ? 'hero' : 'footer'
}

export function ProductHuntBadge({ where }: { where: Placement }) {
  const { theme } = useTheme()
  if (badgePlacement() !== where) return null
  const w = where === 'hero' ? 250 : 200
  const h = Math.round((w * 54) / 250)
  return (
    <a
      className={`ph-badge ph-badge-${where}`}
      href={POST_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track('Product Hunt badge clicked', { where })}
    >
      <img
        src={`https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=${POST_ID}&theme=${theme === 'dark' ? 'dark' : 'light'}`}
        alt="FirstRun on Product Hunt"
        width={w}
        height={h}
        referrerPolicy="no-referrer"
        loading={where === 'hero' ? 'eager' : 'lazy'}
        decoding="async"
      />
    </a>
  )
}
