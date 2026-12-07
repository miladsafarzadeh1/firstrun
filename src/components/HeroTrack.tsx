import { useEffect, useRef } from 'react'
import type { Audit } from '../lib/types'
import { overallScore, scoreBand } from '../lib/rubric'
import { flowStats, formatDuration, ice } from '../lib/pipeline'
import { analyzeFunnel, pct } from '../lib/funnel'

const SEV = { high: 0, medium: 1, low: 2 } as const
const RUN_MS = 4200

/**
 * The landing hero picture: a sample flow drawn as one course from sign-up to the finish
 * flag at first value. On first view a marker runs it, spending time on each step in
 * proportion to how long a new user would (so the slow, high-friction steps visibly drag),
 * and the course colours in behind it. The audit's two sharpest calls are bracketed under
 * the steps they are about. All data comes from the sample report.
 */
export function HeroTrack({ audit }: { audit: Audit }) {
  const r = audit.result!
  const steps = audit.steps
  const n = steps.length
  const overall = overallScore(r.scores)
  const band = scoreBand(overall)
  const stats = flowStats(steps)
  const level = new Map(r.friction.map((f) => [f.stepId, f.level]))
  const shot = new Map(audit.screens.map((s) => [s.id, s.dataUrl]))
  const col = (stepId: string) => steps.findIndex((s) => s.id === stepId) + 1

  const top = [...r.findings].sort((a, b) => SEV[a.severity] - SEV[b.severity] || b.confidence - a.confidence)[0]
  const startHere = [...r.experiments].sort((a, b) => ice(b) - ice(a))[0]
  const fa = audit.funnel ? analyzeFunnel(steps, r, audit.funnel) : null
  const missed = fa?.segments.filter((s) => s.verdict === 'missed').sort((a, b) => b.share - a.share)[0]

  const topCols = top ? top.stepIds.map(col).filter((c) => c > 0) : []
  const topStart = topCols.length ? Math.min(...topCols) : 0
  const topSpan = topCols.length ? Math.max(...topCols) - topStart + 1 : 0
  const missCol = missed ? col(missed.stepIds[0]) : 0
  const missText = 2
  const showMiss = missCol > 0 && (!topStart || missCol + missText <= topStart)

  // Run timing: each step's share of the course time is its estimated seconds.
  const valueIdx = steps.findIndex((s) => s.isValueMoment)
  const lastIdx = valueIdx >= 0 ? valueIdx : n - 1
  const secs = steps.map((s, i) => (i <= lastIdx ? Math.max(1, s.estSeconds) : 0))
  const total = secs.reduce((a, b) => a + b, 0)
  const starts = secs.map((_, i) => secs.slice(0, i).reduce((a, b) => a + b, 0))

  const root = useRef<HTMLDivElement>(null)
  const fills = useRef<(HTMLElement | null)[]>([])
  const marker = useRef<HTMLSpanElement>(null)
  const clock = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = root.current
    if (!el) return
    let raf = 0
    let t0 = 0
    let cur = -2
    let running = false

    const frac = (i: number, sim: number) => (secs[i] ? Math.min(1, Math.max(0, (sim - starts[i]) / secs[i])) : 0)
    const paint = (sim: number) => {
      let at = 0
      for (let i = 0; i < n; i++) {
        const fill = fills.current[i]
        if (fill) fill.style.transform = `scaleX(${frac(i, sim)})`
        if (secs[i] && sim >= starts[i]) at = i
      }
      const done = sim >= total
      const key = done ? -1 : at
      if (key !== cur) {
        cur = key
        el.querySelectorAll<HTMLElement>('[data-i]').forEach((node) => {
          const i = Number(node.dataset.i)
          node.classList.toggle('is-here', !done && i === at)
          node.classList.toggle('is-passed', i <= lastIdx && (done || i < at))
        })
      }
      const seg = fills.current[at]?.parentElement
      const m = marker.current
      if (seg && m) {
        const x = seg.offsetLeft + seg.offsetWidth * (done ? 1 : frac(at, sim))
        m.style.transform = `translateX(${x}px)`
        // On phones the course scrolls sideways: keep the runner in view while it runs.
        const sc = el.parentElement
        if (running && sc && sc.scrollWidth > sc.clientWidth + 4) sc.scrollLeft = Math.max(0, x - sc.clientWidth * 0.4)
      }
      if (clock.current) clock.current.textContent = formatDuration(Math.round(Math.min(sim, total)))
      el.classList.toggle('is-done', done)
    }

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce || typeof IntersectionObserver === 'undefined') {
      paint(total)
      return
    }

    paint(0)
    const tick = (now: number) => {
      if (!t0) t0 = now
      const p = Math.min(1, (now - t0) / RUN_MS)
      running = p < 1
      paint(p * total)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect()
          raf = requestAnimationFrame(tick)
        }
      },
      { threshold: 0.3 },
    )
    // Watch the card, not the course: on phones the course is wider than the screen.
    io.observe(el.closest('.track') || el)
    const onResize = () => paint(t0 ? Math.min(total, ((performance.now() - t0) / RUN_MS) * total) : 0)
    window.addEventListener('resize', onResize)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
    // The sample is static: run once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <a className="track" href={`#/audit/${audit.id}`} aria-label="Open the Taskloom sample audit">
      <div className="track-head">
        <p>
          <b>Sample audit</b> <span className="muted">of Taskloom, a fictional project tool</span>
        </p>
        <p className="track-score">
          <b className={`num tone-${band.tone}`} aria-label={`${overall} out of 100`}>
            {overall}
            <span className="score-of" aria-hidden>
              /100
            </span>
          </b>
          <span className={`band-chip ${band.tone}`}>{band.label}</span>
        </p>
      </div>

      <div className="track-scroll">
        <div className="track-course" ref={root} style={{ ['--n' as string]: n }}>
          <div className="track-shots" aria-hidden>
            {steps.map((s, i) => {
              const src = shot.get(s.screenIds[0])
              return (
                <span key={s.id} data-i={i} className={`ts-shot ${s.isValueMoment ? 'is-value' : ''}`}>
                  {src && <img src={src} alt="" />}
                  {s.isValueMoment && <span className="ts-flag checker" />}
                </span>
              )
            })}
          </div>
          <div className="track-line" aria-hidden>
            {steps.map((s, i) => (
              <span key={s.id} className={`tl-seg tl-${level.get(s.id) || 'low'}`}>
                <i
                  ref={(e) => {
                    fills.current[i] = e
                  }}
                />
              </span>
            ))}
            <span className="tl-marker" ref={marker} />
          </div>
          <ol className="track-steps">
            {steps.map((s, i) => {
              const lv = level.get(s.id) || 'low'
              return (
                <li key={s.id} data-i={i} className="ts">
                  <span className="ts-id num">{s.id}</span>
                  <span className="ts-name">{s.title}</span>
                  <span className="sr-only">, {lv} friction{s.isValueMoment ? ', first value' : ''}</span>
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      <div className="track-notes" style={{ ['--n' as string]: n }}>
        {showMiss && missed && (
          <div className="note" style={{ gridColumn: `${missCol} / span ${missText}`, ['--b' as string]: 1, ['--t' as string]: missText }}>
            <span className="note-bracket" aria-hidden />
            <p>
              <span className="tag verdict-missed">Missed</span> <b>{missed.label}</b>
            </p>
            <p className="muted">The screens looked fine. Real users disagreed: {pct(missed.share)} of all drop-off happens here.</p>
          </div>
        )}
        {top && topStart > 0 && (
          <div className="note" style={{ gridColumn: `${topStart} / ${n + 1}`, ['--b' as string]: topSpan, ['--t' as string]: n - topStart + 1 }}>
            <span className="note-bracket" aria-hidden />
            <p>
              <span className={`tag tag-${top.severity}`}>{top.severity === 'high' ? 'High' : top.severity === 'medium' ? 'Medium' : 'Low'}</span>{' '}
              <b>{top.title}</b>
            </p>
            {startHere && (
              <p className="muted">
                Fix first: {startHere.title.charAt(0).toLowerCase() + startHere.title.slice(1)}, {ice(startHere)}/10 ICE.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="track-ends small">
        <span>
          Sign-up to first value: <b className="num">{stats.stepsToValue} steps</b>, about{' '}
          <b className="num" ref={clock}>
            {formatDuration(stats.secondsToValue)}
          </b>
        </span>
        <span className="track-open">Open the full report</span>
      </div>
    </a>
  )
}
