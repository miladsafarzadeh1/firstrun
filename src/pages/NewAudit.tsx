import { useCallback, useEffect, useRef, useState } from 'react'
import type { Audit, AuditContext, Screen } from '../lib/types'
import { imageFileToScreens, videoFileToScreens, dataUrlToScreen, MAX_SCREENS, formatTime } from '../lib/images'
import { getSample, SAMPLE_V1_ID } from '../lib/sample'
import { estimateRun } from '../lib/pipeline'
import { getModel, isMockMode, modelInfo } from '../lib/settings'
import { newId, saveAudit } from '../lib/storage'
import { startMapping } from '../lib/runner'
import { navigate, useAudit, useSettings } from '../lib/hooks'
import { Icon, Modal, Spinner, toast } from '../components/ui'
import { ApiKeyForm } from '../components/ApiKeyForm'
import { ScreenViewer } from '../components/ScreenViewer'
import { ClaudeHandoff } from '../components/ClaudeHandoff'
import { bucket, track } from '../lib/track'
import './pages.css'

type Pending = Omit<Screen, 'id'> & { key: string }

const PLATFORMS = ['Web (desktop)', 'Web (mobile)', 'iOS app', 'Android app', 'Desktop app', 'Other']

const emptyContext: AuditContext = {
  productName: '',
  productType: '',
  persona: '',
  activationEvent: '',
  platform: '',
  notes: '',
  metrics: {},
}

let keySeq = 0
const nextKey = () => `k${++keySeq}`

export function NewAudit({ fromId }: { fromId?: string }) {
  const parent = useAudit(fromId)
  const { hasKey, model } = useSettings()
  const mock = isMockMode()
  const [screens, setScreens] = useState<Pending[]>([])
  const [ctx, setCtx] = useState<AuditContext>(emptyContext)
  const [showMetrics, setShowMetrics] = useState(false)
  const [busy, setBusy] = useState<{ label: string; progress?: number; cancellable?: boolean } | null>(null)
  const [drag, setDrag] = useState(false)
  const [keyOpen, setKeyOpen] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [handoffOpen, setHandoffOpen] = useState(false)
  // Original recordings, kept only in memory so the Claude handoff zip can include them.
  const [recordings, setRecordings] = useState<File[]>([])
  const [usingSample, setUsingSample] = useState(false)
  const sampleRef = useRef(false) // read inside addFiles, which is memoized
  const [submitting, setSubmitting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (parent) {
      setCtx({ ...parent.context, productName: parent.context.productName.replace(/\s*\(sample\)$/, '') })
      if (Object.values(parent.context.metrics || {}).some(Boolean)) setShowMetrics(true)
    }
  }, [parent])

  const addedRef = useRef(false) // 'Screens added' fires once per New audit visit
  const addFiles = useCallback(
    async (files: File[]) => {
      const images = files.filter((f) => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      const videos = files.filter((f) => f.type.startsWith('video/'))
      const other = files.length - images.length - videos.length
      if (other > 0) toast(`${other} file${other > 1 ? 's' : ''} skipped — use images or a video`)
      const out: Pending[] = []
      // Real screens replace the sample ones instead of mixing with them.
      const replaceSample = sampleRef.current && images.length + videos.length > 0
      if (replaceSample) {
        sampleRef.current = false
        setUsingSample(false)
        setCtx((c) => (c.productName === 'Taskloom (sample)' ? { ...c, productName: '', notes: '' } : c))
      }
      try {
        for (let i = 0; i < images.length; i++) {
          setBusy({ label: `Preparing images (${i + 1} of ${images.length})`, progress: i / images.length })
          const parts = await imageFileToScreens(images[i])
          parts.forEach((p) => out.push({ ...p, key: nextKey() }))
        }
        for (const v of videos) {
          const ac = new AbortController()
          abortRef.current = ac
          setBusy({ label: `Finding distinct screens in ${v.name}`, progress: 0, cancellable: true })
          const frames = await videoFileToScreens(v, {
            maxFrames: 30,
            signal: ac.signal,
            onProgress: (p, kept) => setBusy({ label: `Finding distinct screens in ${v.name} (${kept} found)`, progress: p, cancellable: true }),
          })
          frames.forEach((p) => out.push({ ...p, key: nextKey() }))
          if (frames.length) setRecordings((r) => (r.some((f) => f.name === v.name && f.size === v.size) ? r : [...r, v]))
          toast(`${frames.length} screens extracted from the recording`)
        }
      } catch (e) {
        if (!(e instanceof Error && e.message === 'Cancelled')) toast(e instanceof Error ? e.message : 'Could not read that file')
      } finally {
        setBusy(null)
        abortRef.current = null
      }
      if (out.length && !addedRef.current) {
        addedRef.current = true
        track('Screens added', {
          screens: bucket(out.length),
          source: videos.length ? (images.length ? 'mixed' : 'recording') : 'images',
        })
      }
      setScreens((prev) => {
        const merged = [...(replaceSample ? [] : prev), ...out]
        if (merged.length > MAX_SCREENS) toast(`Kept the first ${MAX_SCREENS} screens. Remove some to add more.`)
        return merged.slice(0, MAX_SCREENS)
      })
    },
    [],
  )

  // paste screenshots straight from the clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'))
      if (files.length) {
        e.preventDefault()
        addFiles(files.map((f, i) => new File([f], `pasted-${Date.now()}-${i}.png`, { type: f.type })))
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [addFiles])

  /** Load the Taskloom sample screens so people can try the real flow before capturing their own. */
  async function loadSampleScreens() {
    const sample = getSample(SAMPLE_V1_ID)
    if (!sample) return
    setBusy({ label: 'Loading the sample screens', progress: 0 })
    try {
      const out: Pending[] = []
      for (let i = 0; i < sample.screens.length; i++) {
        const sc = sample.screens[i]
        setBusy({ label: `Loading the sample screens (${i + 1} of ${sample.screens.length})`, progress: i / sample.screens.length })
        out.push({ ...(await dataUrlToScreen(sc.dataUrl, `taskloom-${sc.id}.jpg`, sc)), key: nextKey() })
      }
      setScreens(out)
      setRecordings([])
      setUsingSample(true)
      sampleRef.current = true
      setCtx((c) => ({
        ...c,
        productName: c.productName || 'Taskloom (sample)',
        notes: c.notes || 'Fictional sample product used to try FirstRun.',
      }))
      track('Sample screens loaded')
    } catch {
      toast('Could not load the sample screens')
    } finally {
      setBusy(null)
    }
  }

  const move = (i: number, d: -1 | 1) =>
    setScreens((s) => {
      const j = i + d
      if (j < 0 || j >= s.length) return s
      const c = [...s]
      ;[c[i], c[j]] = [c[j], c[i]]
      return c
    })

  const est = estimateRun(screens, model)
  const canRun = screens.length >= 2 && ctx.productName.trim().length > 0 && !busy && !submitting
  const viewerScreens: Screen[] = screens.map((s, i) => ({ ...s, id: `S${i + 1}` }))
  const canHandoff = screens.length >= 2 && !busy && !submitting
  // The "Run it here with your key" link: never a dead click. No key yet → ask for one
  // (the audit starts as soon as it's saved, if the screens are ready). Key saved but
  // something missing → say what, and point at it.
  const runWithKey = () => {
    if (!hasKey && !mock) {
      setKeyOpen(true)
      return
    }
    if (!canRun) {
      if (screens.length < 2) toast('Add at least 2 screens first.')
      else if (!ctx.productName.trim()) {
        toast('Add the product name first.')
        nameRef.current?.focus()
      }
      return
    }
    run()
  }

  const openHandoff = (from: string) => {
    if (!canHandoff) return
    setKeyOpen(false)
    setHandoffOpen(true)
    track('Claude handoff opened', { from, screens: bucket(screens.length) })
    if (parent) track('New version started', { method: 'claude-chat' })
  }
  const handoffScreens: Screen[] = screens.map(({ key: _k, ...s }, i) => {
    void _k
    return { ...s, id: `S${i + 1}` }
  })

  async function run(keyJustAdded = false) {
    if (!canRun) return
    if (!hasKey && !mock && !keyJustAdded) {
      setKeyOpen(true)
      return
    }
    setSubmitting(true)
    const now = Date.now()
    const audit: Audit = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      version: parent ? parent.version + 1 : 1,
      parentId: parent ? parent.id : undefined,
      status: 'draft',
      context: { ...ctx, productName: ctx.productName.trim() },
      screens: screens.map(({ key: _k, ...s }, i) => {
        void _k
        return { ...s, id: `S${i + 1}` }
      }),
      steps: [],
      feedback: {},
      revisions: 0,
      model: getModel(),
      usage: { inputTokens: 0, outputTokens: 0 },
    }
    try {
      await saveAudit(audit)
      if (parent && !mock) track('New version started', { method: 'api-key' })
      startMapping(audit.id)
      navigate(`/audit/${audit.id}`)
    } catch (e) {
      setSubmitting(false)
      toast(
        e instanceof Error && /quota/i.test(e.message)
          ? 'Your browser storage is full. Delete old audits in Audits, then try again.'
          : 'Could not save the audit in this browser.',
      )
    }
  }

  const set = <K extends keyof AuditContext>(k: K, v: AuditContext[K]) => setCtx((c) => ({ ...c, [k]: v }))
  const setMetric = (k: keyof AuditContext['metrics'], v: string) => setCtx((c) => ({ ...c, metrics: { ...c.metrics, [k]: v } }))

  return (
    <div className="page">
      <div className="page-head">
        <h2>{parent ? `New version of ${ctx.productName || 'this product'}` : 'New audit'}</h2>
        <p className="lead">
          {parent
            ? `Upload the updated flow. FirstRun will audit it and compare it with v${parent.version}.`
            : 'Upload the path a brand-new user takes from sign-up to their first meaningful result.'}
        </p>
      </div>

      <div className="new-layout">
        <div className="stack" style={{ ['--gap' as string]: '40px' }}>
          <section>
            <div className="step-label">
              <span className="n">1</span>
              <h3>Upload the flow</h3>
            </div>
            <div
              className={`dropzone ${drag ? 'drag' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => !busy && fileRef.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                if (!busy) addFiles(Array.from(e.dataTransfer.files))
              }}
            >
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/*,video/mp4,video/webm,video/quicktime"
                hidden
                onChange={(e) => {
                  addFiles(Array.from(e.target.files || []))
                  e.target.value = ''
                }}
              />
              {busy ? (
                <div className="stack" style={{ maxWidth: 420, margin: '0 auto', ['--gap' as string]: '12px' }}>
                  <div className="row" style={{ justifyContent: 'center' }}>
                    <Spinner /> <span>{busy.label}</span>
                  </div>
                  {busy.progress !== undefined && (
                    <div className="progress">
                      <i style={{ width: `${Math.round(busy.progress * 100)}%` }} />
                    </div>
                  )}
                  {busy.cancellable && (
                    <button
                      className="btn btn-sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        abortRef.current?.abort()
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="row" style={{ justifyContent: 'center', marginBottom: 10 }}>
                    <Icon name="upload" size={22} />
                  </div>
                  <p style={{ fontWeight: 600 }}>Drop screenshots or a screen recording here</p>
                  <p className="small muted" style={{ marginTop: 6 }}>
                    PNG, JPG or WebP in flow order, or an MP4 / WebM recording up to 10 minutes. You can also paste screenshots.
                  </p>
                  <span className="btn btn-sm" style={{ marginTop: 16 }}>
                    Choose files
                  </span>
                </>
              )}
            </div>

            {screens.length === 0 && !busy && !parent && (
              <p className="small muted try-sample">
                No screens handy?{' '}
                <button className="linklike" onClick={loadSampleScreens}>
                  Try the flow with sample screens
                </button>{' '}
                from Taskloom, a fictional product. Use your own for real findings.
              </p>
            )}
            {usingSample && screens.length > 0 && (
              <div className="callout callout-info small" style={{ marginTop: 16 }}>
                These are sample screens from Taskloom, a fictional product, so you can see how mapping and scoring work. Use your own screens
                for real findings.
              </div>
            )}

            {screens.length > 0 && (
              <div style={{ marginTop: 20 }}>
                <div className="spread" style={{ marginBottom: 12 }}>
                  <p className="small muted">
                    {screens.length} screens, in the order the user sees them. Images are sorted by file name; use the arrows to fix the order.
                  </p>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      setScreens([])
                      setRecordings([])
                      setUsingSample(false)
                      sampleRef.current = false
                    }}
                  >
                    Remove all
                  </button>
                </div>
                {screens.length > 30 && (
                  <div className="callout callout-warn small" style={{ marginBottom: 12 }}>
                    Audits work best with 5–25 screens. Remove duplicates or loading states to keep findings sharp and cost down.
                  </div>
                )}
                <div className="screens-grid">
                  {screens.map((s, i) => (
                    <div className="screen-tile" key={s.key}>
                      <button className="img" onClick={() => setViewing(`S${i + 1}`)} aria-label={`View screen S${i + 1}`}>
                        <img src={s.dataUrl} alt="" />
                      </button>
                      <div className="bar">
                        <span className="tile-label">
                          <b>S{i + 1}</b>
                          {s.timestamp !== undefined && <span className="faint">{formatTime(s.timestamp)}</span>}
                        </span>
                        <span className="tile-actions">
                          <button className="btn btn-icon btn-ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier">
                            <span style={{ transform: 'rotate(-90deg)', display: 'inline-flex' }}>
                              <Icon name="up" />
                            </span>
                          </button>
                          <button className="btn btn-icon btn-ghost" onClick={() => move(i, 1)} disabled={i === screens.length - 1} aria-label="Move later">
                            <span style={{ transform: 'rotate(90deg)', display: 'inline-flex' }}>
                              <Icon name="up" />
                            </span>
                          </button>
                          <button className="btn btn-icon btn-ghost" onClick={() => setScreens((x) => x.filter((_, j) => j !== i))} aria-label="Remove screen">
                            <Icon name="trash" />
                          </button>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section>
            <div className="step-label">
              <span className="n">2</span>
              <h3>Tell FirstRun what it is looking at</h3>
            </div>
            <div className="panel stack">
              <label className="field">
                <span className="label">Product name</span>
                <input ref={nameRef} className="input" value={ctx.productName} onChange={(e) => set('productName', e.target.value)} placeholder="Acme Analytics" />
              </label>
              <label className="field">
                <span className="label">
                  Activation event <span className="opt">optional</span>
                </span>
                <input
                  className="input"
                  value={ctx.activationEvent}
                  onChange={(e) => set('activationEvent', e.target.value)}
                  placeholder="Creates a dashboard and connects one data source within 24 hours"
                />
                <span className="hint">The action that best predicts a user sticks around. Leave it blank and FirstRun will suggest one for you to confirm.</span>
              </label>
              <div className="grid-2">
                <label className="field">
                  <span className="label">
                    Target user <span className="opt">optional</span>
                  </span>
                  <input className="input" value={ctx.persona} onChange={(e) => set('persona', e.target.value)} placeholder="Ops lead at a 50-person startup" />
                </label>
                <label className="field">
                  <span className="label">
                    Platform <span className="opt">optional</span>
                  </span>
                  <select className="select" value={ctx.platform} onChange={(e) => set('platform', e.target.value)}>
                    <option value="">Let FirstRun tell from the screens</option>
                    {PLATFORMS.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                <span className="label">
                  Anything the screens don't show <span className="opt">optional</span>
                </span>
                <textarea
                  className="textarea"
                  value={ctx.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  placeholder="Most users arrive from a teammate's invite. We send a welcome email after sign-up."
                />
              </label>
              {showMetrics ? (
                <div>
                  <span className="label">
                    Current metrics <span className="opt">optional, used to frame the experiments</span>
                  </span>
                  <div className="grid-2" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
                    <input className="input" value={ctx.metrics.signupToActivation || ''} onChange={(e) => setMetric('signupToActivation', e.target.value)} placeholder="Sign-up → activation, e.g. 22%" aria-label="Sign-up to activation rate" />
                    <input className="input" value={ctx.metrics.d1Retention || ''} onChange={(e) => setMetric('d1Retention', e.target.value)} placeholder="Day-1 retention" aria-label="Day 1 retention" />
                    <input className="input" value={ctx.metrics.d7Retention || ''} onChange={(e) => setMetric('d7Retention', e.target.value)} placeholder="Day-7 retention" aria-label="Day 7 retention" />
                  </div>
                </div>
              ) : (
                <div>
                  <button className="btn btn-sm" onClick={() => setShowMetrics(true)}>
                    Add current metrics
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        <aside className="new-side">
          <div className="panel estimate">
            <h4>Before you run it</h4>
            <dl>
              <dt>Screens</dt>
              <dd>{screens.length}</dd>
              {hasKey || mock ? (
                <>
                  <dt>Model</dt>
                  <dd>{modelInfo(model).label}</dd>
                  <dt>Estimated tokens</dt>
                  <dd>{screens.length ? `~${Math.round((est.inputTokens + est.outputTokens) / 1000)}k` : '—'}</dd>
                  <dt>Estimated cost</dt>
                  <dd>{mock ? 'Free (mock mode)' : screens.length ? `~$${est.cost.toFixed(2)}` : '—'}</dd>
                </>
              ) : (
                <>
                  <dt>Runs on</dt>
                  <dd>Your Claude plan</dd>
                  <dt>Cost</dt>
                  <dd>Free, no API key</dd>
                </>
              )}
            </dl>

            {hasKey || mock ? (
              <>
                <p className="tiny muted" style={{ marginTop: 10 }}>
                  Billed by Anthropic to your API key. You can review the flow map before the main analysis runs.{' '}
                  <a href="#/settings">Change model</a>
                </p>
                <button className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: 16 }} disabled={!canRun} onClick={() => run()}>
                  {submitting ? <Spinner /> : 'Map the flow'}
                </button>
                {!canRun && !busy && (
                  <p className="tiny muted" style={{ marginTop: 8 }}>
                    {screens.length < 2 ? 'Add at least 2 screens.' : !ctx.productName.trim() ? 'Add the product name.' : ''}
                  </p>
                )}
                {!mock && (
                  <p className="tiny muted" style={{ marginTop: 12 }}>
                    Or{' '}
                    <button className="linklike" disabled={!canHandoff} onClick={() => openHandoff('sidebar-secondary')}>
                      run it in your Claude chat
                    </button>{' '}
                    on your plan instead.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="tiny muted" style={{ marginTop: 10 }}>
                  You get one PDF to drop into a Claude chat, then paste the result back here for the full report.
                </p>
                <button
                  className="btn btn-primary btn-lg"
                  style={{ width: '100%', marginTop: 16 }}
                  disabled={!canHandoff}
                  onClick={() => openHandoff('sidebar')}
                >
                  Audit free with your Claude account
                </button>
                {!canHandoff && !busy && (
                  <p className="tiny muted" style={{ marginTop: 8 }}>
                    Add at least 2 screens.
                  </p>
                )}
                <p className="tiny muted" style={{ marginTop: 12 }}>
                  Have a Claude Platform API key?{' '}
                  <button className="linklike" onClick={runWithKey}>
                    Run it here with your key
                  </button>
                  . Faster, and you can re-evaluate findings in place.
                </p>
              </>
            )}
          </div>
        </aside>
      </div>

      <ScreenViewer screens={viewerScreens} openId={viewing} onClose={() => setViewing(null)} />

      <Modal open={keyOpen} onClose={() => setKeyOpen(false)} label="Add your API key">
        <div className="stack">
          <h3>Add your Anthropic API key</h3>
          <p className="small muted">
            FirstRun calls Claude from your browser with your own key, so audits are billed to you by Anthropic and nothing passes through a
            FirstRun server.
          </p>
          <ApiKeyForm
            onSaved={() => {
              setKeyOpen(false)
              setTimeout(() => run(true), 0)
            }}
          />
          <p className="small muted" style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}>
            No API credits? Most people use a Claude plan, not the API.{' '}
            <button className="linklike" onClick={() => openHandoff('key-modal')}>
              Audit free with your Claude account
            </button>{' '}
            and get the same report.
          </p>
        </div>
      </Modal>

      <ClaudeHandoff
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        screens={handoffScreens}
        context={ctx}
        parent={parent || undefined}
        recordings={screens.some((x) => x.timestamp !== undefined) ? recordings : []}
      />
    </div>
  )
}
