import type { Screen, Step, StepFriction } from '../lib/types'
import { formatTime } from '../lib/images'

interface Props {
  steps: Step[]
  screens: Screen[]
  friction?: StepFriction[]
  onSelect?: (step: Step) => void
  compact?: boolean
}

/** The friction map: every step on one lane, with the finish line at first value. */
export function Lane({ steps, screens, friction, onSelect, compact }: Props) {
  const byId = new Map(screens.map((s) => [s.id, s]))
  const fr = new Map((friction || []).map((f) => [f.stepId, f]))
  const valueIdx = steps.findIndex((s) => s.isValueMoment)
  const cumulative = steps.reduce<number[]>((acc, s) => [...acc, (acc[acc.length - 1] || 0) + s.estSeconds], [])

  return (
    <div className="lane-wrap">
      <ol className={`lane ${compact ? 'lane-compact' : ''}`} style={{ listStyle: 'none', margin: 0, paddingLeft: 0, paddingTop: 12 }} aria-label="Onboarding steps">
        {steps.map((step, i) => {
          const elapsed = cumulative[i]
          const scr = byId.get(step.screenIds[0])
          const f = fr.get(step.id)
          const isValue = i === valueIdx
          const after = valueIdx >= 0 && i > valueIdx
          return (
            <li key={step.id} style={{ display: 'contents' }}>
              <button
                type="button"
                className={`lane-step ${isValue ? 'is-value' : ''} ${after ? 'after-value' : ''}`}
                onClick={() => onSelect?.(step)}
                disabled={!onSelect}
                title={f ? `${step.title}: ${f.reason}` : step.title}
              >
                <div className="lane-thumb">
                  {scr && <img src={scr.dataUrl} alt="" loading="lazy" />}
                  {scr?.timestamp !== undefined && !compact && (
                    <span className="lane-rec" title="Time in the recording">
                      {formatTime(scr.timestamp)}
                    </span>
                  )}
                </div>
                <div className={`lane-bar ${f?.level ?? ''}`} />
                <div className="lane-meta">
                  <span>{step.id}</span>
                  {!compact && <span>{fmtClock(elapsed)}</span>}
                </div>
                <div className="lane-title">{step.title}</div>
                {isValue && (
                  <>
                    <span className="finish-post" aria-hidden />
                    <span className="finish-flag checker" aria-hidden />
                    <span className="value-label">First value</span>
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function fmtClock(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function LaneLegend({ hasFriction = true }: { hasFriction?: boolean }) {
  return (
    <div className="legend">
      {hasFriction && (
        <>
          <span>
            <i style={{ background: 'var(--low)' }} /> Low friction
          </span>
          <span>
            <i style={{ background: 'var(--mid)' }} /> Medium
          </span>
          <span>
            <i style={{ background: 'var(--high)' }} /> High
          </span>
        </>
      )}
      <span>
        <i className="checker" style={{ height: 10, width: 14, border: '1px solid var(--ink)' }} /> First value
      </span>
      <span>Times are cumulative estimates for a first-time user</span>
    </div>
  )
}
