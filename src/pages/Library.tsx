import { useEffect, useState } from 'react'
import type { Audit } from '../lib/types'
import { loadLibraryAudit, loadLibraryIndex, LIBRARY_UPLOAD_URL, type LibraryIndexEntry } from '../lib/library'
import { scoreBand } from '../lib/rubric'
import { track } from '../lib/track'
import { Spinner } from '../components/ui'
import { Report } from './audit/Report'
import './pages.css'

export function useLibraryIndex() {
  const [entries, setEntries] = useState<LibraryIndexEntry[] | null>(null)
  useEffect(() => {
    let live = true
    loadLibraryIndex().then((e) => live && setEntries(e))
    return () => {
      live = false
    }
  }, [])
  return entries
}

export function LibraryCard({ e }: { e: LibraryIndexEntry }) {
  const band = scoreBand(e.score)
  const total = e.friction.high + e.friction.medium + e.friction.low || 1
  return (
    <a className="lib-card" href={`#/library/${e.slug}`}>
      <div className="spread" style={{ alignItems: 'flex-start', gap: 12, flexWrap: 'nowrap' }}>
        <div style={{ minWidth: 0 }}>
          <h4 className="lib-title">{e.product}</h4>
          {e.productType && <p className="small muted lib-type">{e.productType}</p>}
        </div>
        <span className={`lib-score tone-${band.tone}`} title={band.label}>
          <b className="num">{e.score}</b>
          <small>/100</small>
        </span>
      </div>
      <p className="lib-headline">{e.headline}</p>
      {e.topFinding && (
        <p className="small lib-top">
          <span className="muted">Top issue: </span>
          {e.topFinding}
        </p>
      )}
      <div className="lib-friction" aria-label={`Friction: ${e.friction.high} high, ${e.friction.medium} medium, ${e.friction.low} low`}>
        <span className="f-high" style={{ flexGrow: e.friction.high / total }} />
        <span className="f-medium" style={{ flexGrow: e.friction.medium / total }} />
        <span className="f-low" style={{ flexGrow: e.friction.low / total }} />
      </div>
      <p className="small muted num">
        {e.steps} steps · {e.screens} screens · {new Date(e.date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
        {e.author && ` · by ${e.author}`}
      </p>
    </a>
  )
}

export function LibraryList() {
  const entries = useLibraryIndex()
  if (!entries) return <div className="page"><Spinner /></div>
  return (
    <div className="page">
      <div className="page-head">
        <h2>The Activation Index</h2>
        <p className="lead">Real onboarding audits, published by the people who ran them. Read how other products get people to first value, and where they lose them.</p>
      </div>
      {entries.length === 0 ? (
        <div className="panel stack">
          <p>No audits have been published yet.</p>
          <p className="small muted">Run an audit, then choose Export → Publish to the library in the report.</p>
        </div>
      ) : (
        <div className="lib-grid">
          {entries.map((e) => (
            <LibraryCard key={e.slug} e={e} />
          ))}
        </div>
      )}
      <p className="small muted" style={{ marginTop: 28 }}>
        Want yours here? Open a report, choose Export → Publish to the library, and{' '}
        <a href={LIBRARY_UPLOAD_URL} target="_blank" rel="noreferrer">
          upload the file on GitHub
        </a>
        .
      </p>
    </div>
  )
}

export function LibraryAudit({ slug }: { slug: string }) {
  const [audit, setAudit] = useState<Audit | null | undefined>(null)
  useEffect(() => {
    let live = true
    setAudit(null)
    loadLibraryAudit(slug)
      .then((a) => {
        if (!live) return
        setAudit(a)
        if (a) track('Library audit opened', { slug })
      })
      .catch(() => live && setAudit(undefined))
    return () => {
      live = false
    }
  }, [slug])
  if (audit === null) return <div className="page"><Spinner /></div>
  if (!audit)
    return (
      <div className="page narrow stack">
        <h2>Audit not found</h2>
        <p className="muted">This library entry doesn't exist, or was removed.</p>
        <p>
          <a className="btn" href="#/library">
            Browse the library
          </a>
        </p>
      </div>
    )
  return <Report audit={audit} />
}
