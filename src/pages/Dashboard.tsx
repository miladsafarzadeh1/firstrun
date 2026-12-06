import { useRef, useState } from 'react'
import { track } from '../lib/track'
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
          <a className="btn btn-cta" href="#/new" onClick={() => track('New audit clicked', { where: 'dashboard' })}>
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
            <a className="btn btn-cta" href="#/new" onClick={() => track('New audit clicked', { where: 'dashboard' })}>
              <Icon name="plus" />
              Start your first audit
            </a>
          </div>
        </div>
      ) : (
        <>
          <BackupNudge count={list.length} />
          <div className="audit-list">
            {groupByProduct(list).map((g) => (
              <ProductGroup key={g.key} group={g} />
            ))}
          </div>
        </>
      )}

      <div className="section">
        <div className="section-head">
          <div>
            <h3>Sample audits</h3>
            <p className="small muted">
              A fictional product audited before and after its onboarding redesign. Open v2 to see what changed.
            </p>
          </div>
        </div>
        <div className="audit-list">
          {groupByProduct(samples).map((g) => (
            <ProductGroup key={g.key} group={g} />
          ))}
        </div>
      </div>
    </div>
  )
}

const productKey = (name: string) => name.replace(/\s*\(sample\)$/i, '').trim().toLowerCase()

interface Group {
  key: string
  name: string
  versions: AuditSummary[] // newest first
  latest: AuditSummary
}

/** One entry per product, with its versions newest first. Groups are ordered by most recent activity. */
function groupByProduct(list: AuditSummary[]): Group[] {
  const map = new Map<string, AuditSummary[]>()
  for (const a of list) {
    const k = (a.isSample ? 'sample:' : '') + productKey(a.productName)
    map.set(k, [...(map.get(k) || []), a])
  }
  return [...map.entries()]
    .map(([key, vs]) => {
      const versions = [...vs].sort((a, b) => b.version - a.version || b.updatedAt - a.updatedAt)
      return { key, name: versions[0].productName, versions, latest: versions[0] }
    })
    .sort((a, b) => Math.max(...b.versions.map((v) => v.updatedAt)) - Math.max(...a.versions.map((v) => v.updatedAt)))
}

function ProductGroup({ group }: { group: Group }) {
  const { latest, versions } = group
  const scored = versions.filter((v) => v.overall !== undefined)
  const first = scored[scored.length - 1]
  const last = scored[0]
  const band = last?.overall !== undefined ? scoreBand(last.overall) : null
  const delta = first && last && first !== last ? last.overall! - first.overall! : null
  const thumb = latest.thumb || versions.find((v) => v.thumb)?.thumb
  return (
    <div className="product-group">
      <div className="audit-row">
        <a className="audit-thumb" href={`#/audit/${latest.id}`} tabIndex={-1} aria-hidden>
          {thumb ? <img src={thumb} alt="" /> : null}
        </a>
        <div className="audit-main">
          <a className="audit-name" href={`#/audit/${latest.id}`}>
            {group.name}
          </a>
          <div className="row small muted" style={{ gap: 10, marginTop: 4 }}>
            {latest.isSample && <span className="tag">Sample</span>}
            <span>
              {versions.length} version{versions.length > 1 ? 's' : ''}
            </span>
            {scored.length > 1 && (
              <span className="num">
                {scored
                  .slice()
                  .reverse()
                  .map((v) => `v${v.version} ${v.overall}`)
                  .join(' → ')}
              </span>
            )}
            <span>Updated {fmtDate(Math.max(...versions.map((v) => v.updatedAt)))}</span>
          </div>
        </div>
        <div className="audit-score">
          {band && last ? (
            <>
              <b className={`num tone-${band.tone}`}>
                {last.overall}
                {delta !== null && delta !== 0 && <span className={`delta ${delta > 0 ? 'up' : 'down'}`}>{delta > 0 ? `+${delta}` : delta}</span>}
              </b>
              <span className="small muted">
                {band.label}
                {versions.length > 1 ? ` · v${last.version}` : ''}
              </span>
            </>
          ) : (
            <span className="small muted">{STATUS_LABEL[latest.status]}</span>
          )}
        </div>
        <span />
      </div>
      {versions.length > 1 || !latest.isSample ? (
        <ul className="version-list">
          {versions.map((v) => (
            <VersionRow key={v.id} a={v} />
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function VersionRow({ a }: { a: AuditSummary }) {
  const band = a.overall !== undefined ? scoreBand(a.overall) : null
  return (
    <li className="version-row">
      <a href={`#/audit/${a.id}`} className="version-link">
        <span className="tag">v{a.version}</span>
        <span className="small">{STATUS_LABEL[a.status]}</span>
        <span className="small muted">{a.screenCount} screens</span>
        <span className="small muted">{fmtDate(a.updatedAt)}</span>
        <span className={`small num version-score ${band ? `tone-${band.tone}` : 'muted'}`}>{a.overall ?? '—'}</span>
      </a>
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
    </li>
  )
}

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

const NUDGE_KEY = 'firstrun.backupNudgeDismissed'

/** Audits live only in this browser: once someone has a few, remind them to keep a backup. */
function BackupNudge({ count }: { count: number }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(NUDGE_KEY) === '1'
    } catch {
      return false
    }
  })
  if (count < 3 || dismissed) return null
  return (
    <div className="callout callout-info small spread" style={{ marginBottom: 16 }}>
      <span>
        <b>Your {count} audits live only in this browser.</b> Clearing site data deletes them. Open an audit and use Export → Audit file (.json)
        to keep a backup.
      </span>
      <button
        className="btn btn-sm btn-ghost"
        onClick={() => {
          try {
            localStorage.setItem(NUDGE_KEY, '1')
          } catch {
            /* ignore */
          }
          setDismissed(true)
        }}
      >
        Got it
      </button>
    </div>
  )
}
