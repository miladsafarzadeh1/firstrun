/**
 * Mock responses for ?mock=1 — lets you test or demo the whole flow without an API key.
 * Output is derived from the Taskloom sample so it looks realistic, and remapped to the
 * actual number of screens/steps in the audit.
 */
import type { Audit, ScreenType } from './types'
import { getSample, SAMPLE_V1_ID } from './sample'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const TYPE_SEQ: ScreenType[] = ['landing', 'signup', 'verification', 'survey', 'setup', 'invite', 'setup', 'empty_state', 'core_action']

export async function mockMap(audit: Audit) {
  await wait(1400)
  const n = audit.screens.length
  return {
    context: {
      productSummary: 'A SaaS product with a multi-step onboarding flow (mock analysis).',
      productType: { value: 'B2B SaaS', confidence: 0.6, reason: 'Mock mode — generic inference.' },
      persona: { value: 'Team lead evaluating the product alone', confidence: 0.5, reason: 'Mock mode.' },
      activationEvent: { value: 'Completes the first core action within 24 hours', confidence: 0.45, reason: 'Mock mode.' },
      platform: { value: 'Web (desktop)', confidence: 0.7, reason: 'Mock mode.' },
    },
    steps: audit.screens.map((s, i) => ({
      screenIds: [s.id],
      title: i === 0 ? 'Entry screen' : i === n - 1 ? 'First result' : `Onboarding step ${i + 1}`,
      screenType: i === n - 1 ? 'core_action' : TYPE_SEQ[Math.min(i, TYPE_SEQ.length - 2)],
      userAction: i === n - 1 ? 'Completes the first core action' : 'Fills in the screen and continues',
      inputFields: i === 0 || i === n - 1 ? 0 : (i % 4) + 1,
      decisions: i % 3,
      estSeconds: 20 + ((i * 13) % 40),
      isValueMoment: i === n - 1,
      observations: 'Mock observation — run with a real API key for actual analysis.',
    })),
  }
}

export async function mockScore(audit: Audit, prior?: Audit) {
  await wait(1600)
  const sample = getSample(SAMPLE_V1_ID)!.result!
  const steps = audit.steps
  const pick = (i: number) => steps[Math.min(steps.length - 1, Math.floor((i / 9) * steps.length))]
  return {
    headline: '[Mock] ' + sample.headline,
    summary: sample.summary,
    strengths: sample.strengths,
    scores: sample.scores.map((s) => ({ ...s })),
    findings: sample.findings.map((f, i) => {
      const st = pick(i + 3)
      return { ...f, stepIds: [st.id], screenIds: st.screenIds }
    }),
    friction: steps.map((s, i) => ({
      stepId: s.id,
      level: (i === 0 || s.isValueMoment ? 'low' : i % 3 === 1 ? 'high' : 'medium') as 'low' | 'medium' | 'high',
      reason: 'Mock friction note.',
    })),
    priorComparison: prior?.result?.findings.map((f, i) => ({
      priorId: f.id,
      status: (['resolved', 'improved', 'persists'] as const)[i % 3],
      note: 'Mock comparison.',
    })),
    limitations: ['Mock mode — these results are illustrative, not an analysis of your screens.'],
  }
}

export async function mockPlan(audit: Audit) {
  await wait(1200)
  const sample = getSample(SAMPLE_V1_ID)!.result!
  const ids = audit.result?.findings.map((f) => f.id) || []
  return {
    activationDefinition: sample.activationDefinition!,
    experiments: sample.experiments.map((e) => ({ ...e, findingIds: e.findingIds.filter((id) => ids.includes(id)) })),
    instrumentation: sample.instrumentation,
  }
}
