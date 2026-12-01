import type { DimensionId } from './types'

export interface Dimension {
  id: DimensionId
  name: string
  short: string
  question: string
  anchors: [string, string, string, string] // score 0..3
}

/**
 * The FirstRun Activation Framework.
 * Ten dimensions, each scored 0–3 with evidence. Overall = sum / 30 → 0–100.
 */
export const DIMENSIONS: Dimension[] = [
  {
    id: 'value_clarity',
    name: 'Value clarity',
    short: 'Clarity',
    question: 'Does the user know what they will get before they are asked for effort?',
    anchors: [
      'No clear promise; user is asked for effort before understanding the outcome.',
      'Promise exists but is generic or feature-led ("All-in-one workspace").',
      'Specific outcome stated early; partially reinforced through the flow.',
      'Concrete outcome stated before effort and reinforced at each ask; user always knows why they are doing a step.',
    ],
  },
  {
    id: 'time_to_value',
    name: 'Time-to-value',
    short: 'TTV',
    question: 'How many steps and seconds until the first meaningful outcome?',
    anchors: [
      'Value is never reached in the captured flow, or only after a long gauntlet.',
      'Value reached, but after many steps or minutes of setup.',
      'Value reached reasonably fast with a few avoidable detours.',
      'First meaningful outcome within a handful of steps; nothing stands between the user and it that could be deferred.',
    ],
  },
  {
    id: 'setup_vs_doing',
    name: 'Setup vs. doing',
    short: 'Setup',
    question: 'How much configuration happens before any real use?',
    anchors: [
      'Heavy configuration (workspace, team, integrations, preferences) before any core action.',
      'Several setup screens precede the core action; some could clearly be deferred.',
      'Mostly doing; one or two setup asks before value.',
      'Setup is deferred, pre-filled or contextual; the user does the core job first.',
    ],
  },
  {
    id: 'decision_load',
    name: 'Decision load',
    short: 'Decisions',
    question: 'How many choices per screen, and are they needed now?',
    anchors: [
      'Many simultaneous choices, unclear defaults, choices that do not matter yet.',
      'Frequent choices with weak defaults.',
      'Few choices, mostly with sensible defaults.',
      'One clear primary action per screen; strong defaults; decisions postponed until they matter.',
    ],
  },
  {
    id: 'empty_states',
    name: 'Empty states',
    short: 'Empty',
    question: 'Does the first screen show what "good" looks like (templates, sample data, guidance)?',
    anchors: [
      'Blank canvas with no guidance.',
      'Some placeholder copy, but the user still has to imagine the outcome.',
      'Templates, examples or guided first action are offered.',
      'The empty state teaches by example and leads straight into the first meaningful action.',
    ],
  },
  {
    id: 'personalization_payoff',
    name: 'Personalization payoff',
    short: 'Payoff',
    question: 'Do onboarding questions visibly change the experience, or just collect data?',
    anchors: [
      'Questions asked with no visible effect on what follows.',
      'Some effect, but the user cannot see the connection.',
      'Answers visibly shape the next steps or content.',
      'Every question earns its place: answers produce a tailored setup and the product says so.',
    ],
  },
  {
    id: 'permission_timing',
    name: 'Permission timing',
    short: 'Permissions',
    question: 'Are permission and data asks made at the moment of need, with a reason?',
    anchors: [
      'Permissions, invites or payment details requested up-front without justification.',
      'Asks are early but explained, or timely but unexplained.',
      'Most asks happen near the moment of need with a reason.',
      'Every ask is contextual, explained, and skippable without breaking the flow. (Score 3 if no asks are needed.)',
    ],
  },
  {
    id: 'momentum',
    name: 'Momentum',
    short: 'Momentum',
    question: 'Are there progress cues, small wins and a sense of forward motion?',
    anchors: [
      'No sense of progress; the user cannot tell how far they are from done.',
      'Basic step counter only.',
      'Progress cues plus at least one celebrated win.',
      'Clear progress, early small wins, and a visible next step that keeps the user moving.',
    ],
  },
  {
    id: 'recovery',
    name: 'Recovery',
    short: 'Recovery',
    question: 'What happens on skip, error, back-navigation or "I am stuck"?',
    anchors: [
      'Dead ends, forced steps, errors without guidance.',
      'Skips exist for some steps; errors are generic.',
      'Most steps are skippable; errors are specific; help is reachable.',
      'Every step is recoverable; skipping is respected later; help and undo are always one tap away.',
    ],
  },
  {
    id: 'day2_hook',
    name: 'Day-2 hook',
    short: 'Day-2',
    question: 'What brings the user back tomorrow?',
    anchors: [
      'Nothing in the flow creates a reason or trigger to return.',
      'Generic reminder or email opt-in only.',
      'An unfinished loop, integration or scheduled trigger tied to the user\'s goal.',
      'A clear, user-chosen reason to return (unfinished work, habit cue, data that accrues) set up during onboarding.',
    ],
  },
]

export const DIMENSION_BY_ID: Record<DimensionId, Dimension> = Object.fromEntries(
  DIMENSIONS.map((d) => [d.id, d]),
) as Record<DimensionId, Dimension>

export const DIMENSION_IDS = DIMENSIONS.map((d) => d.id)

export function overallScore(scores: { score: number }[]): number {
  if (!scores.length) return 0
  const total = scores.reduce((a, s) => a + clamp(s.score, 0, 3), 0)
  return Math.round((total / (DIMENSIONS.length * 3)) * 100)
}

export function scoreBand(overall: number): { label: string; tone: 'bad' | 'warn' | 'ok' | 'good' } {
  if (overall >= 80) return { label: 'Strong', tone: 'good' }
  if (overall >= 60) return { label: 'Solid', tone: 'ok' }
  if (overall >= 40) return { label: 'Leaky', tone: 'warn' }
  return { label: 'High friction', tone: 'bad' }
}

export function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

export const SCREEN_TYPES: { id: string; label: string }[] = [
  { id: 'landing', label: 'Landing' },
  { id: 'signup', label: 'Sign-up' },
  { id: 'verification', label: 'Verification' },
  { id: 'welcome', label: 'Welcome' },
  { id: 'survey', label: 'Survey / questions' },
  { id: 'permission', label: 'Permission' },
  { id: 'setup', label: 'Setup / config' },
  { id: 'tutorial', label: 'Tutorial / tour' },
  { id: 'empty_state', label: 'Empty state' },
  { id: 'core_action', label: 'Core action' },
  { id: 'success', label: 'Success / result' },
  { id: 'paywall', label: 'Paywall / plan' },
  { id: 'invite', label: 'Invite team' },
  { id: 'other', label: 'Other' },
]
