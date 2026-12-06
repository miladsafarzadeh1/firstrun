import type { Audit } from '../lib/types'
import { overallScore, scoreBand } from '../lib/rubric'
import { ice } from '../lib/pipeline'
import { analyzeFunnel, pct } from '../lib/funnel'

/**
 * A compact, real report preview for the landing hero: the sample's score, verdict,
 * friction strip, top finding, first experiment and the funnel check. Links to the sample.
 */
export function HeroReport({ audit }: { audit: Audit }) {
  const r = audit.result!
  const overall = overallScore(r.scores)
  const band = scoreBand(overall)
  const f = r.findings[0]
  const e = r.experiments[0]
  const fr = new Map(r.friction.map((x) => [x.stepId, x.level]))
  const valueIdx = audit.steps.findIndex((s) => s.isValueMoment)
  const fa = audit.funnel ? analyzeFunnel(audit.steps, r, audit.funnel) : null
  const missed = fa?.missed[0]

  return (
    <a className="hero-report" href={`#/audit/${audit.id}`} aria-label="Open the Taskloom sample audit">
      <div className="hr-head">
        <span className="tag">Sample audit · Taskloom</span>
        <span className="hr-score">
          <b className={`num tone-${band.tone}`}>{overall}</b>
          <span className="tiny muted">
            {band.label}
            <br />
            out of 100
          </span>
        </span>
      </div>

      <p className="hr-verdict">{r.headline}</p>

      <div className="hr-strip" aria-label="Friction by step">
        {audit.steps.map((s, i) => (
          <span key={s.id} className={`hr-seg ${fr.get(s.id) || 'low'} ${i === valueIdx ? 'is-value' : ''}`} title={`${s.id} ${s.title}`}>
            <i />
            <small>{s.id}</small>
          </span>
        ))}
      </div>

      <div className="hr-row">
        <span className="hr-label">Top finding</span>
        <span className="hr-body">
          <b>{f.title}</b>
          <span className="hr-chips">
            {f.stepIds.map((id) => (
              <span key={id} className="tag">
                {id}
              </span>
            ))}
            <span className="tiny muted">{Math.round(f.confidence * 100)}% sure</span>
          </span>
        </span>
      </div>

      {e && (
        <div className="hr-row">
          <span className="hr-label">Start here</span>
          <span className="hr-body">
            <b>{e.title}</b>
            <span className="tiny muted">
              Priority {ice(e)}/10 · {e.effort === 'S' ? 'a few days' : e.effort === 'M' ? '1–2 weeks' : 'more than 2 weeks'}
            </span>
          </span>
        </div>
      )}

      {missed && (
        <div className="hr-row">
          <span className="hr-label">Funnel check</span>
          <span className="hr-body">
            <span>
              <span className="tag verdict-missed">Missed</span> <b>{missed.label}</b>
            </span>
            <span className="tiny muted">{pct(missed.share)} of real drop-off. The screens alone didn't show it.</span>
          </span>
        </div>
      )}

      <span className="hr-open small">Open the full sample →</span>
    </a>
  )
}
