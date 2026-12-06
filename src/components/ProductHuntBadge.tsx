import { useTheme } from '../lib/theme'
import { track } from '../lib/track'

// FirstRun's Product Hunt launch (live Dec 7, 2026, 12:01 AM Pacific).
// Product Hunt's own badge, with the live upvote count, in the hero and the site footer.
const POST_ID = '1346292'
const POST_URL =
  'https://www.producthunt.com/posts/firstrun-2?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-firstrun-2'

type Where = 'hero' | 'footer'

export function ProductHuntBadge({ where }: { where: Where }) {
  const { theme } = useTheme()
  const w = where === 'hero' ? 250 : 180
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
