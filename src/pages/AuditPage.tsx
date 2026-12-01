import { useAudit, useJob } from '../lib/hooks'
import { startAnalysis, startMapping } from '../lib/runner'
import { Spinner } from '../components/ui'
import { RunningView } from './audit/RunningView'
import { MapReview } from './audit/MapReview'
import { Report } from './audit/Report'
import './pages.css'

export function AuditPage({ id }: { id: string }) {
  const audit = useAudit(id)
  const job = useJob(id)

  if (audit === null)
    return (
      <div className="page">
        <Spinner />
      </div>
    )
  if (!audit)
    return (
      <div className="page narrow stack">
        <h2>Audit not found</h2>
        <p className="muted">Audits are saved in the browser where they were created. If you made it on another device or browser, export it there and import it here.</p>
        <p>
          <a className="btn" href="#/audits">
            Go to your audits
          </a>
        </p>
      </div>
    )

  if (job) return <RunningView audit={audit} job={job} />

  const running = audit.status === 'mapping' || audit.status === 'scoring' || audit.status === 'planning'
  if (running || audit.status === 'error' || audit.status === 'draft') {
    const failedInAnalysis = audit.steps.length > 0
    return (
      <div className="page narrow">
        <div className="stack">
          <h2>{audit.context.productName}</h2>
          {audit.status === 'error' ? (
            <div className="callout callout-error">
              <b>The {failedInAnalysis ? 'analysis' : 'flow mapping'} stopped.</b> {audit.error}
            </div>
          ) : running ? (
            <div className="callout callout-warn">This run was interrupted, probably because the page was closed or reloaded. Nothing was lost; run it again.</div>
          ) : (
            <div className="callout">This audit has not been mapped yet.</div>
          )}
          <div className="row">
            {failedInAnalysis ? (
              <>
                <button className="btn btn-primary" onClick={() => startAnalysis(audit.id)}>
                  Run the analysis again
                </button>
                <button className="btn" onClick={() => startMapping(audit.id)}>
                  Re-map the flow
                </button>
              </>
            ) : (
              <button className="btn btn-primary" onClick={() => startMapping(audit.id)}>
                Map the flow
              </button>
            )}
            <a className="btn btn-ghost" href="#/settings">
              Check API key and model
            </a>
          </div>
        </div>
      </div>
    )
  }

  if (audit.status === 'mapped') return <MapReview audit={audit} />
  return <Report audit={audit} />
}
