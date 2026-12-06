import { useMemo, useState } from 'react'
import type { Audit, FrictionLevel, ObservedFunnel } from '../../lib/types'
import { analyzeFunnel, blindSpotHint, parseCounts, pct, type Segment } from '../../lib/funnel'
import { saveAudit } from '../../lib/storage'
import { track } from '../../lib/track'
import { Modal, toast } from '../ui'

const LEVEL_LABEL: Record<FrictionLevel, string> = { low: 'Low', medium: 'Medium', high: 'High' }
const VERDICT: Record<Segment['verdict'], { label: string; cls: string; title: string }> = {
  match: { label: 'Confirmed', cls: 'verdict-match', title: 'Predicted friction matches the real drop-off.' },
  missed: { label: 'Missed', cls: 'verdict-missed', title: 'Real drop-off is worse than FirstRun predicted.' },
  overstated: { label: 'Overstated', cls: 'verdict-over', title: 'FirstRun predicted more friction than your users show.' },
}

export function FunnelOverlay({ audit, onOpenFinding }: { audit: Audit; onOpenFinding: (id: string) => void }) {
  const r = audit.result!
  const readOnly = !!audit.isSample || !!audit.library
  const [editing, setEditing] = useState(false)
  const a = useMemo(() => (audit.funnel ? analyzeFunnel(audit.steps, r, audit.funnel) : null), [audit.funnel, audit.steps, r])
  const findingTitle = (id: string) => r.findings.find((f) => f.id === id)?.title || id
  const stepType = (id: string) => audit.steps.find((s) => s.id === id)?.screenType || 'other'
  const maxDrop = a ? Math.max(0.0001, ...a.segments.map((s) => s.dropRate)) : 1

  return (
    <section id="observed" className="section">
      <div className="section-head">
        <div>
          <h3>Predicted vs. observed</h3>
          <p className="small muted">
            FirstRun's friction map is a prediction from screens. Add how many users reached each step and see where it was right, where
            it missed, and which findings sit on real drop-off.
          </p>
        </div>
        {!readOnly && audit.funnel && (
          <button className="btn btn-sm no-print" onClick={() => setEditing(true)}>
            Edit numbers
          </button>
        )}
      </div>

      {!audit.funnel || !a ? (
        <div className="panel funnel-empty">
          <div>
            <h4>Check the predictions against your funnel</h4>
            {readOnly ? (
              <p className="small muted" style={{ marginTop: 6 }}>
                This audit has no real funnel numbers. In your own audits, paste step counts from PostHog, Mixpanel, Amplitude or a spreadsheet to
                see where the predicted friction matches real drop-off. <a href="#/audit/sample-taskloom-v1">The Taskloom sample</a> shows how it looks.
              </p>
            ) : (
              <p className="small muted" style={{ marginTop: 6 }}>
                Copy step counts from PostHog, Mixpanel, Amplitude or a spreadsheet. You need at least two steps; more steps give a sharper
                picture. Numbers stay in this browser.
              </p>
            )}
            {audit.funnel && !a && (
              <p className="small" style={{ marginTop: 8 }}>
                The numbers saved so far aren't enough to compare. Add a count for at least two steps, starting above zero.
              </p>
            )}
          </div>
          {!readOnly && (
            <button className="btn btn-primary no-print" onClick={() => setEditing(true)}>
              {audit.funnel ? 'Edit numbers' : 'Add funnel numbers'}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="stats funnel-stats">
            <div className="stat">
              <b>{pct(a.conversion)}</b>
              <span>
                of {a.start.toLocaleString()} users reach {a.endLabel === 'Activated' ? 'activation' : a.endLabel}
              </span>
            </div>
            <div className="stat">
              <b>{a.biggest ? pct(a.biggest.share) : '—'}</b>
              <span>{a.biggest ? `of all loss happens at ${a.biggest.label}` : 'no drop-off between measured steps'}</span>
            </div>
            <div className="stat">
              <b>
                {a.matches}/{a.segments.length}
              </b>
              <span>steps where predicted friction matched real drop-off</span>
            </div>
            <div className="stat">
              <b>{a.missed.length}</b>
              <span>{a.missed.length === 1 ? 'step' : 'steps'} worse than FirstRun predicted</span>
            </div>
          </div>

          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table className="data funnel-table">
              <thead>
                <tr>
                  <th>Step</th>
                  <th>Predicted</th>
                  <th>Observed drop-off</th>
                  <th>Verdict</th>
                  <th>Findings here</th>
                </tr>
              </thead>
              <tbody>
                {a.segments.map((s) => (
                  <tr key={s.stepIds.join('-')} className={s === a.biggest ? 'is-biggest' : ''}>
                    <td>
                      <b className="small">{s.label}</b>
                      <div className="tiny muted num">
                        {s.from.toLocaleString()} → {s.to.toLocaleString()}
                        {s.toLabel === 'Activated' ? ' activated' : ''}
                      </div>
                    </td>
                    <td>
                      <span className={`tag tag-${s.predicted}`}>{LEVEL_LABEL[s.predicted]}</span>
                    </td>
                    <td style={{ minWidth: 190 }}>
                      <div className="dropbar" aria-hidden>
                        <i className={`lvl-bg-${s.observed}`} style={{ width: `${Math.max(2, (s.dropRate / maxDrop) * 100)}%` }} />
                      </div>
                      <div className="tiny num" style={{ marginTop: 4 }}>
                        <b>{pct(s.dropRate)}</b> leave here <span className="muted">· {pct(s.share)} of all loss</span>
                        {s.increase && <span className="muted"> · count went up</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`tag ${VERDICT[s.verdict].cls}`} title={VERDICT[s.verdict].title}>
                        {VERDICT[s.verdict].label}
                      </span>
                    </td>
                    <td>
                      {s.findingIds.length ? (
                        <span className="row" style={{ gap: 4 }}>
                          {s.findingIds.map((id) => (
                            <button key={id} className="chip-link" title={findingTitle(id)} onClick={() => onOpenFinding(id)}>
                              {id}
                            </button>
                          ))}
                        </span>
                      ) : (
                        <span className="tiny muted">None</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {a.blindSpots.length > 0 && (
            <div className="callout callout-warn" style={{ marginTop: 16 }}>
              <b>Real drop-off FirstRun did not explain.</b>
              <ul className="small" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                {a.blindSpots.map((s) => (
                  <li key={s.label}>
                    {pct(s.share)} of all loss happens at <b>{s.label}</b>, and no finding points here.{' '}
                    <span className="muted">{blindSpotHint(stepType(s.stepIds[0]))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid-2" style={{ marginTop: 16 }}>
            <div className="panel">
              <h4 style={{ marginBottom: 4 }}>Findings, re-ranked by real drop-off</h4>
              <p className="tiny muted" style={{ marginBottom: 12 }}>
                Share of all lost users in the steps each finding points at. Start with the top of this list.
              </p>
              <ol className="ranked">
                {a.ranked.map((x) => (
                  <li key={x.findingId}>
                    <button className="chip-link" onClick={() => onOpenFinding(x.findingId)}>
                      {x.findingId}
                    </button>
                    <span className="small">{findingTitle(x.findingId)}</span>
                    <span className="tiny num muted">{x.measured ? pct(x.share) : 'not measured'}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="panel">
              <h4 style={{ marginBottom: 8 }}>How to read this</h4>
              <ul className="tiny muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
                <li>A count is the number of users who reached a step. Users lost at a step reached it but not the next measured one.</li>
                <li>
                  Observed level: a step holding {pct(a.thresholds.high)} or more of all loss is high, {pct(a.thresholds.medium)} or more is
                  medium.{a.segments.length < 6 ? ' The bar is higher when few steps are measured.' : ''}
                </li>
                <li>
                  <b>Missed</b> steps are where to look past the screens: errors, load times, emails. <b>Overstated</b> steps may be fine to
                  leave alone for now.
                </li>
                <li>This shows correlation with the flow, not cause. Run the experiments to prove a fix.</li>
                {audit.funnel?.source || audit.funnel?.period ? (
                  <li>
                    Data: {[audit.funnel.source, audit.funnel.period].filter(Boolean).join(', ')}.
                  </li>
                ) : null}
                {a.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}

      {!readOnly && editing && <FunnelEditor audit={audit} open onClose={() => setEditing(false)} />}
    </section>
  )
}

function FunnelEditor({ audit, open, onClose }: { audit: Audit; open: boolean; onClose: () => void }) {
  const init = () => ({
    counts: Object.fromEntries(audit.steps.map((s) => [s.id, audit.funnel?.counts[s.id] ?? null])) as Record<string, number | null>,
    activated: audit.funnel?.activated ?? null,
    source: audit.funnel?.source || '',
    period: audit.funnel?.period || '',
  })
  const [draft, setDraft] = useState(init)
  const [paste, setPaste] = useState('')
  const [startAt, setStartAt] = useState(audit.steps[0]?.id || 'P1')

  const reset = () => {
    setDraft(init())
    setPaste('')
  }

  const fillFromPaste = () => {
    const nums = parseCounts(paste)
    if (!nums.length) {
      toast('No numbers found in what you pasted')
      return
    }
    const startIdx = Math.max(0, audit.steps.findIndex((s) => s.id === startAt))
    const counts = { ...draft.counts }
    let k = 0
    for (let i = startIdx; i < audit.steps.length && k < nums.length; i++, k++) counts[audit.steps[i].id] = nums[k]
    const usedActivated = k < nums.length
    const activated = usedActivated ? nums[k] : draft.activated
    setDraft({ ...draft, counts, activated })
    toast(`Filled ${k + (usedActivated ? 1 : 0)} values. Check them against your tool.`)
  }

  const setCount = (id: string, v: string) => {
    const n = v.trim() === '' ? null : Math.max(0, Math.round(Number(v.replace(/[,\s]/g, ''))))
    setDraft({ ...draft, counts: { ...draft.counts, [id]: Number.isFinite(n as number) ? n : null } })
  }

  const measured = Object.values(draft.counts).filter((v) => typeof v === 'number').length + (typeof draft.activated === 'number' ? 1 : 0)

  async function save() {
    const funnel: ObservedFunnel = { ...draft, updatedAt: Date.now() }
    await saveAudit({ ...audit, funnel })
    track('Funnel saved', { points: measured >= 6 ? '6+' : String(measured), activated: typeof draft.activated === 'number' })
    toast('Funnel numbers saved in this browser')
    onClose()
  }

  async function clear() {
    if (!confirm('Remove the funnel numbers from this audit?')) return
    const { funnel: _f, ...rest } = audit
    void _f
    await saveAudit(rest as Audit)
    track('Funnel cleared')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        reset()
        onClose()
      }}
      label="Funnel numbers"
      className="modal-roomy"
    >
      <div className="stack" style={{ ['--gap' as string]: '18px' }}>
        <div>
          <h3>Funnel numbers</h3>
          <p className="small muted" style={{ marginTop: 6 }}>
            How many users reached each step, for one cohort and period. Leave a step blank if you don't track it. Numbers stay in this
            browser and are included when you export the audit.
          </p>
        </div>

        <details className="paste-box">
          <summary className="small">Paste from your analytics tool</summary>
          <div className="stack" style={{ ['--gap' as string]: '10px', marginTop: 10 }}>
            <p className="tiny muted">
              One step per line, in flow order. FirstRun takes the count on each line and ignores percentages, so a funnel table copied
              from PostHog, Mixpanel or Amplitude usually works as is.
            </p>
            <textarea
              className="textarea mono"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'Signed up\t1,000\nVerified email\t640\t64%\nCreated workspace\t520'}
              aria-label="Pasted funnel counts"
            />
            <div className="row" style={{ gap: 8 }}>
              <label className="row tiny" style={{ gap: 6 }}>
                First line is
                <select className="select select-sm" value={startAt} onChange={(e) => setStartAt(e.target.value)}>
                  {audit.steps.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} {s.title}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn btn-sm" onClick={fillFromPaste} disabled={!paste.trim()}>
                Fill the table
              </button>
            </div>
          </div>
        </details>

        <div className="table-wrap">
          <table className="data funnel-edit">
            <thead>
              <tr>
                <th>Step</th>
                <th style={{ width: 170 }}>Users who reached it</th>
              </tr>
            </thead>
            <tbody>
              {audit.steps.map((s) => (
                <tr key={s.id}>
                  <td>
                    <span className="small">
                      <b>{s.id}</b> {s.title}
                    </span>
                    {s.isValueMoment && <span className="tag" style={{ marginLeft: 8 }}>First value</span>}
                  </td>
                  <td>
                    <input
                      className="input input-sm num"
                      inputMode="numeric"
                      value={draft.counts[s.id] ?? ''}
                      onChange={(e) => setCount(s.id, e.target.value)}
                      placeholder="—"
                      aria-label={`Users who reached ${s.id} ${s.title}`}
                    />
                  </td>
                </tr>
              ))}
              <tr>
                <td>
                  <span className="small">
                    <b>Activated</b> <span className="muted">{audit.context.activationEvent || 'reached the activation event'}</span>
                  </span>
                </td>
                <td>
                  <input
                    className="input input-sm num"
                    inputMode="numeric"
                    value={draft.activated ?? ''}
                    onChange={(e) => {
                      const v = e.target.value.trim()
                      const n = v === '' ? null : Math.max(0, Math.round(Number(v.replace(/[,\s]/g, ''))))
                      setDraft({ ...draft, activated: Number.isFinite(n as number) ? n : null })
                    }}
                    placeholder="optional"
                    aria-label="Users who activated"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid-2">
          <label className="field">
            <span className="label">
              Source <span className="opt">optional</span>
            </span>
            <input className="input" value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} placeholder="PostHog" />
          </label>
          <label className="field">
            <span className="label">
              Period or cohort <span className="opt">optional</span>
            </span>
            <input className="input" value={draft.period} onChange={(e) => setDraft({ ...draft, period: e.target.value })} placeholder="New sign-ups, Nov 1–30" />
          </label>
        </div>

        <div className="spread">
          <span>
            {audit.funnel && (
              <button className="btn btn-sm btn-ghost" onClick={clear}>
                Remove numbers
              </button>
            )}
          </span>
          <span className="row" style={{ gap: 8 }}>
            <span className="tiny muted">{measured < 2 ? 'Add at least two counts.' : `${measured} points`}</span>
            <button className="btn btn-primary" disabled={measured < 2} onClick={save}>
              Compare with predictions
            </button>
          </span>
        </div>
      </div>
    </Modal>
  )
}
