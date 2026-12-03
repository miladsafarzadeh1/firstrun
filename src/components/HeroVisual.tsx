import { useEffect, useState } from 'react'

/*
 * A minimal looping illustration of an onboarding audit: a new user travels a
 * winding nine-step path from sign-up to the finish flag, and each step lights
 * up in its friction colour as it is passed. Colours match the sample report.
 */

const R = 60 // turn radius
const X0 = 60
const X1 = 380
const ROWS = [80, 200, 320]
const ROW_LEN = X1 - X0
const TURN_LEN = Math.PI * R
const TAIL = 24 // last row runs on to the flag
const TOTAL = ROWS.length * ROW_LEN + (ROWS.length - 1) * TURN_LEN + TAIL

const PATH = `M${X0},${ROWS[0]} H${X1} A${R},${R} 0 0 1 ${X1},${ROWS[1]} H${X0} A${R},${R} 0 0 0 ${X0},${ROWS[2]} H${X1 + TAIL}`

type Level = 'low' | 'mid' | 'high'
const LEVELS: Level[] = ['low', 'mid', 'mid', 'mid', 'high', 'high', 'high', 'mid', 'low']

const DUR = '9s'
const TRAVEL = 0.72 // share of the loop spent travelling
const HOLD_END = 0.93 // then hold, then fade and restart

const NODES = LEVELS.map((level, i) => {
  const row = Math.floor(i / 3)
  const dx = 50 + (i % 3) * 110
  const x = row % 2 === 0 ? X0 + dx : X1 - dx
  const offset = row * (ROW_LEN + TURN_LEN) + dx
  return { level, x, y: ROWS[row], at: (offset / TOTAL) * TRAVEL }
})

const fmt = (n: number) => n.toFixed(4)

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

export function HeroVisual() {
  const still = usePrefersReducedMotion()
  const fadeOut = { attributeName: 'opacity', dur: DUR, repeatCount: 'indefinite' } as const

  return (
    <svg className="hero-visual" viewBox="0 0 460 400" role="img" aria-label="A new user's path through nine onboarding steps to their first win, with each step marked by friction level">
      {/* base track */}
      <path d={PATH} className="hv-track" />

      {/* progress track */}
      <path d={PATH} className="hv-progress" strokeDasharray={TOTAL} strokeDashoffset={still ? 0 : TOTAL}>
        {!still && (
          <>
            <animate attributeName="stroke-dashoffset" values={`${TOTAL};0;0`} keyTimes={`0;${TRAVEL};1`} dur={DUR} repeatCount="indefinite" />
            <animate {...fadeOut} values="1;1;0" keyTimes={`0;${HOLD_END};1`} />
          </>
        )}
      </path>

      {/* steps */}
      {NODES.map((n, i) => {
        const on = fmt(n.at)
        const on2 = fmt(n.at + 0.012)
        return (
          <g key={i}>
            {n.level === 'high' && !still && (
              <circle cx={n.x} cy={n.y} r={11} className="hv-ring hv-high" opacity={0}>
                <animate attributeName="r" values="11;11;26;26" keyTimes={`0;${on};${fmt(n.at + 0.09)};1`} dur={DUR} repeatCount="indefinite" />
                <animate {...fadeOut} values="0;0;0.55;0;0" keyTimes={`0;${on};${on2};${fmt(n.at + 0.09)};1`} />
              </circle>
            )}
            <circle cx={n.x} cy={n.y} r={11} className="hv-node" />
            <circle cx={n.x} cy={n.y} r={11} className={`hv-fill hv-${n.level}`} opacity={still ? 1 : 0}>
              {!still && <animate {...fadeOut} values="0;0;1;1;0" keyTimes={`0;${on};${on2};${HOLD_END};1`} />}
            </circle>
          </g>
        )
      })}

      {/* start + finish labels */}
      <text x={X0} y={ROWS[0] - 26} className="hv-label" textAnchor="start">
        Sign up
      </text>
      <text x={X1 + TAIL + 10} y={ROWS[2] + 40} className="hv-label" textAnchor="middle">
        First win
      </text>

      {/* finish flag, echoing the logo */}
      <g transform={`translate(${X1 + TAIL - 2}, ${ROWS[2] - 46})`} className="hv-flag">
        <rect x={0} y={0} width={3.5} height={46} rx={1.75} className="hv-pole" />
        <g opacity={still ? 1 : 0.25}>
          {!still && (
            <animate
              {...fadeOut}
              values="0.25;0.25;1;1;0.25"
              keyTimes={`0;${fmt(TRAVEL - 0.01)};${fmt(TRAVEL + 0.02)};${HOLD_END};1`}
            />
          )}
          <rect x={3.5} y={1} width={26} height={16} className="hv-flag-bg" />
          <rect x={3.5} y={1} width={6.5} height={8} className="hv-check" />
          <rect x={16.5} y={1} width={6.5} height={8} className="hv-check" />
          <rect x={10} y={9} width={6.5} height={8} className="hv-check" />
          <rect x={23} y={9} width={6.5} height={8} className="hv-check" />
          <rect x={3.5} y={1} width={26} height={16} className="hv-flag-edge" />
        </g>
      </g>

      {/* the new user */}
      {!still && (
        <g>
          <circle r={14} className="hv-halo" />
          <circle r={7} className="hv-user" />
          <animateMotion path={PATH} keyPoints="0;1;1" keyTimes={`0;${TRAVEL};1`} calcMode="linear" dur={DUR} repeatCount="indefinite" />
          <animate {...fadeOut} values="1;1;0" keyTimes={`0;${HOLD_END};1`} />
        </g>
      )}
    </svg>
  )
}
