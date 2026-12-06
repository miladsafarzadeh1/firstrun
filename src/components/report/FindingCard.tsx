import { useState } from 'react'
import { track } from '../../lib/track'
import type { Finding, FindingFeedback } from '../../lib/types'
import { DIMENSION_BY_ID } from '../../lib/rubric'
import { Confidence, Icon } from '../ui'
import './report.css'

interface Props {
  finding: Finding
  readOnly?: boolean
  feedback?: FindingFeedback
  onFeedback?: (fb: FindingFeedback | null) => void
  onOpenScreen?: (screenId: string) => void
  /** Leave off the anchor id (used for print-only copies, so ids stay unique). */
  noAnchor?: boolean
}

const SEV_LABEL = { high: 'High severity', medium: 'Medium severity', low: 'Low severity' }

export function FindingCard({ finding: f, readOnly, feedback, onFeedback, onOpenScreen, noAnchor }: Props) {
  const [editing, setEditing] = useState(false)
  const [reason, setReason] = useState(feedback?.reason || '')

  return (
    <article className={`finding sev-${f.severity}`} id={noAnchor ? undefined : `finding-${f.id}`}>
      <header className="finding-head">
        <span className={`tag tag-${f.severity}`}>{SEV_LABEL[f.severity]}</span>
        <span className="small muted">{DIMENSION_BY_ID[f.dimension].name}</span>
        <span style={{ marginLeft: 'auto' }}>
          <Confidence value={f.confidence} />
        </span>
      </header>
      <h4 className="finding-title">
        <span className="faint num">{f.id}</span> {f.title}
      </h4>
      <div className="row" style={{ gap: 6, marginTop: 10 }}>
        {f.stepIds.map((id) => (
          <span key={id} className="tag">
            {id}
          </span>
        ))}
        {f.screenIds.map((id) =>
          onOpenScreen ? (
            <button key={id} className="tag" onClick={() => onOpenScreen(id)} title={`Open screen ${id}`}>
              {id}
            </button>
          ) : (
            <span key={id} className="tag">
              {id}
            </span>
          ),
        )}
      </div>
      <dl className="finding-body">
        <dt>Evidence</dt>
        <dd>{f.evidence}</dd>
        <dt>Why it matters</dt>
        <dd>{f.whyItMatters}</dd>
        <dt>Try this</dt>
        <dd className="suggestion">{f.suggestion}</dd>
      </dl>

      {!readOnly && onFeedback && (
        <footer className="finding-foot no-print">
          {feedback && !editing ? (
            <div className="spread" style={{ width: '100%' }}>
              <span className="small">
                {feedback.verdict === 'agree' ? (
                  <span className="row" style={{ gap: 6 }}>
                    <Icon name="check" /> You agreed
                  </span>
                ) : (
                  <span>
                    <b>You disagreed:</b> <span className="muted">{feedback.reason || 'No reason given'}</span>
                  </span>
                )}
              </span>
              <span className="row" style={{ gap: 4 }}>
                {feedback.verdict === 'disagree' && (
                  <button className="btn btn-sm btn-ghost" onClick={() => setEditing(true)}>
                    Edit reason
                  </button>
                )}
                <button className="btn btn-sm btn-ghost" onClick={() => onFeedback(null)}>
                  Undo
                </button>
              </span>
            </div>
          ) : editing ? (
            <form
              className="stack"
              style={{ width: '100%', ['--gap' as string]: '10px' }}
              onSubmit={(e) => {
                e.preventDefault()
                onFeedback({ verdict: 'disagree', reason: reason.trim() })
                track('Finding disputed', { withReason: reason.trim() ? 'yes' : 'no' })
                setEditing(false)
              }}
            >
              <label className="field">
                <span className="label">What does this finding miss?</span>
                <textarea
                  className="textarea"
                  autoFocus
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="For example: our users are invited by a teammate, so the workspace already exists."
                />
              </label>
              <div className="row">
                <button className="btn btn-sm btn-primary" type="submit">
                  Save disagreement
                </button>
                <button className="btn btn-sm btn-ghost" type="button" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <span className="small muted">Does this match what you know?</span>
              <span className="row" style={{ gap: 6, marginLeft: 'auto' }}>
                <button className="btn btn-sm" onClick={() => onFeedback({ verdict: 'agree' })}>
                  Agree
                </button>
                <button className="btn btn-sm" onClick={() => setEditing(true)}>
                  Disagree
                </button>
              </span>
            </>
          )}
        </footer>
      )}
    </article>
  )
}
