import type { Experiment } from '../../lib/types'
import { ice } from '../../lib/pipeline'
import './report.css'

const EFFORT = { S: 'Days', M: '1–2 weeks', L: 'Longer' }

export function ExperimentCard({ experiment: e, onFinding }: { experiment: Experiment; onFinding?: (id: string) => void }) {
  return (
    <article className="experiment">
      <header className="exp-head">
        <div>
          <span className="faint small num">{e.id}</span>
          <h4>{e.title}</h4>
        </div>
        <div className="ice" title="ICE priority score: the average of impact, confidence and ease, each 1–10">
          <b className="num">{ice(e).toFixed(1)}</b>
          <span>ICE</span>
        </div>
      </header>
      <p className="exp-hyp">{e.hypothesis}</p>
      <dl className="exp-grid">
        <div>
          <dt>Change</dt>
          <dd>{e.change}</dd>
        </div>
        <div>
          <dt>Primary metric</dt>
          <dd>{e.primaryMetric}</dd>
        </div>
        <div>
          <dt>Guardrail</dt>
          <dd>{e.guardrail}</dd>
        </div>
      </dl>
      <div className="exp-meta">
        <span className="ice-parts num">
          Impact {e.impact} · confidence {e.confidence} · ease {e.ease}, averaged into ICE
        </span>
        <span className="tag">Effort: {EFFORT[e.effort]}</span>
        {e.findingIds.map((id) =>
          onFinding ? (
            <button key={id} className="tag" onClick={() => onFinding(id)}>
              Fixes {id}
            </button>
          ) : (
            <span key={id} className="tag">
              Fixes {id}
            </span>
          ),
        )}
      </div>
      {e.eventsNeeded.length > 0 && (
        <div className="exp-events">
          {e.eventsNeeded.map((ev) => (
            <code key={ev}>{ev}</code>
          ))}
        </div>
      )}
    </article>
  )
}
