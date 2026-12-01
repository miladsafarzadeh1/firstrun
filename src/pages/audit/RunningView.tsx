import type { Audit } from '../../lib/types'
import type { Job } from '../../lib/runner'
import { cancelJob } from '../../lib/runner'
import { useElapsed } from '../../lib/hooks'
import { Icon, Spinner } from '../../components/ui'

export function RunningView({ audit, job }: { audit: Audit; job: Job }) {
  const elapsed = useElapsed(job.startedAt)
  const stages =
    job.kind === 'map'
      ? [{ key: 'mapping', label: 'Reconstruct the flow from your screens' }]
      : [
          { key: 'scoring', label: 'Score 10 activation dimensions with evidence' },
          { key: 'planning', label: 'Design experiments and a tracking plan' },
        ]
  const activeIdx = Math.max(
    0,
    stages.findIndex((s) => s.key === audit.status),
  )
  return (
    <div className="page">
      <div className="running panel">
        <h3>{job.kind === 'map' ? `Mapping ${audit.context.productName}` : `Auditing ${audit.context.productName}`}</h3>
        <p className="muted small" style={{ marginTop: 6 }}>
          {job.kind === 'map'
            ? 'Usually 20–60 seconds. Next, you will check the map before anything is judged.'
            : 'Usually 1–2 minutes. You can leave this page; the audit keeps running while this tab is open.'}
        </p>
        <ol className="run-steps">
          {stages.map((s, i) => (
            <li key={s.key} className={i < activeIdx ? 'done' : i === activeIdx ? 'active' : ''}>
              <span className="marker">{i < activeIdx ? <Icon name="check" size={12} /> : i === activeIdx ? <Spinner /> : null}</span>
              {s.label}
            </li>
          ))}
        </ol>
        <p className="small muted" style={{ marginTop: 18 }} aria-live="polite">
          {job.message} <span className="num">({elapsed}s)</span>
        </p>
        <div className="run-strip" aria-hidden>
          {audit.screens.slice(0, 8).map((s, i) => (
            <img key={s.id} src={s.dataUrl} alt="" style={{ animationDelay: `${i * 0.18}s` }} />
          ))}
        </div>
        <div className="row" style={{ marginTop: 24 }}>
          <button className="btn btn-sm" onClick={() => cancelJob(audit.id)}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
