import type { Audit } from '../lib/types'
import { overallScore, scoreBand } from '../lib/rubric'
import { flowStats, formatDuration, ice } from '../lib/pipeline'
import { analyzeFunnel, pct } from '../lib/funnel'

const SEV = { high: 0, medium: 1, low: 2 } as const

/**
 * The landing hero picture: a sample flow drawn as a course from sign-up to the finish
 * flag at first value, coloured by friction, with the audit's two sharpest calls
 * bracketed under the steps they are about. All data comes from the sample report.
 */
export function HeroTrack({ audit }: { audit: Audit }) {
  const r = audit.result!
  const steps = audit.steps
  const n = steps.length
  const overall = overallScore(r.scores)
  const band = scoreBand(overall)
  const stats = flowStats(steps)
  const level = new Map(r.friction.map((f) => [f.stepId, f.level]))
  const shot = new Map(audit.screens.map((s) => [s.id, s.dataUrl]))
  const col = (stepId: string) => steps.findIndex((s) => s.id === stepId) + 1

  const top = [...r.findings].sort((a, b) => SEV[a.severity] - SEV[b.severity] || b.confidence - a.confidence)[0]
  const startHere = [...r.experiments].sort((a, b) => ice(b) - ice(a))[0]
  const fa = audit.funnel ? analyzeFunnel(steps, r, audit.funnel) : null
  const missed = fa?.segments.filter((s) => s.verdict === 'missed').sort((a, b) => b.share - a.share)[0]

  // Bracket positions, in step columns. A note's text may run wider than its bracket.
  const topCols = top ? top.stepIds.map(col).filter((c) => c > 0) : []
  const topStart = topCols.length ? Math.min(...topCols) : 0
  const topSpan = topCols.length ? Math.max(...topCols) - topStart + 1 : 0
  const missCol = missed ? col(missed.stepIds[0]) : 0
  const missText = 2
  const showMiss = missCol > 0 && (!topStart || missCol + missText <= topStart)

  return (
    <a className="track" href={`#/audit/${audit.id}`} aria-label={`Open the sample audit of ${audit.context.productName.replace(/\s*\(sample\)/i, '')}`}>
      <div className="track-head">
        <p>
          <b>Sample audit</b> <span className="muted">of Taskloom, a fictional project tool</span>
        </p>
        <p className="track-score">
          <b className={`num tone-${band.tone}`}>{overall}</b>
          <span>
            <b>{band.label}</b>
            <span className="muted"> out of 100</span>
          </span>
        </p>
      </div>

      <div className="track-scroll">
        <ol className="track-steps" style={{ ['--n' as string]: n }}>
          {steps.map((s, i) => {
            const lv = level.get(s.id) || 'low'
            const src = shot.get(s.screenIds[0])
            return (
              <li key={s.id} className={`ts ts-${lv} ${s.isValueMoment ? 'is-value' : ''}`} style={{ ['--i' as string]: i }}>
                <span className="ts-shot">{src && <img src={src} alt="" />}</span>
                <i className="ts-bar" aria-hidden />
                <span className="ts-id num">{s.id}</span>
                <span className="ts-name">{s.title}</span>
                <span className="sr-only">{lv} friction</span>
                {s.isValueMoment && <span className="ts-flag checker" aria-hidden />}
              </li>
            )
          })}
        </ol>
      </div>

      <div className="track-notes" style={{ ['--n' as string]: n }}>
        {showMiss && missed && (
          <div className="note" style={{ gridColumn: `${missCol} / span ${missText}`, ['--b' as string]: 1, ['--t' as string]: missText }}>
            <span className="note-bracket" aria-hidden />
            <p>
              <span className="tag verdict-missed">Missed</span> <b>{missed.label}</b>
            </p>
            <p className="muted">
              The screens looked fine. Real users disagreed: {pct(missed.share)} of all drop-off happens here.
            </p>
          </div>
        )}
        {top && topStart > 0 && (
          <div
            className="note"
            style={{ gridColumn: `${topStart} / ${n + 1}`, ['--b' as string]: topSpan, ['--t' as string]: n - topStart + 1 }}
          >
            <span className="note-bracket" aria-hidden />
            <p>
              <span className={`tag tag-${top.severity}`}>{top.severity === 'high' ? 'High' : top.severity === 'medium' ? 'Medium' : 'Low'}</span>{' '}
              <b>{top.title}</b>
            </p>
            {startHere && (
              <p className="muted">
                Fix first: {startHere.title.charAt(0).toLowerCase() + startHere.title.slice(1)}, {ice(startHere)}/10 ICE.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="track-ends small">
        <span>
          Sign-up to first value: <b className="num">{stats.stepsToValue} steps</b>, about <b className="num">{formatDuration(stats.secondsToValue)}</b>
        </span>
        <span className="track-open">Open the full report</span>
      </div>
    </a>
  )
}
