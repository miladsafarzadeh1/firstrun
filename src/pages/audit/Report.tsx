import { useEffect, useState } from 'react'
import type { Audit, FindingFeedback } from '../../lib/types'
import { DIMENSION_BY_ID, overallScore, scoreBand } from '../../lib/rubric'
import { flowStats, formatDuration, usageCost } from '../../lib/pipeline'
import { saveAudit, deleteAudit, getAudit } from '../../lib/storage'
import { startAnalysis } from '../../lib/runner'
import { toMarkdown, teardownPost, download, exportJson, slug } from '../../lib/export'
import { modelInfo, isMockMode } from '../../lib/settings'
import { navigate } from '../../lib/hooks'
import { Lane, LaneLegend } from '../../components/Lane'
import { ScreenViewer } from '../../components/ScreenViewer'
import { FindingCard } from '../../components/report/FindingCard'
import { ExperimentCard } from '../../components/report/ExperimentCard'
import { FunnelOverlay } from '../../components/report/FunnelOverlay'
import { Icon, Menu, ScoreSeg, copyText, toast, Confidence } from '../../components/ui'
import '../../components/report/report.css'

export function Report({ audit }: { audit: Audit }) {
  const r = audit.result!
  const [viewing, setViewing] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Record<string, FindingFeedback>>(audit.feedback || {})
  const [parent, setParent] = useState<Audit | undefined>()

  useEffect(() => {
    setFeedback(audit.feedback || {})
  }, [audit.id, audit.revisions, audit.feedback])

  useEffect(() => {
    if (audit.parentId) getAudit(audit.parentId).then(setParent)
  }, [audit.parentId])

  const overall = overallScore(r.scores)
  const band = scoreBand(overall)
  const stats = flowStats(audit.steps)
  const pr = parent?.result
  const pOverall = pr ? overallScore(pr.scores) : undefined
  const pStats = parent ? flowStats(parent.steps) : undefined
  const readOnly = !!audit.isSample

  const setFb = (id: string, fb: FindingFeedback | null) => {
    const next = { ...feedback }
    if (fb) next[id] = fb
    else delete next[id]
    setFeedback(next)
    saveAudit({ ...audit, feedback: next })
  }
  const disagreements = Object.values(feedback).filter((f) => f.verdict === 'disagree').length

  const toc = [
    ['verdict', 'Verdict'],
    ['flow', 'Friction map'],
    ['observed', audit.funnel ? 'Predicted vs. observed' : 'Add funnel data'],
    ...(r.priorComparison?.length ? [['diff', `Since v${parent?.version ?? audit.version - 1}`]] : []),
    ['findings', 'Findings'],
    ['experiments', 'Experiments'],
    ['scores', 'Scores'],
    ['tracking', 'Tracking plan'],
    ['notes', 'Limits and usage'],
  ]

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="page">
      {readOnly && (
        <div className="callout callout-info no-print" style={{ marginBottom: 24 }}>
          This is a sample report for Taskloom, a fictional product. <a href="#/new">Audit your own onboarding</a> to get one for your flow.
        </div>
      )}

      <div className="spread" style={{ marginBottom: 28 }}>
        <div>
          <div className="row" style={{ gap: 8, marginBottom: 6 }}>
            <span className="tag">v{audit.version}</span>
            <span className="small muted">
              Audited {new Date(audit.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
              {audit.revisions > 0 && `, revised ${audit.revisions}× with your feedback`}
            </span>
          </div>
          <h2>{audit.context.productName}</h2>
        </div>
        <div className="row no-print" style={{ gap: 8 }}>
          <Menu label="Export">
            {(close) => (
              <>
                <button
                  onClick={() => {
                    download(`firstrun-${slug(audit.context.productName)}-v${audit.version}.md`, toMarkdown(audit), 'text/markdown')
                    close()
                  }}
                >
                  Markdown report
                  <small>For Notion, Linear, GitHub or docs</small>
                </button>
                <button
                  onClick={() => {
                    close()
                    setTimeout(() => window.print(), 50)
                  }}
                >
                  PDF
                  <small>Opens print; choose "Save as PDF"</small>
                </button>
                <button
                  onClick={() => {
                    copyText(teardownPost(audit), 'Teardown post copied')
                    close()
                  }}
                >
                  Copy teardown post
                  <small>A short summary for LinkedIn or X</small>
                </button>
                <button
                  onClick={() => {
                    exportJson(audit)
                    close()
                  }}
                >
                  Audit file (.json)
                  <small>Import it in another browser</small>
                </button>
              </>
            )}
          </Menu>
          {!readOnly && (
            <Menu label="More">
              {(close) => (
                <>
                  <button
                    onClick={async () => {
                      close()
                      if (confirm('Go back to the flow map? Running the audit again will replace this report.')) {
                        await saveAudit({ ...audit, status: 'mapped' })
                      }
                    }}
                  >
                    Edit the flow map
                    <small>Fix steps, then run the audit again</small>
                  </button>
                  <button
                    onClick={async () => {
                      close()
                      if (confirm(`Delete this audit of ${audit.context.productName}? This cannot be undone.`)) {
                        await deleteAudit(audit.id)
                        toast('Audit deleted')
                        navigate('/audits')
                      }
                    }}
                  >
                    Delete audit
                  </button>
                </>
              )}
            </Menu>
          )}
          <a className="btn btn-sm btn-cta" href={readOnly ? '#/new' : `#/new?from=${audit.id}`}>
            <Icon name="plus" size={14} />
            {readOnly ? 'Audit your onboarding' : 'Audit a new version'}
          </a>
        </div>
      </div>

      <div className="report-layout">
        <nav className="toc no-print" aria-label="Report sections">
          {toc.map(([id, label]) => (
            <a
              key={id}
              href={`#/audit/${audit.id}`}
              onClick={(e) => {
                e.preventDefault()
                jump(id)
              }}
            >
              {label}
              {id === 'findings' && <span className="faint num">{r.findings.length}</span>}
              {id === 'experiments' && <span className="faint num">{r.experiments.length}</span>}
            </a>
          ))}
        </nav>

        <div>
          <section id="verdict" className="verdict" style={{ scrollMarginTop: 84 }}>
            <div>
              <div className={`big-score ${band.tone}`}>{overall}</div>
              <div className="small" style={{ marginTop: 8 }}>
                <b>{band.label}</b> <span className="muted">out of 100</span>
                {pOverall !== undefined && <Delta value={overall - pOverall} suffix={` vs v${parent!.version}`} />}
              </div>
            </div>
            <div className="stack" style={{ ['--gap' as string]: '12px' }}>
              <h2>{r.headline}</h2>
              <p className="muted" style={{ maxWidth: '70ch' }}>
                {r.summary}
              </p>
            </div>
          </section>

          <div className="stats" style={{ marginTop: 32 }}>
            <div className="stat">
              <b>
                {stats.stepsToValue ?? '—'}
                {pStats && stats.stepsToValue && pStats.stepsToValue ? <Delta value={pStats.stepsToValue - stats.stepsToValue} invertLabel /> : null}
              </b>
              <span>{stats.reachesValue ? (stats.totalSteps > (stats.stepsToValue || 0) ? `steps to first value (flow has ${stats.totalSteps})` : 'steps to first value') : 'value not reached in the captured flow'}</span>
            </div>
            <div className="stat">
              <b>
                {formatDuration(stats.secondsToValue)}
                {pStats?.secondsToValue && stats.secondsToValue ? <Delta value={pStats.secondsToValue - stats.secondsToValue} invertLabel unit="s" /> : null}
              </b>
              <span>estimated time to value</span>
            </div>
            <div className="stat">
              <b>
                {stats.fieldsToValue}
                {pStats ? <Delta value={pStats.fieldsToValue - stats.fieldsToValue} invertLabel /> : null}
              </b>
              <span>fields before value</span>
            </div>
            <div className="stat">
              <b>
                {stats.decisionsToValue}
                {pStats ? <Delta value={pStats.decisionsToValue - stats.decisionsToValue} invertLabel /> : null}
              </b>
              <span>decisions before value</span>
            </div>
          </div>

          <section id="flow" className="section">
            <div className="section-head">
              <div>
                <h3>Friction map</h3>
                <p className="small muted">Each step is coloured by friction. Select a step to see its screen.</p>
              </div>
            </div>
            <div className="panel">
              <Lane steps={audit.steps} screens={audit.screens} friction={r.friction} onSelect={(s) => setViewing(s.screenIds[0])} />
              <div style={{ marginTop: 12 }}>
                <LaneLegend />
              </div>
            </div>
          </section>

          <FunnelOverlay
            audit={audit}
            onOpenFinding={(id) => document.getElementById(`finding-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          />

          {r.priorComparison && r.priorComparison.length > 0 && (
            <section id="diff" className="section">
              <div className="section-head">
                <div>
                  <h3>Since v{parent?.version ?? audit.version - 1}</h3>
                  <p className="small muted">
                    What happened to each finding from the previous audit.{' '}
                    {parent && <a href={`#/audit/${parent.id}`}>Open v{parent.version}</a>}
                  </p>
                </div>
                <div className="row small" style={{ gap: 8 }}>
                  {(['resolved', 'improved', 'persists', 'regressed'] as const).map((st) => {
                    const n = r.priorComparison!.filter((p) => p.status === st).length
                    return n ? (
                      <span key={st} className={`tag status-${st}`}>
                        {n} {st}
                      </span>
                    ) : null
                  })}
                </div>
              </div>
              <div className="panel diff-list" style={{ paddingTop: 6, paddingBottom: 6 }}>
                {r.priorComparison.map((p) => (
                  <div key={p.priorId} className="diff-item">
                    <span>
                      <span className={`tag status-${p.status}`}>{p.status}</span>
                    </span>
                    <span>
                      <b>{p.priorTitle}</b>
                      <span className="muted"> {p.note}</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section id="findings" className="section">
            <div className="section-head">
              <div>
                <h3>Findings</h3>
                <p className="small muted">
                  Ranked by likely impact on activation.{' '}
                  {!readOnly && 'Tell FirstRun where it is wrong and it will re-evaluate with your context.'}
                </p>
              </div>
            </div>
            <div className="stack" style={{ ['--gap' as string]: '14px' }}>
              {r.findings.map((f) => (
                <FindingCard
                  key={`${audit.revisions}-${f.id}`}
                  finding={f}
                  readOnly={readOnly}
                  feedback={feedback[f.id]}
                  onFeedback={(fb) => setFb(f.id, fb)}
                  onOpenScreen={setViewing}
                />
              ))}
              {r.findings.length === 0 && <p className="muted">No significant issues found in the captured flow.</p>}
            </div>
            {!readOnly && disagreements > 0 && (
              <div className="feedback-bar no-print">
                <span className="small">
                  You disagreed with {disagreements} finding{disagreements > 1 ? 's' : ''}. FirstRun can re-score the flow with your context.
                  {!isMockMode() && audit.source !== 'claude-chat' && <span style={{ opacity: 0.7 }}> Costs about the same as the first analysis.</span>}
                  {audit.source === 'claude-chat' && <span style={{ opacity: 0.7 }}> This uses your API key. Without one, tell Claude in the same chat and paste the new result into a new audit.</span>}
                </span>
                <button className="btn btn-sm" onClick={() => startAnalysis(audit.id, { withFeedback: true })}>
                  Re-evaluate with my feedback
                </button>
              </div>
            )}
            {r.strengths.length > 0 && (
              <div className="panel" style={{ marginTop: 20 }}>
                <h4 style={{ marginBottom: 12 }}>Keep these</h4>
                <ul className="strengths">
                  {r.strengths.map((s, i) => (
                    <li key={i}>
                      <Icon name="check" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section id="experiments" className="section">
            <div className="section-head">
              <div>
                <h3>Experiments</h3>
                <p className="small muted">Ordered by ICE: the average of impact, confidence and ease, each scored 1–10.</p>
              </div>
            </div>
            {r.activationDefinition && (
              <div className="callout" style={{ marginBottom: 16 }}>
                <b>Measure everything against one activation event: </b>
                {r.activationDefinition.event}, {r.activationDefinition.window.charAt(0).toLowerCase() + r.activationDefinition.window.slice(1)}.{' '}
                <span className="muted">{r.activationDefinition.rationale}</span>
              </div>
            )}
            <div className="stack" style={{ ['--gap' as string]: '14px' }}>
              {r.experiments.map((e) => (
                <ExperimentCard key={e.id} experiment={e} onFinding={(id) => document.getElementById(`finding-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })} />
              ))}
            </div>
          </section>

          <section id="scores" className="section">
            <div className="section-head">
              <div>
                <h3>Scores by dimension</h3>
                <p className="small muted">Each dimension is scored 0–3 against the FirstRun framework anchors.</p>
              </div>
            </div>
            <div className="score-rows">
              {r.scores.map((s) => {
                const prev = pr?.scores.find((p) => p.dimension === s.dimension)
                return (
                  <div key={s.dimension} className="score-row">
                    <span className="name">{DIMENSION_BY_ID[s.dimension].name}</span>
                    <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <ScoreSeg score={s.score} />
                      {prev && prev.score !== s.score && <span className={`delta ${s.score > prev.score ? 'up' : 'down'}`}>{s.score > prev.score ? `+${s.score - prev.score}` : s.score - prev.score}</span>}
                    </span>
                    <span className="why muted">
                      {s.rationale}{' '}
                      <span style={{ display: 'inline-block' }}>
                        <Confidence value={s.confidence} label={false} />
                      </span>
                    </span>
                  </div>
                )
              })}
            </div>
          </section>

          <section id="tracking" className="section">
            <div className="section-head">
              <div>
                <h3>Tracking plan</h3>
                <p className="small muted">The events you need to see the funnel and measure the experiments.</p>
              </div>
              <button
                className="btn btn-sm no-print"
                onClick={() => copyText(JSON.stringify(r.instrumentation, null, 2), 'Tracking plan copied as JSON')}
              >
                Copy as JSON
              </button>
            </div>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Fires when</th>
                    <th>Properties</th>
                    <th>Why</th>
                  </tr>
                </thead>
                <tbody>
                  {r.instrumentation.map((t) => (
                    <tr key={t.event}>
                      <td>
                        <code>{t.event}</code>
                      </td>
                      <td>{t.trigger}</td>
                      <td className="muted">{t.properties.join(', ')}</td>
                      <td className="muted">{t.purpose}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="notes" className="section">
            <div className="grid-2">
              <div className="panel">
                <h4 style={{ marginBottom: 10 }}>What this audit cannot see</h4>
                <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                  {r.limitations.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                  <li>Findings are likely effects based on the screens. Confirm drop-off points with your own funnel data.</li>
                </ul>
              </div>
              <div className="panel">
                <h4 style={{ marginBottom: 10 }}>Context and usage</h4>
                <dl className="small" style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 14px' }}>
                  <dt className="muted">Activation event</dt>
                  <dd style={{ margin: 0 }}>{audit.context.activationEvent || '—'}</dd>
                  <dt className="muted">Target user</dt>
                  <dd style={{ margin: 0 }}>{audit.context.persona || '—'}</dd>
                  <dt className="muted">Model</dt>
                  <dd style={{ margin: 0 }}>{audit.source === 'claude-chat' ? 'Claude chat (result pasted in)' : modelInfo(audit.model).label}</dd>
                  {!readOnly && audit.source !== 'claude-chat' && (
                    <>
                      <dt className="muted">Tokens used</dt>
                      <dd style={{ margin: 0 }} className="num">
                        {audit.usage.inputTokens.toLocaleString()} in, {audit.usage.outputTokens.toLocaleString()} out (~$
                        {usageCost(audit.usage, audit.model).toFixed(2)})
                      </dd>
                    </>
                  )}
                </dl>
              </div>
            </div>
          </section>
        </div>
      </div>

      <ScreenViewer screens={audit.screens} steps={audit.steps} openId={viewing} onClose={() => setViewing(null)} />
    </div>
  )
}

function Delta({ value, suffix = '', invertLabel, unit = '' }: { value: number; suffix?: string; invertLabel?: boolean; unit?: string }) {
  if (!value) return null
  // value > 0 means "better" for all callers
  const good = value > 0
  const shown = invertLabel ? -value : value
  const text = unit === 's' ? `${shown > 0 ? '+' : '−'}${formatDuration(Math.abs(shown))}` : `${shown > 0 ? '+' : '−'}${Math.abs(shown)}`
  return (
    <span className={`delta ${good ? 'up' : 'down'}`} style={{ marginLeft: 8, fontSize: '0.8rem', fontWeight: 650, fontFamily: 'var(--body)' }}>
      {text}
      {suffix}
    </span>
  )
}
