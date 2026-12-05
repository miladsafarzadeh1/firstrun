import type { Finding, FindingFeedback } from '../../lib/types'
import { Icon } from '../ui'

const SEV = { high: 'High', medium: 'Medium', low: 'Low' }

/** A collapsed finding: one line that opens the full card. */
export function FindingRow({ finding: f, feedback, onOpen }: { finding: Finding; feedback?: FindingFeedback; onOpen: () => void }) {
  return (
    <button type="button" className={`finding-row sev-${f.severity} no-print`} id={`finding-${f.id}`} onClick={onOpen} aria-expanded={false}>
      <span className={`tag tag-${f.severity}`}>{SEV[f.severity]}</span>
      <span className="fr-title">
        <span className="faint num">{f.id}</span> {f.title}
      </span>
      <span className="fr-meta">
        {f.stepIds.slice(0, 3).map((id) => (
          <span key={id} className="tag">
            {id}
          </span>
        ))}
        {f.stepIds.length > 3 && <span className="tiny muted">+{f.stepIds.length - 3}</span>}
        <span className="tiny muted num">{Math.round(f.confidence * 100)}%</span>
        {feedback && <span className="tiny muted">{feedback.verdict === 'agree' ? 'Agreed' : 'Disputed'}</span>}
        <span className="fr-chev" aria-hidden>
          <Icon name="down" size={14} />
        </span>
      </span>
    </button>
  )
}
