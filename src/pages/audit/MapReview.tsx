import { useEffect, useRef, useState } from 'react'
import { track } from '../../lib/track'
import type { Audit, AuditContext, Inferred, ScreenType, Step } from '../../lib/types'
import { SCREEN_TYPES } from '../../lib/rubric'
import { saveAudit } from '../../lib/storage'
import { startAnalysis, startMapping } from '../../lib/runner'
import { flowStats, formatDuration, estimateRun } from '../../lib/pipeline'
import { getModel, isMockMode } from '../../lib/settings'
import { Lane, LaneLegend } from '../../components/Lane'
import { ScreenViewer } from '../../components/ScreenViewer'
import { Confidence, Icon } from '../../components/ui'
import { ClaudeFollowUp } from '../../components/ClaudeFollowUp'
import { useSettings } from '../../lib/hooks'

type CtxKey = 'productType' | 'persona' | 'activationEvent' | 'platform'
const CHIPS: { key: CtxKey; label: string }[] = [
  { key: 'activationEvent', label: 'Activation event' },
  { key: 'persona', label: 'Target user' },
  { key: 'productType', label: 'Product type' },
  { key: 'platform', label: 'Platform' },
]

export function MapReview({ audit }: { audit: Audit }) {
  const [steps, setSteps] = useState<Step[]>(audit.steps)
  const [ctx, setCtx] = useState<AuditContext>(audit.context)
  const [viewing, setViewing] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [followUp, setFollowUp] = useState(false)
  const { hasKey } = useSettings()
  // Without a key (e.g. an audit that came from a Claude chat), re-scoring is a follow-up in that chat.
  const viaChat = !hasKey && !isMockMode()
  const latest = useRef({ steps, ctx })
  latest.current = { steps, ctx }

  // debounced persistence
  useEffect(() => {
    if (!dirty) return
    const t = setTimeout(() => {
      saveAudit({ ...audit, steps: latest.current.steps, context: latest.current.ctx })
      setDirty(false)
    }, 700)
    return () => clearTimeout(t)
  }, [steps, ctx, dirty, audit])

  const update = (i: number, patch: Partial<Step>) => {
    setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))
    setDirty(true)
  }
  const setValue = (i: number) => {
    setSteps((s) => s.map((x, j) => ({ ...x, isValueMoment: j === i ? !x.isValueMoment : false })))
    setDirty(true)
  }
  const remove = (i: number) => {
    setSteps((s) => renumber(s.filter((_, j) => j !== i)))
    setDirty(true)
  }
  const move = (i: number, d: -1 | 1) => {
    setSteps((s) => {
      const j = i + d
      if (j < 0 || j >= s.length) return s
      const c = [...s]
      ;[c[i], c[j]] = [c[j], c[i]]
      return renumber(c)
    })
    setDirty(true)
  }
  const mergeUp = (i: number) => {
    if (i === 0) return
    setSteps((s) => {
      const c = [...s]
      const a = c[i - 1]
      const b = c[i]
      c[i - 1] = {
        ...a,
        screenIds: [...a.screenIds, ...b.screenIds],
        inputFields: a.inputFields + b.inputFields,
        decisions: a.decisions + b.decisions,
        estSeconds: a.estSeconds + b.estSeconds,
        isValueMoment: a.isValueMoment || b.isValueMoment,
        observations: [a.observations, b.observations].filter(Boolean).join(' '),
      }
      c.splice(i, 1)
      return renumber(c)
    })
    setDirty(true)
  }

  async function run() {
    await saveAudit({ ...audit, steps, context: ctx, status: 'mapped' })
    if (!isMockMode()) track('Map approved', { method: viaChat ? 'claude-chat' : 'api-key', edited: dirty ? 'yes' : 'no' })
    if (viaChat) setFollowUp(true)
    else startAnalysis(audit.id)
  }

  const stats = flowStats(steps)
  const est = estimateRun(audit.screens, getModel())
  const noValue = !steps.some((s) => s.isValueMoment)

  return (
    <div className="page">
      <div className="page-head spread">
        <div>
          <h2>Check the map before FirstRun judges it</h2>
          <p className="lead">
            This is how FirstRun read your flow. Fix anything it got wrong: every finding in the audit will be built on this map.
          </p>
        </div>
      </div>

      <section className="panel">
        <div className="spread" style={{ marginBottom: 6 }}>
          <h4>
            {ctx.productName}
            {audit.version > 1 && <span className="tag" style={{ marginLeft: 8 }}>v{audit.version}</span>}
          </h4>
          <span className="small muted num">
            {stats.totalSteps} steps, {stats.reachesValue ? `first value at step ${stats.stepsToValue} after ~${formatDuration(stats.secondsToValue)}` : 'no value moment marked'}
          </span>
        </div>
        {audit.inferred?.productSummary && <p className="small muted" style={{ marginBottom: 12 }}>{audit.inferred.productSummary}</p>}
        <Lane steps={steps} screens={audit.screens} onSelect={(s) => document.getElementById(`step-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })} />
        <div style={{ marginTop: 10 }}>
          <LaneLegend hasFriction={false} />
        </div>
      </section>

      <section className="section" style={{ marginTop: 40 }}>
        <div className="section-head">
          <div>
            <h3>What FirstRun assumed</h3>
            <p className="small muted">Highlighted items are low-confidence guesses. Correct them so the scoring targets the right outcome.</p>
          </div>
        </div>
        <div className="chips">
          {CHIPS.map((c) => (
            <AssumptionChip
              key={c.key}
              label={c.label}
              value={ctx[c.key]}
              inferred={audit.inferred?.[c.key]}
              userProvided={!!audit.context[c.key] && audit.context[c.key] !== audit.inferred?.[c.key]?.value}
              onChange={(v) => {
                setCtx((x) => ({ ...x, [c.key]: v }))
                setDirty(true)
              }}
            />
          ))}
        </div>
      </section>

      <section className="section" style={{ marginTop: 40 }}>
        <div className="section-head">
          <div>
            <h3>Steps</h3>
            <p className="small muted">Mark the first step where the user gets real value. Merge screens that belong to the same step.</p>
          </div>
        </div>
        <div className="stack" style={{ ['--gap' as string]: '10px' }}>
          {steps.map((s, i) => (
            <div key={s.id + i} id={`step-${s.id}`} className={`step-edit ${s.isValueMoment ? 'is-value' : ''}`}>
              <div className="step-shots">
                {s.screenIds.map((id) => {
                  const sc = audit.screens.find((x) => x.id === id)
                  return (
                    sc && (
                      <button key={id} onClick={() => setViewing(id)} aria-label={`View ${id}`}>
                        <img src={sc.dataUrl} alt="" />
                      </button>
                    )
                  )
                })}
                <span className="tiny faint">{s.screenIds.join(', ')}</span>
              </div>
              <div className="step-fields">
                <div className="row" style={{ gap: 8 }}>
                  <span className="tag tag-ink">{s.id}</span>
                  <input className="input input-sm" style={{ flex: 1, minWidth: 180, fontWeight: 600 }} value={s.title} onChange={(e) => update(i, { title: e.target.value })} aria-label="Step title" />
                  <select className="select input-sm" style={{ width: 'auto' }} value={s.screenType} onChange={(e) => update(i, { screenType: e.target.value as ScreenType })} aria-label="Step type">
                    {SCREEN_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <label>
                  <span className="mini-label">What the user has to do</span>
                  <input className="input input-sm" value={s.userAction} onChange={(e) => update(i, { userAction: e.target.value })} />
                </label>
                <div className="step-nums">
                  <NumField label="Fields" value={s.inputFields} onChange={(v) => update(i, { inputFields: v })} />
                  <NumField label="Decisions" value={s.decisions} onChange={(v) => update(i, { decisions: v })} />
                  <NumField label="Seconds" value={s.estSeconds} onChange={(v) => update(i, { estSeconds: v })} />
                  <div>
                    <button className="value-toggle" aria-pressed={s.isValueMoment} onClick={() => setValue(i)}>
                      <span className="checker" style={{ width: 14, height: 10, border: '1px solid currentColor', borderRadius: 2, ['--c' as string]: 'currentColor' }} />
                      {s.isValueMoment ? 'First value' : 'Mark as first value'}
                    </button>
                  </div>
                </div>
                {s.observations && <p className="tiny muted">{s.observations}</p>}
              </div>
              <div className="step-tools">
                <button className="btn btn-icon btn-ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" title="Move up">
                  <Icon name="up" />
                </button>
                <button className="btn btn-icon btn-ghost" onClick={() => move(i, 1)} disabled={i === steps.length - 1} aria-label="Move down" title="Move down">
                  <Icon name="down" />
                </button>
                <button className="btn btn-icon btn-ghost" onClick={() => mergeUp(i)} disabled={i === 0} aria-label="Merge into previous step" title="Merge into previous step">
                  <Icon name="plus" />
                </button>
                <button className="btn btn-icon btn-ghost" onClick={() => remove(i)} disabled={steps.length <= 1} aria-label="Remove step" title="Remove step">
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="feedback-bar no-print" style={{ marginTop: 32 }}>
        <span className="small">
          {noValue ? 'No step is marked as first value. FirstRun will treat value as not reached.' : audit.result ? 'Looks right? Re-score the audit on this map.' : 'Looks right? Run the full audit.'}{' '}
          {viaChat ? (
            <span style={{ opacity: 0.7 }}>Runs as one follow-up message in your Claude chat.</span>
          ) : (
            !isMockMode() && <span style={{ opacity: 0.7 }}>Estimated cost ~${est.cost.toFixed(2)}</span>
          )}
        </span>
        <span className="row" style={{ gap: 8 }}>
          {audit.result ? (
            <button
              className="btn btn-sm"
              style={{ ['--bg' as string]: 'transparent', ['--fg' as string]: 'var(--canvas)', ['--bd' as string]: 'color-mix(in srgb, var(--canvas) 35%, transparent)' }}
              onClick={() => saveAudit({ ...audit, steps, context: ctx, status: 'complete' })}
            >
              Back to the report
            </button>
          ) : (
            !viaChat && (
              <button
                className="btn btn-sm"
                style={{ ['--bg' as string]: 'transparent', ['--fg' as string]: 'var(--canvas)', ['--bd' as string]: 'color-mix(in srgb, var(--canvas) 35%, transparent)' }}
                onClick={() => {
                  if (confirm('Re-map from scratch? Your edits to the steps will be replaced.')) startMapping(audit.id)
                }}
              >
                Re-map
              </button>
            )
          )}
          <button className="btn btn-sm" onClick={run}>
            {viaChat ? 'Re-score in Claude' : audit.result ? 'Re-run the audit' : 'Run the audit'}
          </button>
        </span>
      </div>

      <ScreenViewer screens={audit.screens} steps={steps} openId={viewing} onClose={() => setViewing(null)} />
      <ClaudeFollowUp audit={{ ...audit, steps, context: ctx }} kind="rescore" open={followUp} onClose={() => setFollowUp(false)} />
    </div>
  )
}

function renumber(steps: Step[]): Step[] {
  return steps.map((s, i) => ({ ...s, id: `P${i + 1}` }))
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label>
      <span className="mini-label">{label}</span>
      <input
        className="input input-sm num"
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(Math.max(0, Math.round(Number(e.target.value) || 0)))}
      />
    </label>
  )
}

function AssumptionChip({
  label,
  value,
  inferred,
  userProvided,
  onChange,
}: {
  label: string
  value: string
  inferred?: Inferred
  userProvided: boolean
  onChange: (v: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const edited = !userProvided && inferred && value !== inferred.value
  const lowConf = !userProvided && !edited && inferred && inferred.confidence < 0.6
  return (
    <div className={`assume ${lowConf ? 'low-conf' : ''}`}>
      <div className="spread">
        <span className="k">{label}</span>
        {userProvided ? (
          <span className="tiny muted">You provided this</span>
        ) : edited ? (
          <span className="tiny muted">Edited by you</span>
        ) : inferred ? (
          <Confidence value={inferred.confidence} />
        ) : null}
      </div>
      {editing ? (
        <form
          className="row"
          style={{ marginTop: 6, gap: 6 }}
          onSubmit={(e) => {
            e.preventDefault()
            onChange(draft.trim())
            setEditing(false)
          }}
        >
          <input className="input input-sm" style={{ flex: 1 }} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="btn btn-sm btn-primary" type="submit">
            Save
          </button>
        </form>
      ) : (
        <div className="spread" style={{ alignItems: 'flex-start' }}>
          <div className="v">{value || <span className="faint">Not set</span>}</div>
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              setDraft(value)
              setEditing(true)
            }}
          >
            Edit
          </button>
        </div>
      )}
      {inferred?.reason && !userProvided && !editing && <div className="why">{inferred.reason}</div>}
    </div>
  )
}
