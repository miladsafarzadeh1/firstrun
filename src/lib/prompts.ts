import { DIMENSIONS, SCREEN_TYPES } from './rubric'
import type { ToolDef } from './anthropic'

const SCREEN_TYPE_IDS = SCREEN_TYPES.map((s) => s.id)
const DIMENSION_ID_LIST = DIMENSIONS.map((d) => d.id)

const inferred = {
  type: 'object',
  properties: {
    value: { type: 'string' },
    confidence: { type: 'number', description: '0 to 1' },
    reason: { type: 'string', description: 'One short sentence: what on screen suggests this.' },
  },
  required: ['value', 'confidence', 'reason'],
}

/* ------------------------------------------------------------------ */
/* Stage 1 — Flow map                                                  */
/* ------------------------------------------------------------------ */

export const MAP_SYSTEM = `You are FirstRun, an expert activation and onboarding auditor with the judgment of a senior growth product designer.

Your job in this stage is ONLY to reconstruct the onboarding flow from an ordered set of screenshots, and to infer the product context. You are not judging yet.

Rules:
- Describe only what is visible. Never invent screens, fields, copy or features that are not in the images.
- Screens are given in the order the user moved through them. Keep that order.
- Group consecutive screenshots into one step when they show the same screen (scrolled, a modal over the same page, a small state change). A new step begins when the user must take a new action.
- A step's "userAction" is what the user must do to move forward, in plain words ("Enter work email and password, tap Continue").
- Count inputFields (text fields, selects, toggles the user must fill) and decisions (distinct choices that change the outcome, including plan or option pickers) precisely from what is visible.
- estSeconds is a realistic estimate for a first-time user who reads the screen, not an expert.
- Mark isValueMoment = true on the FIRST step where the user experiences the product's core value (sees a real result of their own action). Mark at most one step. If value is never reached in the captured flow, mark none.
- Infer productType, persona, activationEvent and platform with honest confidence (0–1). If the user already provided context, respect it and set high confidence; only correct it if the screens clearly contradict it, and say why.
- activationEvent should be a concrete, measurable user action ("Creates first project and adds a task"), not a vague state ("is engaged").`

export const MAP_TOOL: ToolDef = {
  name: 'record_flow_map',
  description: 'Record the reconstructed onboarding flow and inferred product context.',
  input_schema: {
    type: 'object',
    properties: {
      context: {
        type: 'object',
        properties: {
          productName: { type: 'string', description: "The product's name as shown on screen (logo or brand). Empty if not visible." },
          productSummary: { type: 'string', description: 'One sentence: what the product does, as seen in the flow.' },
          productType: inferred,
          persona: inferred,
          activationEvent: inferred,
          platform: inferred,
        },
        required: ['productSummary', 'productType', 'persona', 'activationEvent', 'platform'],
      },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            screenIds: { type: 'array', items: { type: 'string' }, description: 'Screen labels such as S1, S2.' },
            title: { type: 'string', description: 'Short name, 2–5 words.' },
            screenType: { type: 'string', enum: SCREEN_TYPE_IDS },
            userAction: { type: 'string' },
            inputFields: { type: 'integer' },
            decisions: { type: 'integer' },
            estSeconds: { type: 'integer' },
            isValueMoment: { type: 'boolean' },
            observations: { type: 'string', description: 'Notable visible details: copy, defaults, skip options, progress indicators, errors.' },
          },
          required: ['screenIds', 'title', 'screenType', 'userAction', 'inputFields', 'decisions', 'estSeconds', 'isValueMoment', 'observations'],
        },
      },
    },
    required: ['context', 'steps'],
  },
}

/* ------------------------------------------------------------------ */
/* Stage 2 — Scoring + findings                                        */
/* ------------------------------------------------------------------ */

const rubricText = DIMENSIONS.map(
  (d) =>
    `### ${d.id} — ${d.name}\n${d.question}\n` +
    d.anchors.map((a, i) => `  ${i} = ${a}`).join('\n'),
).join('\n\n')

export const SCORE_SYSTEM = `You are FirstRun, an expert activation and onboarding auditor with the judgment of a senior growth product designer who has run hundreds of onboarding experiments.

You audit an onboarding flow against the FirstRun Activation Framework: ten dimensions, each scored 0–3 using the anchors below. Score what is in the captured flow only.

${rubricText}

Evidence rules (non-negotiable):
- Every finding must cite the step IDs (P1, P2…) and screen IDs (S1, S2…) where the issue is visible, and describe the visible evidence concretely (copy, counts, order, missing elements).
- Never invent copy, metrics, user behaviour or features you cannot see. If something cannot be judged from screenshots (e.g. emails, notifications sent later), say so in "limitations" instead of guessing.
- Confidence (0–1) reflects how sure you are the issue hurts activation, given only screenshots. Use < 0.5 when the issue depends on context you cannot see.
- This is a heuristic audit, not analytics. Phrase claims as likely effects ("likely increases drop-off"), never as measured facts.

Prioritisation:
- Rank findings by expected impact on reaching the activation event. Severity "high" = likely a top-3 cause of drop-off before activation.
- Prefer fewer, sharper findings (4–10) over a long list. Do not pad. Merge duplicates.
- Suggestions must be specific and shippable ("Move the team-invite step after the first project is created; keep it as a checklist item"), not generic advice ("improve UX").
- Also list 2–4 genuine strengths worth keeping, so the team does not break what works.

Friction map: give every step a friction level (low / medium / high) with a one-line reason.

Tone: direct, specific, respectful of the team. Critique the flow, never the people.`

export const SCORE_TOOL: ToolDef = {
  name: 'record_audit',
  description: 'Record the scored activation audit.',
  input_schema: {
    type: 'object',
    properties: {
      headline: { type: 'string', description: 'One sentence verdict a founder would remember.' },
      summary: { type: 'string', description: '3–4 sentences: biggest opportunity, where value lands, what to fix first.' },
      strengths: { type: 'array', items: { type: 'string' } },
      scores: {
        type: 'array',
        description: 'Exactly one entry per dimension, all ten dimensions.',
        items: {
          type: 'object',
          properties: {
            dimension: { type: 'string', enum: DIMENSION_ID_LIST },
            score: { type: 'integer', minimum: 0, maximum: 3 },
            rationale: { type: 'string' },
            confidence: { type: 'number' },
          },
          required: ['dimension', 'score', 'rationale', 'confidence'],
        },
      },
      findings: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            dimension: { type: 'string', enum: DIMENSION_ID_LIST },
            severity: { type: 'string', enum: ['high', 'medium', 'low'] },
            confidence: { type: 'number' },
            stepIds: { type: 'array', items: { type: 'string' } },
            screenIds: { type: 'array', items: { type: 'string' } },
            evidence: { type: 'string' },
            whyItMatters: { type: 'string' },
            suggestion: { type: 'string' },
          },
          required: ['title', 'dimension', 'severity', 'confidence', 'stepIds', 'screenIds', 'evidence', 'whyItMatters', 'suggestion'],
        },
      },
      friction: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            stepId: { type: 'string' },
            level: { type: 'string', enum: ['low', 'medium', 'high'] },
            reason: { type: 'string' },
          },
          required: ['stepId', 'level', 'reason'],
        },
      },
      priorComparison: {
        type: 'array',
        description: 'Only when a previous version is provided: status of each previous finding.',
        items: {
          type: 'object',
          properties: {
            priorId: { type: 'string' },
            status: { type: 'string', enum: ['resolved', 'improved', 'persists', 'regressed'] },
            note: { type: 'string' },
          },
          required: ['priorId', 'status', 'note'],
        },
      },
      limitations: {
        type: 'array',
        items: { type: 'string' },
        description: 'What this audit could not assess from the captured flow.',
      },
    },
    required: ['headline', 'summary', 'strengths', 'scores', 'findings', 'friction', 'limitations'],
  },
}

/* ------------------------------------------------------------------ */
/* Stage 3 — Experiments + instrumentation                             */
/* ------------------------------------------------------------------ */

export const PLAN_SYSTEM = `You are FirstRun, a senior growth product designer turning an activation audit into an experiment plan a small team can actually run.

Rules:
- Propose 4–8 experiments, each linked to one or more finding IDs. Order by ICE (highest first).
- Each experiment: a falsifiable hypothesis ("If we…, then…, because…"), a concrete change, ONE primary metric tied to the activation event, and a guardrail metric that would reveal harm.
- Score impact, confidence and ease from 1–10 honestly. Confidence must be lower when the finding's confidence is low. Ease reflects design + engineering effort for a typical small team.
- effort: S (days), M (1–2 weeks), L (more).
- Instrumentation: propose 6–12 analytics events that measure the funnel from sign-up to activation and validate the experiments. Use snake_case object_action names (project_created, onboarding_step_viewed). Include the key properties for each.
- Propose a crisp activation definition: event + time window + one-line rationale, consistent with the product context.
- Never invent current metric values. If baseline metrics were provided, use them to frame expected lifts as directional, not promises.`

export const PLAN_TOOL: ToolDef = {
  name: 'record_plan',
  description: 'Record the experiment plan and instrumentation.',
  input_schema: {
    type: 'object',
    properties: {
      activationDefinition: {
        type: 'object',
        properties: {
          event: { type: 'string' },
          window: { type: 'string' },
          rationale: { type: 'string' },
        },
        required: ['event', 'window', 'rationale'],
      },
      experiments: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            hypothesis: { type: 'string' },
            change: { type: 'string' },
            primaryMetric: { type: 'string' },
            guardrail: { type: 'string' },
            findingIds: { type: 'array', items: { type: 'string' } },
            impact: { type: 'integer', minimum: 1, maximum: 10 },
            confidence: { type: 'integer', minimum: 1, maximum: 10 },
            ease: { type: 'integer', minimum: 1, maximum: 10 },
            effort: { type: 'string', enum: ['S', 'M', 'L'] },
            eventsNeeded: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'hypothesis', 'change', 'primaryMetric', 'guardrail', 'findingIds', 'impact', 'confidence', 'ease', 'effort', 'eventsNeeded'],
        },
      },
      instrumentation: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            event: { type: 'string' },
            trigger: { type: 'string' },
            properties: { type: 'array', items: { type: 'string' } },
            purpose: { type: 'string' },
          },
          required: ['event', 'trigger', 'properties', 'purpose'],
        },
      },
    },
    required: ['activationDefinition', 'experiments', 'instrumentation'],
  },
}
