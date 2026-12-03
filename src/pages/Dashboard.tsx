import { useRef } from 'react'
import { useAuditList, navigate } from '../lib/hooks'
import { deleteAudit, importAudit, listSamples } from '../lib/storage'
import { scoreBand } from '../lib/rubric'
import type { AuditSummary } from '../lib/types'
import { Icon, Spinner, toast } from '../components/ui'
import './pages.css'

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  mapping: 'Mapping',
  mapped: 'Map ready to review',
  scoring: 'Analysing',
  planning: 'Analysing',
  complete: 'Complete',
  error: 'Needs attention',
}

export function Dashboard() {
  const list = useAuditList()
  const samples = listSamples()
  const fileRef = useRef<HTMLInputElement>(null)

  async function onImport(file: File) {
    try {
      const text = await file.text()
      const a = await importAudit(JSON.parse(text))
      toast('Audit imported')
      navigate(`/audit/${a.id}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Import failed')
    }
  }

  return (
    <div className="page">
      <div className="page-head spread">
        <div>
          <h2>Audits</h2>
          <p className="muted">Saved in this browser only. Export a report to keep or share it.</p>
        </div>
        <div className="row">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onImport(f)
              e.target.value = ''
            }}
          />
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Import audit file
          </button>
          <a className="btn btn-cta" href="#/new">
            <Icon name="plus" />
            New audit
          </a>
        </div>
      </div>

      {list === null ? (
        <Spinner />
      ) : list.length === 0 ? (
        <div className="panel empty">
          <h3>No audits yet</h3>
          <p className="muted">
            Sign up for your own product with a fresh account, take a screenshot of every screen until you reach the first useful result, and
            upload them. Or record your screen while you do it.
          </p>
          <div className="row" style={{ marginTop: 16 }}>
            <a className="btn btn-cta" href="#/new">
              <Icon name="plus" />
              Start your first audit
            </a>
          </div>
        </div>
      ) : (
        <div className="audit-list">
          {list.map((a) => (
            <AuditRow key={a.id} a={a} />
          ))}
        </div>
      )}

      <div className="section">
        <div className="section-head">
          <div>
            <h3>Sample audits</h3>
            <p className="small muted">A fictional product audited before and after its onboarding redesign. Open v2 to see the comparison.</p>
          </div>
        </div>
        <div className="audit-list">
          {samples.map((a) => (
            <AuditRow key={a.id} a={a} />
          ))}
        </div>
      </div>
    </div>
  )
}

function AuditRow({ a }: { a: AuditSummary }) {
  const band = a.overall !== undefined ? scoreBand(a.overall) : null
  return (
    <div className="audit-row">
      <a className="audit-thumb" href={`#/audit/${a.id}`} tabIndex={-1} aria-hidden>
        {a.thumb ? <img src={a.thumb} alt="" /> : null}
      </a>
      <div className="audit-main">
        <a className="audit-name" href={`#/audit/${a.id}`}>
          {a.productName}
        </a>
        <div className="row small muted" style={{ gap: 10, marginTop: 4 }}>
          <span className="tag">v{a.version}</span>
          {a.isSample && <span className="tag">Sample</span>}
          <span>{STATUS_LABEL[a.status]}</span>
          <span>{a.screenCount} screens</span>
          <span>{new Date(a.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
      </div>
      <div className="audit-score">
        {band && a.overall !== undefined ? (
          <>
            <b className={`num tone-${band.tone}`}>{a.overall}</b>
            <span className="small muted">{band.label}</span>
          </>
        ) : (
          <span className="small muted">No score yet</span>
        )}
      </div>
      {!a.isSample && (
        <button
          className="btn btn-sm btn-ghost"
          onClick={async () => {
            if (confirm(`Delete the audit of ${a.productName} (v${a.version})? This cannot be undone.`)) {
              await deleteAudit(a.id)
              toast('Audit deleted')
            }
          }}
        >
          Delete
        </button>
      )}
    </div>
  )
}
