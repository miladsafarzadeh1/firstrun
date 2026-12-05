/**
 * Predicted vs. observed.
 *
 * Users enter how many people reached each step (from PostHog, Mixpanel, Amplitude…).
 * We turn that into drop-off per segment, compare it with FirstRun's predicted friction,
 * and re-rank findings by how much real loss sits where they point.
 *
 * Conventions
 * - A count means "users who reached (saw) this step".
 * - Users lost at a step = reached it, but did not reach the next measured point.
 *   With unmeasured steps in between, the loss belongs to the whole segment.
 * - Observed level is based on each segment's share of all users lost before the last
 *   measured point, so it is comparable across flows of different sizes.
 *   With 6+ measured segments: ≥ 25% of the loss = high, ≥ 10% = medium, else low.
 *   With fewer segments each one naturally holds more of the loss, so the bars rise
 *   (high ≥ 1.5 ÷ segments, medium ≥ 0.6 ÷ segments) to keep "high" meaning "well above an even share".
 */
import type { AuditResult, FrictionLevel, ObservedFunnel, Step } from './types'

export const SHARE_HIGH = 0.25
export const SHARE_MEDIUM = 0.1
const LEVEL_RANK: Record<FrictionLevel, number> = { low: 0, medium: 1, high: 2 }

export type Verdict = 'match' | 'missed' | 'overstated'

export interface Segment {
  /** Steps whose users are counted in this segment's loss (first one is the measured step). */
  stepIds: string[]
  label: string
  from: number // users at the start
  to: number // users at the next measured point
  toLabel: string
  lost: number
  dropRate: number // lost / from
  share: number // lost / total lost
  observed: FrictionLevel
  predicted: FrictionLevel
  verdict: Verdict
  findingIds: string[]
  increase: boolean // more users at the next point than at this one (e.g. users joining mid-flow)
}

export interface FunnelAnalysis {
  segments: Segment[]
  thresholds: { high: number; medium: number }
  start: number
  end: number
  endLabel: string
  conversion: number // end / start
  totalLost: number
  biggest?: Segment
  matches: number
  missed: Segment[] // observed higher than predicted
  overstated: Segment[] // predicted higher than observed
  blindSpots: Segment[] // observed high, no finding points here
  ranked: { findingId: string; share: number; measured: boolean }[]
  notes: string[]
}

export function thresholds(segmentCount: number) {
  const n = Math.max(1, segmentCount)
  return { high: Math.max(SHARE_HIGH, 1.5 / n), medium: Math.max(SHARE_MEDIUM, 0.6 / n) }
}

export function observedLevel(share: number, totalLost: number, segmentCount = 8): FrictionLevel {
  if (totalLost <= 0) return 'low'
  const t = thresholds(segmentCount)
  if (share >= t.high) return 'high'
  if (share >= t.medium) return 'medium'
  return 'low'
}

export function measuredPoints(steps: Step[], funnel: ObservedFunnel) {
  const pts: { index: number; count: number; label: string }[] = []
  steps.forEach((s, i) => {
    const c = funnel.counts[s.id]
    if (typeof c === 'number' && Number.isFinite(c) && c >= 0) pts.push({ index: i, count: c, label: `${s.id} ${s.title}` })
  })
  if (typeof funnel.activated === 'number' && Number.isFinite(funnel.activated) && funnel.activated >= 0) {
    pts.push({ index: steps.length, count: funnel.activated, label: 'Activated' })
  }
  return pts
}

export function analyzeFunnel(steps: Step[], result: AuditResult, funnel: ObservedFunnel): FunnelAnalysis | null {
  const pts = measuredPoints(steps, funnel)
  if (pts.length < 2 || pts[0].count <= 0) return null
  const notes: string[] = []

  const friction = new Map(result.friction.map((f) => [f.stepId, f.level]))
  const raw = pts.slice(0, -1).map((p, k) => {
    const next = pts[k + 1]
    const ids = steps.slice(p.index, next.index).map((s) => s.id)
    const lost = Math.max(0, p.count - next.count)
    return { p, next, ids, lost, increase: next.count > p.count }
  })
  const totalLost = raw.reduce((a, r) => a + r.lost, 0)
  if (raw.some((r) => r.increase)) {
    notes.push('Some steps have more users than the step before. People may join mid-flow (invites, deep links), or the events count different things. Those gaps are treated as zero loss.')
  }

  const segments: Segment[] = raw.map(({ p, next, ids, lost, increase }) => {
    const share = totalLost > 0 ? lost / totalLost : 0
    const observed = observedLevel(share, totalLost, raw.length)
    const predicted = ids.reduce<FrictionLevel>((m, id) => {
      const l = friction.get(id) || 'low'
      return LEVEL_RANK[l] > LEVEL_RANK[m] ? l : m
    }, 'low')
    const diff = LEVEL_RANK[observed] - LEVEL_RANK[predicted]
    const verdict: Verdict = diff === 0 ? 'match' : diff > 0 ? 'missed' : 'overstated'
    const findingIds = result.findings.filter((f) => f.stepIds.some((id) => ids.includes(id))).map((f) => f.id)
    const first = steps[p.index]
    const last = steps[next.index - 1]
    return {
      stepIds: ids,
      label: ids.length > 1 ? `${first.id}–${last.id} ${first.title} → ${last.title}` : `${first.id} ${first.title}`,
      from: p.count,
      to: next.count,
      toLabel: next.label,
      lost,
      dropRate: p.count > 0 ? lost / p.count : 0,
      share,
      observed,
      predicted,
      verdict,
      findingIds,
      increase,
    }
  })

  // Re-rank findings: share of real loss in the segments each finding points at.
  const measuredSteps = new Set(segments.flatMap((s) => s.stepIds))
  const ranked = result.findings
    .map((f) => {
      const segs = segments.filter((s) => s.stepIds.some((id) => f.stepIds.includes(id)))
      return {
        findingId: f.id,
        share: segs.reduce((a, s) => a + s.share, 0),
        measured: f.stepIds.some((id) => measuredSteps.has(id)),
      }
    })
    .sort((a, b) => Number(b.measured) - Number(a.measured) || b.share - a.share)

  const start = pts[0].count
  const end = pts[pts.length - 1].count
  const biggest = [...segments].sort((a, b) => b.lost - a.lost)[0]

  return {
    segments,
    thresholds: thresholds(raw.length),
    start,
    end,
    endLabel: pts[pts.length - 1].label,
    conversion: start > 0 ? end / start : 0,
    totalLost,
    biggest: biggest && biggest.lost > 0 ? biggest : undefined,
    matches: segments.filter((s) => s.verdict === 'match').length,
    missed: segments.filter((s) => s.verdict === 'missed'),
    overstated: segments.filter((s) => s.verdict === 'overstated'),
    blindSpots: segments.filter((s) => s.observed === 'high' && s.findingIds.length === 0),
    ranked,
    notes,
  }
}

/**
 * Parse numbers pasted from an analytics tool. Accepts one value per line,
 * "Step name, 1,234", "Step name\t1234\t62%", CSV exports, etc.
 * Takes the first integer-looking count on each line and ignores percentages.
 */
export function parseCounts(text: string): number[] {
  const out: number[] = []
  for (const line of text.split(/\r?\n/)) {
    const cleaned = line
      .replace(/-?\d+(?:[.,]\d+)?\s*%/g, ' ') // drop percentages
      .replace(/(\d),(?=\d{3}\b)/g, '$1') // 1,234 -> 1234
      .replace(/(\d)[\s  ](?=\d{3}\b)/g, '$1') // 1 234 -> 1234
    const nums = [...cleaned.matchAll(/(?:^|[^\w.])(\d+(?:\.\d+)?)(?![\w.])/g)].map((m) => Number(m[1]))
    // Prefer the largest number on the line: step labels like "Step 3" carry small numbers.
    const pick = nums.filter((n) => Number.isFinite(n))
    if (pick.length) out.push(Math.round(Math.max(...pick)))
  }
  return out
}

/** Hints for what screenshots cannot show, by screen type. Used for blind spots. */
export function blindSpotHint(screenType: string): string {
  switch (screenType) {
    case 'verification':
      return 'Screenshots cannot show email delivery time, spam folders or expired codes.'
    case 'signup':
      return 'Screenshots cannot show validation errors, SSO failures or duplicate-account dead ends.'
    case 'permission':
      return 'Screenshots cannot show how many people deny the system prompt.'
    case 'paywall':
      return 'Screenshots cannot show price sensitivity or payment failures.'
    case 'setup':
    case 'invite':
      return 'Screenshots cannot show whether people leave to fetch information (teammate emails, logos, credentials) and never return.'
    default:
      return 'Screenshots cannot show load times, errors or bugs. Watch session recordings for this step.'
  }
}

export const pct = (n: number) => `${Math.round(n * 100)}%`
