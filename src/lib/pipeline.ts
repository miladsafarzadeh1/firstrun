import { callTool, type ContentBlock } from './anthropic'
import { base64Of, imageTokens, mediaTypeOf, formatTime } from './images'
import { MAP_SYSTEM, MAP_TOOL, SCORE_SYSTEM, SCORE_TOOL, PLAN_SYSTEM, PLAN_TOOL } from './prompts'
import { DIMENSIONS, DIMENSION_IDS, DIMENSION_BY_ID, SCREEN_TYPES, clamp } from './rubric'
import { modelInfo, isMockMode } from './settings'
import { mockMap, mockScore, mockPlan } from './mock'
import type {
  Audit,
  AuditResult,
  AuditContext,
  DimensionId,
  Experiment,
  Finding,
  Inferred,
  ScreenType,
  Step,
  StepFriction,
  TrackingEvent,
  Usage,
  DimensionScore,
  PriorFindingStatus,
} from './types'

export interface RunDeps {
  apiKey: string
  model: string
  signal?: AbortSignal
  onStatus?: (message: string) => void
}

/* ---------------------------- estimates ---------------------------- */

export function estimateRun(screens: { width: number; height: number }[], model: string) {
  const img = screens.reduce((a, s) => a + imageTokens(s.width, s.height), 0)
  const inputTokens = img * 2 + 9000 // two vision passes + prompts/rubric/plan
  const outputTokens = 2500 + screens.length * 120 + 5500 + 4000
  const m = modelInfo(model)
  const cost = (inputTokens / 1e6) * m.inputPerMTok + (outputTokens / 1e6) * m.outputPerMTok
  return { inputTokens, outputTokens, cost }
}

export function usageCost(u: Usage, model: string) {
  const m = modelInfo(model)
  return (u.inputTokens / 1e6) * m.inputPerMTok + (u.outputTokens / 1e6) * m.outputPerMTok
}

const addUsage = (a: Usage, b: Usage): Usage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
})

/* ---------------------------- prompt pieces ---------------------------- */

function screenBlocks(audit: Audit): ContentBlock[] {
  const blocks: ContentBlock[] = [
    {
      type: 'text',
      text: `Below are ${audit.screens.length} screenshots of the onboarding flow, in the order the user moved through them. Each is labelled with its screen ID.`,
    },
  ]
  for (const s of audit.screens) {
    const ts = s.timestamp !== undefined ? ` (recording ${formatTime(s.timestamp)})` : ''
    blocks.push({ type: 'text', text: `Screen ${s.id}${ts}` })
    blocks.push({ type: 'image', source: { type: 'base64', media_type: mediaTypeOf(s.dataUrl), data: base64Of(s.dataUrl) } })
  }
  return blocks
}

export function contextText(ctx: AuditContext, heading = 'PRODUCT CONTEXT') {
  const lines = [
    `${heading}:`,
    `- Product: ${ctx.productName || '(not provided)'}`,
    `- Product type: ${ctx.productType || '(not provided)'}`,
    `- Target persona: ${ctx.persona || '(not provided)'}`,
    `- Activation event: ${ctx.activationEvent || '(not provided)'}`,
    `- Platform: ${ctx.platform || '(not provided)'}`,
  ]
  if (ctx.notes) lines.push(`- Notes from the team: ${ctx.notes}`)
  const m = ctx.metrics || {}
  const metricBits = [
    m.signupToActivation && `sign-up → activation ${m.signupToActivation}`,
    m.d1Retention && `D1 retention ${m.d1Retention}`,
    m.d7Retention && `D7 retention ${m.d7Retention}`,
  ].filter(Boolean)
  if (metricBits.length) lines.push(`- Baseline metrics (provided by the team): ${metricBits.join(', ')}`)
  return lines.join('\n')
}

export function stepsText(steps: Step[]) {
  return JSON.stringify(
    steps.map((s) => ({
      id: s.id,
      screens: s.screenIds,
      title: s.title,
      type: s.screenType,
      userAction: s.userAction,
      inputFields: s.inputFields,
      decisions: s.decisions,
      estSeconds: s.estSeconds,
      isValueMoment: s.isValueMoment,
      observations: s.observations,
    })),
    null,
    1,
  )
}

/* ---------------------------- stage 1: map ---------------------------- */

export interface RawMap {
  context: {
    productName?: string
    productSummary: string
    productType: Inferred
    persona: Inferred
    activationEvent: Inferred
    platform: Inferred
  }
  steps: Omit<Step, 'id'>[]
}

export async function runMapping(audit: Audit, deps: RunDeps): Promise<Audit> {
  deps.onStatus?.(`Reading ${audit.screens.length} screens and reconstructing the flow…`)
  let raw: RawMap
  let usage: Usage
  if (isMockMode()) {
    raw = await mockMap(audit)
    usage = { inputTokens: 0, outputTokens: 0 }
  } else {
    const res = await callTool<RawMap>({
      apiKey: deps.apiKey,
      model: deps.model,
      system: MAP_SYSTEM,
      tool: MAP_TOOL,
      maxTokens: 12000,
      signal: deps.signal,
      onRetry: (_a, ms, reason) => deps.onStatus?.(`${reason} — retrying in ${Math.round(ms / 1000)}s…`),
      content: [
        ...screenBlocks(audit),
        {
          type: 'text',
          text:
            contextText(audit.context, 'CONTEXT PROVIDED BY THE USER (may be partial)') +
            '\n\nReconstruct the flow and infer the context. Call record_flow_map.',
        },
      ],
    })
    raw = res.input
    usage = res.usage
  }

  return {
    ...audit,
    ...normalizeMap(audit, raw),
    status: 'mapped',
    error: undefined,
    usage: addUsage(audit.usage, usage),
    model: deps.model,
  }
}

/** Validate a raw flow map (from the API or a pasted chat result) against the audit's screens. */
export function normalizeMap(audit: Audit, raw: RawMap): Pick<Audit, 'context' | 'inferred' | 'steps'> {
  const validScreens = new Set(audit.screens.map((s) => s.id))
  const screenTypeIds = new Set(SCREEN_TYPES.map((s) => s.id))
  let valueSeen = false
  const steps: Step[] = (raw.steps || []).map((s, i) => {
    const screenIds = (s.screenIds || []).filter((id) => validScreens.has(id))
    const isValue = !!s.isValueMoment && !valueSeen
    if (isValue) valueSeen = true
    return {
      id: `P${i + 1}`,
      screenIds: screenIds.length ? screenIds : [audit.screens[Math.min(i, audit.screens.length - 1)].id],
      title: str(s.title, `Step ${i + 1}`),
      screenType: (screenTypeIds.has(s.screenType) ? s.screenType : 'other') as ScreenType,
      userAction: str(s.userAction),
      inputFields: int(s.inputFields, 0, 50),
      decisions: int(s.decisions, 0, 50),
      estSeconds: int(s.estSeconds, 1, 1800, 20),
      isValueMoment: isValue,
      observations: str(s.observations),
    }
  })
  if (!steps.length) throw new Error('No steps could be identified in these screens. Check that the screenshots show an onboarding flow.')

  const c = raw.context || ({} as RawMap['context'])
  const ctx = { ...audit.context }
  const fill = (k: 'productType' | 'persona' | 'activationEvent' | 'platform', v?: Inferred) => {
    if (!ctx[k] && v?.value) ctx[k] = v.value
  }
  fill('productType', c.productType)
  fill('persona', c.persona)
  fill('activationEvent', c.activationEvent)
  fill('platform', c.platform)
  const seen = typeof c.productName === 'string' ? c.productName.replace(/\s+/g, ' ').trim() : ''
  if (!ctx.productName.trim() && seen && seen.length <= 60 && !/^(unknown|n\/a|none|not visible|untitled)/i.test(seen)) ctx.productName = seen

  return {
    context: ctx,
    inferred: {
      productSummary: c.productSummary,
      productType: normInferred(c.productType),
      persona: normInferred(c.persona),
      activationEvent: normInferred(c.activationEvent),
      platform: normInferred(c.platform),
    },
    steps,
  }
}

/* ---------------------------- stage 2: score ---------------------------- */

export interface RawScore {
  headline: string
  summary: string
  strengths: string[]
  scores: DimensionScore[]
  findings: Omit<Finding, 'id'>[]
  friction: StepFriction[]
  priorComparison?: { priorId: string; status: PriorFindingStatus['status']; note: string }[]
  limitations: string[]
}

export async function runScoring(audit: Audit, deps: RunDeps, prior?: Audit): Promise<Audit> {
  deps.onStatus?.('Scoring the flow against 10 activation dimensions…')
  const extra: string[] = []
  if (prior?.result) {
    extra.push(
      'PREVIOUS VERSION FINDINGS (from the last audit of this product). For each, report in priorComparison whether it is resolved, improved, persists or regressed in this version:\n' +
        prior.result.findings.map((f) => `${f.id}: ${f.title} — ${f.evidence}`).join('\n'),
    )
  }
  const fb = feedbackText(audit)
  if (fb) extra.push(fb)

  let raw: RawScore
  let usage: Usage
  if (isMockMode()) {
    raw = await mockScore(audit, prior)
    usage = { inputTokens: 0, outputTokens: 0 }
  } else {
    const res = await callTool<RawScore>({
      apiKey: deps.apiKey,
      model: deps.model,
      system: SCORE_SYSTEM,
      tool: SCORE_TOOL,
      maxTokens: 16000,
      signal: deps.signal,
      onRetry: (_a, ms, reason) => deps.onStatus?.(`${reason} — retrying in ${Math.round(ms / 1000)}s…`),
      content: [
        ...screenBlocks(audit),
        {
          type: 'text',
          text: [
            contextText(audit.context, 'PRODUCT CONTEXT (confirmed by the user)'),
            'FLOW MAP (confirmed by the user — treat as ground truth for step order and IDs):\n' + stepsText(audit.steps),
            ...extra,
            'Audit this flow. Score all ten dimensions, list findings with evidence, map friction for every step. Call record_audit.',
          ].join('\n\n'),
        },
      ],
    })
    raw = res.input
    usage = res.usage
  }

  return {
    ...audit,
    status: 'planning',
    result: normalizeScore(audit, raw, prior),
    usage: addUsage(audit.usage, usage),
    model: deps.model,
  }
}

/** Validate raw scoring output (API or pasted chat result) against the audit's steps and screens. */
export function normalizeScore(audit: Audit, raw: RawScore, prior?: Audit): AuditResult {
  const stepIds = new Set(audit.steps.map((s) => s.id))
  const screenIds = new Set(audit.screens.map((s) => s.id))

  const scoreMap = new Map<DimensionId, DimensionScore>()
  for (const s of raw.scores || []) {
    if (DIMENSION_IDS.includes(s.dimension) && !scoreMap.has(s.dimension)) {
      scoreMap.set(s.dimension, {
        dimension: s.dimension,
        score: int(s.score, 0, 3, 1),
        rationale: str(s.rationale),
        confidence: num01(s.confidence, 0.5),
      })
    }
  }
  const scores = DIMENSIONS.map(
    (d) =>
      scoreMap.get(d.id) || {
        dimension: d.id,
        score: 1,
        confidence: 0.1,
        rationale: 'Not scored by the model — treat as unknown.',
      },
  )

  const findings: Finding[] = (raw.findings || [])
    .map((f) => ({
      ...f,
      dimension: (DIMENSION_IDS.includes(f.dimension) ? f.dimension : 'time_to_value') as DimensionId,
      severity: (['high', 'medium', 'low'].includes(f.severity) ? f.severity : 'medium') as Finding['severity'],
      confidence: num01(f.confidence, 0.5),
      stepIds: (f.stepIds || []).filter((id) => stepIds.has(id)),
      screenIds: (f.screenIds || []).filter((id) => screenIds.has(id)),
      title: str(f.title, 'Finding'),
      evidence: str(f.evidence),
      whyItMatters: str(f.whyItMatters),
      suggestion: str(f.suggestion),
    }))
    .sort(compareFindings)
    .map((f, i) => ({ ...f, id: `F${i + 1}` }))

  const frictionMap = new Map<string, StepFriction>()
  for (const f of raw.friction || []) {
    if (stepIds.has(f.stepId) && !frictionMap.has(f.stepId)) {
      frictionMap.set(f.stepId, {
        stepId: f.stepId,
        level: (['low', 'medium', 'high'].includes(f.level) ? f.level : 'medium') as StepFriction['level'],
        reason: str(f.reason),
      })
    }
  }
  const friction = audit.steps.map(
    (s) => frictionMap.get(s.id) || { stepId: s.id, level: 'low' as const, reason: 'No issues noted.' },
  )

  let priorComparison: PriorFindingStatus[] | undefined
  if (prior?.result) {
    const byId = new Map(prior.result.findings.map((f) => [f.id, f]))
    priorComparison = (raw.priorComparison || [])
      .filter((p) => byId.has(p.priorId))
      .map((p) => ({
        priorId: p.priorId,
        priorTitle: byId.get(p.priorId)!.title,
        status: (['resolved', 'improved', 'persists', 'regressed'].includes(p.status) ? p.status : 'persists') as PriorFindingStatus['status'],
        note: str(p.note),
      }))
  }

  return {
    headline: str(raw.headline),
    summary: str(raw.summary),
    strengths: (raw.strengths || []).map((s) => str(s)).filter(Boolean),
    scores,
    findings,
    friction,
    priorComparison,
    experiments: [],
    instrumentation: [],
    limitations: (raw.limitations || []).map((s) => str(s)).filter(Boolean),
  }
}

const SEV_RANK = { high: 0, medium: 1, low: 2 }
function compareFindings(a: Pick<Finding, 'severity' | 'confidence'>, b: Pick<Finding, 'severity' | 'confidence'>) {
  return SEV_RANK[a.severity] - SEV_RANK[b.severity] || b.confidence - a.confidence
}

/**
 * normalizeScore re-orders findings by severity and confidence and renumbers them F1, F2…
 * This returns, for each raw finding (by its original index), the ID it will end up with,
 * so references made against the original order (e.g. experiments) can be remapped.
 */
export function findingIdRemap(rawFindings: { severity?: unknown; confidence?: unknown }[]): string[] {
  const norm = rawFindings.map((f, i) => ({
    i,
    severity: (['high', 'medium', 'low'].includes(f.severity as string) ? f.severity : 'medium') as Finding['severity'],
    confidence: num01(f.confidence, 0.5),
  }))
  const sorted = [...norm].sort(compareFindings)
  const out: string[] = []
  sorted.forEach((f, rank) => (out[f.i] = `F${rank + 1}`))
  return out
}

export function feedbackText(audit: Audit) {
  const prev = audit.result?.findings || []
  const entries = Object.entries(audit.feedback || {})
  if (!entries.length || !prev.length) return ''
  const lines = entries
    .map(([id, fb]) => {
      const f = prev.find((x) => x.id === id)
      if (!f) return ''
      if (fb.verdict === 'agree') return `- AGREED: "${f.title}"`
      return `- DISAGREED: "${f.title}". Their reason: ${fb.reason || '(no reason given)'}`
    })
    .filter(Boolean)
  if (!lines.length) return ''
  return (
    'FEEDBACK FROM THE PRODUCT TEAM ON THE PREVIOUS PASS. They know context you cannot see. Keep agreed findings. For disagreed findings, revise or drop them unless the visible evidence is strong — if you keep one, acknowledge their point in the evidence text and lower confidence accordingly:\n' +
    lines.join('\n')
  )
}

/* ---------------------------- stage 3: plan ---------------------------- */

export interface RawPlan {
  activationDefinition: { event: string; window: string; rationale: string }
  experiments: Omit<Experiment, 'id'>[]
  instrumentation: TrackingEvent[]
}

export async function runPlanning(audit: Audit, deps: RunDeps): Promise<Audit> {
  if (!audit.result) throw new Error('Scoring must run before planning.')
  deps.onStatus?.('Designing experiments and a tracking plan…')
  const r = audit.result
  let raw: RawPlan
  let usage: Usage
  if (isMockMode()) {
    raw = await mockPlan(audit)
    usage = { inputTokens: 0, outputTokens: 0 }
  } else {
    const res = await callTool<RawPlan>({
      apiKey: deps.apiKey,
      model: deps.model,
      system: PLAN_SYSTEM,
      tool: PLAN_TOOL,
      maxTokens: 10000,
      signal: deps.signal,
      onRetry: (_a, ms, reason) => deps.onStatus?.(`${reason} — retrying in ${Math.round(ms / 1000)}s…`),
      content: [
        {
          type: 'text',
          text: [
            contextText(audit.context),
            'FLOW MAP:\n' + stepsText(audit.steps),
            'SCORES:\n' + r.scores.map((s) => `${DIMENSION_BY_ID[s.dimension].name}: ${s.score}/3 — ${s.rationale}`).join('\n'),
            'FINDINGS:\n' +
              r.findings
                .map((f) => `${f.id} [${f.severity}, confidence ${f.confidence}] ${f.title}\n  Evidence: ${f.evidence}\n  Suggestion: ${f.suggestion}`)
                .join('\n'),
            'Create the experiment plan and instrumentation. Call record_plan.',
          ].join('\n\n'),
        },
      ],
    })
    raw = res.input
    usage = res.usage
  }

  return {
    ...audit,
    status: 'complete',
    result: { ...r, ...normalizePlan(r, raw) },
    usage: addUsage(audit.usage, usage),
  }
}

/** Validate raw plan output (API or pasted chat result) against the audit's findings. */
export function normalizePlan(r: AuditResult, raw: RawPlan): Pick<AuditResult, 'experiments' | 'instrumentation' | 'activationDefinition'> {
  const findingIds = new Set(r.findings.map((f) => f.id))
  const experiments: Experiment[] = (raw.experiments || [])
    .map((e) => ({
      ...e,
      title: str(e.title, 'Experiment'),
      hypothesis: str(e.hypothesis),
      change: str(e.change),
      primaryMetric: str(e.primaryMetric),
      guardrail: str(e.guardrail),
      findingIds: (e.findingIds || []).filter((id) => findingIds.has(id)),
      impact: int(e.impact, 1, 10, 5),
      confidence: int(e.confidence, 1, 10, 5),
      ease: int(e.ease, 1, 10, 5),
      effort: (['S', 'M', 'L'].includes(e.effort) ? e.effort : 'M') as Experiment['effort'],
      eventsNeeded: (e.eventsNeeded || []).map((x) => str(x)).filter(Boolean),
    }))
    .sort((a, b) => ice(b) - ice(a))
    .map((e, i) => ({ ...e, id: `E${i + 1}` }))

  const instrumentation: TrackingEvent[] = (raw.instrumentation || []).map((t) => ({
    event: str(t.event),
    trigger: str(t.trigger),
    properties: (t.properties || []).map((p) => str(p)).filter(Boolean),
    purpose: str(t.purpose),
  }))

  const ad = raw.activationDefinition
  return {
    experiments,
    instrumentation,
    activationDefinition: ad ? { event: str(ad.event), window: str(ad.window), rationale: str(ad.rationale) } : undefined,
  }
}

export function ice(e: Pick<Experiment, 'impact' | 'confidence' | 'ease'>) {
  return Math.round(((e.impact + e.confidence + e.ease) / 3) * 10) / 10
}

/* ---------------------------- metrics ---------------------------- */

export function flowStats(steps: Step[]) {
  const valueIdx = steps.findIndex((s) => s.isValueMoment)
  const upTo = valueIdx >= 0 ? steps.slice(0, valueIdx + 1) : steps
  return {
    totalSteps: steps.length,
    stepsToValue: valueIdx >= 0 ? valueIdx + 1 : null,
    secondsToValue: valueIdx >= 0 ? upTo.reduce((a, s) => a + s.estSeconds, 0) : null,
    fieldsToValue: upTo.reduce((a, s) => a + s.inputFields, 0),
    decisionsToValue: upTo.reduce((a, s) => a + s.decisions, 0),
    totalSeconds: steps.reduce((a, s) => a + s.estSeconds, 0),
    reachesValue: valueIdx >= 0,
  }
}

export function formatDuration(sec: number | null) {
  if (sec === null) return '—'
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s ? `${m}m ${s}s` : `${m}m`
}

/* ---------------------------- utils ---------------------------- */

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v.trim() : fallback
}
function int(v: unknown, lo: number, hi: number, fallback = lo): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? clamp(Math.round(n), lo, hi) : fallback
}
function num01(v: unknown, fallback: number) {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? clamp(n > 1 ? n / 100 : n, 0, 1) : fallback
}
function normInferred(v?: Inferred): Inferred | undefined {
  if (!v || !v.value) return undefined
  return { value: str(v.value), confidence: num01(v.confidence, 0.5), reason: str(v.reason) }
}
