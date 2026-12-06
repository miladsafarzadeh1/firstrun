export type DimensionId =
  | 'value_clarity'
  | 'time_to_value'
  | 'setup_vs_doing'
  | 'decision_load'
  | 'empty_states'
  | 'personalization_payoff'
  | 'permission_timing'
  | 'momentum'
  | 'recovery'
  | 'day2_hook'

export type ScreenType =
  | 'landing'
  | 'signup'
  | 'verification'
  | 'welcome'
  | 'survey'
  | 'permission'
  | 'setup'
  | 'tutorial'
  | 'empty_state'
  | 'core_action'
  | 'success'
  | 'paywall'
  | 'invite'
  | 'other'

export type Severity = 'high' | 'medium' | 'low'
export type FrictionLevel = 'low' | 'medium' | 'high'

export interface Screen {
  id: string // S1, S2...
  dataUrl: string // jpeg data url, already resized
  width: number
  height: number
  timestamp?: number // seconds, when extracted from video
  sourceName?: string
}

export interface Step {
  id: string // P1, P2...
  screenIds: string[]
  title: string
  screenType: ScreenType
  userAction: string
  inputFields: number
  decisions: number
  estSeconds: number
  isValueMoment: boolean
  observations: string
}

export interface Inferred<T = string> {
  value: T
  confidence: number // 0..1
  reason?: string
}

export interface AuditContext {
  productName: string
  productType: string
  persona: string
  activationEvent: string
  platform: string
  notes: string
  metrics: {
    signupToActivation?: string
    d1Retention?: string
    d7Retention?: string
  }
}

export interface DimensionScore {
  dimension: DimensionId
  score: number // 0..3
  rationale: string
  confidence: number
}

export interface Finding {
  id: string // F1...
  title: string
  dimension: DimensionId
  severity: Severity
  confidence: number
  stepIds: string[]
  screenIds: string[]
  evidence: string
  whyItMatters: string
  suggestion: string
}

export interface StepFriction {
  stepId: string
  level: FrictionLevel
  reason: string
}

export interface PriorFindingStatus {
  priorId: string
  priorTitle: string
  status: 'resolved' | 'improved' | 'persists' | 'regressed'
  note: string
}

export interface Experiment {
  id: string // E1...
  title: string
  hypothesis: string
  change: string
  primaryMetric: string
  guardrail: string
  findingIds: string[]
  impact: number // 1..10
  confidence: number // 1..10
  ease: number // 1..10
  effort: 'S' | 'M' | 'L'
  eventsNeeded: string[]
}

export interface TrackingEvent {
  event: string
  trigger: string
  properties: string[]
  purpose: string
}

export interface AuditResult {
  summary: string
  headline: string
  strengths: string[]
  scores: DimensionScore[]
  findings: Finding[]
  friction: StepFriction[]
  priorComparison?: PriorFindingStatus[]
  experiments: Experiment[]
  instrumentation: TrackingEvent[]
  activationDefinition?: { event: string; window: string; rationale: string }
  limitations: string[]
}

export type FeedbackVerdict = 'agree' | 'disagree'
export interface FindingFeedback {
  verdict: FeedbackVerdict
  reason?: string
}

export type AuditStatus =
  | 'draft'
  | 'mapping'
  | 'mapped'
  | 'scoring'
  | 'planning'
  | 'complete'
  | 'error'

export interface Usage {
  inputTokens: number
  outputTokens: number
}

/**
 * Observed funnel numbers entered by the user (from PostHog, Mixpanel, Amplitude…).
 * Counts only — stays in this browser like the rest of the audit.
 */
export interface ObservedFunnel {
  /** stepId → users who reached that step. null/undefined = not measured. */
  counts: Record<string, number | null>
  /** Users who reached the activation event, after the last step. Optional. */
  activated: number | null
  source: string // "PostHog", free text
  period: string // "Nov 1–30", free text
  updatedAt: number
}

/** Where the analysis ran: through the API with the user's key, or in a Claude chat and pasted back. */
export type AuditSource = 'api' | 'claude-chat'

export interface LibraryMeta {
  slug: string
  publishedAt: string // ISO date
  author?: string
  authorUrl?: string
  productUrl?: string
  note?: string
}

export interface Audit {
  id: string
  createdAt: number
  updatedAt: number
  version: number
  parentId?: string
  isSample?: boolean
  /** Set on audits loaded from the public library (read-only). */
  library?: LibraryMeta
  source?: AuditSource // undefined = 'api' (audits created before this field existed)
  funnel?: ObservedFunnel
  status: AuditStatus
  error?: string
  context: AuditContext
  inferred?: {
    productType?: Inferred
    persona?: Inferred
    activationEvent?: Inferred
    platform?: Inferred
    productSummary?: string
  }
  screens: Screen[]
  steps: Step[]
  result?: AuditResult
  feedback: Record<string, FindingFeedback>
  revisions: number
  model: string
  usage: Usage
}

export interface AuditSummary {
  id: string
  productName: string
  version: number
  parentId?: string
  status: AuditStatus
  overall?: number
  updatedAt: number
  createdAt: number
  thumb?: string
  screenCount: number
  isSample?: boolean
}
