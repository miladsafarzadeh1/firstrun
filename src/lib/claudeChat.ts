/**
 * "No key? Run it in Claude."
 *
 * Builds a self-contained prompt that carries the FirstRun Activation Framework into a
 * regular Claude chat, and parses the JSON the chat returns back into a FirstRun audit.
 * Pasted results go through the same normalizers as API runs, so the report, friction map,
 * version compare and funnel overlay all work the same way.
 *
 * Keep the stage rules here in step with prompts.ts when you change the framework.
 */
import type { Audit, AuditContext, Inferred, Screen, Step } from './types'
import { DIMENSIONS, SCREEN_TYPES } from './rubric'
import { formatTime } from './images'
import { contextText, feedbackText, findingIdRemap, normalizeMap, normalizePlan, normalizeScore, stepsText, type RawMap, type RawPlan, type RawScore } from './pipeline'
import { newId } from './storage'
import { dataUrlToBytes, extOf, makeZip } from './zip'

export const CLAUDE_NEW_CHAT_URL = 'https://claude.ai/new'
export const CHAT_MODEL_ID = 'claude-chat'

const rubricText = DIMENSIONS.map(
  (d) => `- ${d.id} (${d.name}): ${d.question}\n` + d.anchors.map((a, i) => `    ${i} = ${a}`).join('\n'),
).join('\n')

const SCHEMA = `{
  "firstrun": 1,
  "context": {
    "productName": "the product's name as shown on screen (logo or brand), or empty if not visible",
    "productSummary": "one sentence",
    "productType": "string",
    "persona": "string",
    "activationEvent": "a concrete, measurable action",
    "platform": "string"
  },
  "steps": [
    {
      "id": "P1",
      "screenIds": ["S1"],
      "title": "2–5 words",
      "screenType": "one of: ${SCREEN_TYPES.map((s) => s.id).join(', ')}",
      "userAction": "what the user must do to move on",
      "inputFields": 0,
      "decisions": 0,
      "estSeconds": 15,
      "isValueMoment": false,
      "observations": "visible details"
    }
  ],
  "audit": {
    "headline": "one-sentence verdict",
    "summary": "3–4 sentences",
    "strengths": ["..."],
    "scores": [
      { "dimension": "value_clarity", "score": 2, "rationale": "...", "confidence": 0.8 }
    ],
    "findings": [
      {
        "id": "F1",
        "title": "...",
        "dimension": "setup_vs_doing",
        "severity": "high | medium | low",
        "confidence": 0.8,
        "stepIds": ["P5"],
        "screenIds": ["S5"],
        "evidence": "...",
        "whyItMatters": "...",
        "suggestion": "..."
      }
    ],
    "friction": [ { "stepId": "P1", "level": "low | medium | high", "reason": "..." } ],
    "priorComparison": [],
    "limitations": ["..."]
  },
  "plan": {
    "activationDefinition": { "event": "...", "window": "...", "rationale": "..." },
    "experiments": [
      {
        "title": "...",
        "hypothesis": "If we…, then…, because…",
        "change": "...",
        "primaryMetric": "...",
        "guardrail": "...",
        "findingIds": ["F1"],
        "impact": 8,
        "confidence": 6,
        "ease": 7,
        "effort": "S | M | L",
        "eventsNeeded": ["project_created"]
      }
    ],
    "instrumentation": [
      { "event": "signup_completed", "trigger": "...", "properties": ["..."], "purpose": "..." }
    ]
  }
}`

export function buildClaudePrompt(opts: {
  screenCount: number
  context: AuditContext
  prior?: Audit
  /** Screens taken from a recording carry a timestamp; listed so Claude can line them up with the video. */
  screens?: Pick<Screen, 'timestamp'>[]
  recordingCount?: number
  /** 'pdf': the prompt and screens travel together in one audit-pack PDF. 'images': screens are attached as files. */
  mode?: 'pdf' | 'images'
}): string {
  const n = opts.screenCount
  const pdf = opts.mode === 'pdf'
  const rec = pdf ? 0 : opts.recordingCount || 0
  const stamps = (opts.screens || [])
    .map((s, i) => (s.timestamp !== undefined ? `S${i + 1} at ${formatTime(s.timestamp)}` : ''))
    .filter(Boolean)
  const recordingBlock = rec
    ? `\nRECORDING. ${rec > 1 ? `${rec} screen recordings of this flow are` : 'A screen recording of this flow is'} in the same zip (${rec > 1 ? 'recording-1, recording-2…' : 'recording'}). If I attached ${rec > 1 ? 'them' : 'it'} and you can read video, use ${rec > 1 ? 'them' : 'it'} only to understand what happens between screens (transitions, loading, errors). Base every finding on the screenshots and cite only S IDs. If you can't read the video, ignore it.${stamps.length ? `\nScreens taken from the recording, with their time in it: ${stamps.join(', ')}.` : ''}\n`
    : ''
  const prior = opts.prior?.result
  const priorBlock = prior
    ? `\nPREVIOUS VERSION. I audited an earlier version of this flow. For each previous finding below, add an entry to "priorComparison" with { "priorId", "status": "resolved | improved | persists | regressed", "note" }:\n` +
      prior.findings.map((f) => `- ${f.id}: ${f.title} — ${f.evidence}`).join('\n') +
      '\n'
    : ''
  const stampsBlock = pdf && stamps.length ? `\nScreens taken from a screen recording, with their time in it: ${stamps.join(', ')}.\n` : ''
  const intro = pdf
    ? `This PDF is a FirstRun audit pack. These first pages are your instructions. After them come ${n} screenshots of an onboarding flow, one per page, in the order a new user sees them. Each screenshot page is labelled at the top: S1, S2, and so on up to S${n}. Use those labels as the screen IDs. If you can't see ${n} labelled screenshot pages, stop and tell me before doing anything else.`
    : `I have attached ${n} screenshots of an onboarding flow, in the order a new user sees them. The first attachment is S1, the second S2, and so on up to S${n} (the file names start with S1, S2… too). If you received fewer than ${n} images, stop and tell me before doing anything else.`

  return `You are running a FirstRun activation audit. FirstRun is a free onboarding-audit tool; this prompt carries its framework so the audit can run in this chat. Act as a senior growth product designer who has run hundreds of onboarding experiments.

${intro}
${stampsBlock}
${contextText(opts.context, 'PRODUCT CONTEXT (from me; may be partial)')}
${recordingBlock}${priorBlock}
Work in three stages, in order.

STAGE 1 — MAP THE FLOW (do not judge yet)
- Describe only what is visible. Never invent screens, fields, copy or features.
- Keep the screen order. Group consecutive screenshots into one step when they show the same screen (scrolled, a modal over the same page, a small state change). A new step starts when the user must take a new action.
- Number steps P1, P2… in flow order.
- Count inputFields and decisions precisely from what is visible. estSeconds is a realistic time for a first-time user who reads the screen.
- Mark isValueMoment = true on the FIRST step where the user experiences the core value (a real result of their own action). At most one step. None if value is never reached.
- Respect the context I gave. Fill in what I left out (product type, persona, activation event, platform). The activation event must be a concrete, measurable action.

STAGE 2 — SCORE AND FIND
Score all ten dimensions 0–3 using these anchors:
${rubricText}

Evidence rules:
- Every finding cites the step IDs and screen IDs where the issue is visible and describes the visible evidence concretely.
- Never invent copy, metrics, behaviour or features. What screenshots cannot show (emails, notifications, load times) goes in "limitations".
- Confidence (0–1) is how sure you are the issue hurts activation, given only screenshots. Use < 0.5 when it depends on context you cannot see.
- This is a heuristic audit, not analytics. Phrase effects as likely, never measured.
- 4–10 sharp findings, ordered by expected impact on reaching the activation event. Number them F1, F2… in that order. "high" = likely a top-3 cause of drop-off.
- Suggestions must be specific and shippable this sprint. Also list 2–4 strengths worth keeping.
- Give every step a friction level (low / medium / high) with a one-line reason.
- Critique the flow, never the people who built it.

STAGE 3 — PLAN
- 4–8 experiments, each linked to finding IDs. Falsifiable hypothesis ("If we…, then…, because…"), one concrete change, ONE primary metric tied to the activation event, one guardrail.
- Impact, confidence and ease are 1–10. Confidence must be lower when the linked finding's confidence is low. effort: S (days), M (1–2 weeks), L (more).
- 6–12 analytics events in snake_case object_action form, with key properties.
- An activation definition: event + time window + one-line rationale.
- Never invent current metric values.

OUTPUT — exactly two parts:
1. A short readable summary for me (under 250 words): the overall score out of 100 (sum of the ten scores ÷ 30 × 100, rounded), a one-line verdict, the top 3 findings with the screens they cite, and the first experiment to run.
2. The complete result as ONE code block fenced with \`\`\`json, so I can paste it back into FirstRun. Valid JSON only: double quotes, no comments, no trailing commas. Use exactly this shape:

${SCHEMA}`
}

/* ------------------------------------------------------------------ */
/* Screens bundle                                                      */
/* ------------------------------------------------------------------ */

/** File name for a recording inside the zip: keeps its extension, sorts after the screens. */
export function recordingName(file: Pick<File, 'name'>, index: number, count: number): string {
  const m = /\.([a-z0-9]{2,5})$/i.exec(file.name)
  const ext = (m?.[1] || 'mp4').toLowerCase()
  return count > 1 ? `recording-${index + 1}.${ext}` : `recording.${ext}`
}

export function screensZip(
  screens: Pick<Screen, 'dataUrl'>[],
  recordings: File[] = [],
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  const pad = String(screens.length).length
  return makeZip(
    [
      ...screens.map((s, i) => ({
        name: `S${String(i + 1).padStart(pad, '0')}.${extOf(s.dataUrl)}`,
        data: dataUrlToBytes(s.dataUrl),
      })),
      ...recordings.map((f, i) => ({ name: recordingName(f, i, recordings.length), data: f as Blob })),
    ],
    onProgress,
  )
}

/* ------------------------------------------------------------------ */
/* Paste-back                                                          */
/* ------------------------------------------------------------------ */

export class ImportError extends Error {
  /** 'cut-off': the JSON started but never closed, usually because the reply hit its length limit. */
  kind: 'missing' | 'cut-off' | 'shape'
  constructor(message: string, kind: ImportError['kind'] = 'shape') {
    super(message)
    this.kind = kind
  }
}

/** What to send Claude when its JSON was cut off. */
export const CONTINUE_MESSAGE =
  'Your JSON was cut off. Reply with only the complete FirstRun JSON code block again, from the first { to the last }, with nothing before or after it.'

type ChatFinding = RawScore['findings'][number] & { id?: string }

interface ChatResult {
  firstrun?: number
  context?: Partial<Record<'productName' | 'productSummary' | 'productType' | 'persona' | 'activationEvent' | 'platform', string>>
  steps?: RawMap['steps']
  audit?: Omit<RawScore, 'findings'> & { findings?: ChatFinding[] }
  plan?: RawPlan
}

/** Pull the JSON object out of a pasted chat reply (fenced or bare). */
export function extractJson(text: string): unknown {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((m) => m[1]).filter((b) => b.includes('{'))
  const candidates = fenced.length ? fenced.sort((a, b) => b.length - a.length) : []
  const first = text.indexOf('{')
  const last = text.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1))
  if (!candidates.length) {
    throw new ImportError("There's no JSON in what you pasted. Copy Claude's whole reply, including the code block at the end.", 'missing')
  }
  for (const c of candidates) {
    const cleaned = c
      .trim()
      .replace(/[“”]/g, '"')
      .replace(/,\s*([}\]])/g, '$1')
    try {
      return JSON.parse(cleaned)
    } catch {
      /* try the next candidate */
    }
  }
  throw new ImportError(
    'The JSON looks incomplete or broken. This usually means Claude\'s reply was cut off. Copy the message below into the same chat, then paste the new reply here.',
    'cut-off',
  )
}

const asInferred = (v?: string): Inferred | undefined => (v ? { value: v, confidence: 0.6, reason: 'Inferred in a Claude chat.' } : undefined)

export interface ImportOutcome {
  audit: Audit
  warnings: string[]
}

export function buildAuditFromChat(opts: {
  text: string
  screens: Screen[]
  context: AuditContext
  parent?: Audit
  /** A user-confirmed flow map. When set, Claude's steps are ignored and findings are validated against these. */
  steps?: Step[]
}): ImportOutcome {
  const data = extractJson(opts.text) as ChatResult
  if (!data || typeof data !== 'object' || (!Array.isArray(data.steps) && !opts.steps?.length) || !data.audit) {
    throw new ImportError("This JSON isn't a FirstRun result. Make sure you used the prompt from FirstRun and copied the last code block.")
  }
  const warnings: string[] = []

  // Screens referenced vs. screens here
  const referenced = new Set<number>()
  for (const s of opts.steps || data.steps || []) for (const id of s.screenIds || []) referenced.add(Number(String(id).replace(/\D/g, '')))
  const maxRef = Math.max(0, ...[...referenced].filter(Number.isFinite))
  if (maxRef > opts.screens.length) {
    warnings.push(
      `Claude referred to S${maxRef}, but there are ${opts.screens.length} screens here. Check that you attached the same screens, in the same order.`,
    )
  }

  const now = Date.now()
  const base: Audit = {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    version: opts.parent ? opts.parent.version + 1 : 1,
    parentId: opts.parent?.id,
    source: 'claude-chat',
    status: 'complete',
    // The user's name wins; otherwise the name Claude read off the screens.
    context: { ...opts.context, productName: opts.context.productName.trim() || cleanName(data.context?.productName) || 'Untitled product' },
    screens: opts.screens,
    steps: [],
    feedback: {},
    revisions: 0,
    model: CHAT_MODEL_ID,
    usage: { inputTokens: 0, outputTokens: 0 },
  }

  const c = data.context || {}
  let mapped: Audit
  if (opts.steps?.length) {
    mapped = { ...base, steps: opts.steps, context: base.context }
  } else try {
    mapped = {
      ...base,
      ...normalizeMap(base, {
        context: {
          productSummary: c.productSummary || '',
          productType: asInferred(c.productType)!,
          persona: asInferred(c.persona)!,
          activationEvent: asInferred(c.activationEvent)!,
          platform: asInferred(c.platform)!,
        },
        steps: data.steps || [],
      }),
    }
  } catch (e) {
    throw new ImportError(e instanceof Error ? e.message : 'Could not read the steps.')
  }

  const rawFindings: ChatFinding[] = Array.isArray(data.audit.findings) ? data.audit.findings : []
  // Map the IDs Claude used (F1… in its order) to the IDs FirstRun assigns after ranking.
  const remap = findingIdRemap(rawFindings)
  const idMap = new Map<string, string>()
  rawFindings.forEach((f, i) => idMap.set(f.id || `F${i + 1}`, remap[i]))

  const result = normalizeScore(mapped, { ...data.audit, findings: rawFindings }, opts.parent)
  if (opts.parent?.result && !result.priorComparison?.length) {
    warnings.push('Claude did not compare this version with the previous one, so the "Since v…" section is empty.')
  }
  const scored = (data.audit.scores || []).length
  if (scored < DIMENSIONS.length) warnings.push(`Claude scored ${scored} of ${DIMENSIONS.length} dimensions. The rest are marked unknown.`)

  const plan = data.plan
  const planPart = plan
    ? normalizePlan(result, {
        ...plan,
        experiments: (plan.experiments || []).map((e) => ({
          ...e,
          findingIds: (e.findingIds || []).map((id) => idMap.get(id) || id),
        })),
      })
    : { experiments: [], instrumentation: [] }
  if (!plan) warnings.push('The result had no experiment plan.')

  return { audit: { ...mapped, result: { ...result, ...planPart } }, warnings }
}


/* ------------------------------------------------------------------ */
/* Follow-ups in the same chat: corrected map, or feedback on findings */
/* ------------------------------------------------------------------ */

export type FollowUpKind = 'rescore' | 'feedback'

const RETURN_SHAPE =
  'Reply with the complete updated result as ONE code block fenced with ```json, in exactly the same shape as your previous FirstRun JSON ("firstrun", "context", "steps", "audit", "plan"). Valid JSON only. Keep the step IDs (P1, P2…) and screen IDs (S1, S2…) from the map below. Renumber findings F1, F2… in your new order. Before the JSON, write at most three sentences on what changed.'

export function buildFollowUpMessage(audit: Audit, kind: FollowUpKind): string {
  const map = `FLOW MAP (confirmed by me — ground truth for step order and IDs):\n${stepsText(audit.steps)}`
  const ctx = contextText(audit.context, 'PRODUCT CONTEXT (confirmed by me)')
  if (kind === 'rescore') {
    return [
      'FirstRun follow-up for the audit above: I checked your flow map and corrected it.',
      'Re-run STAGE 2 (score and find) and STAGE 3 (plan) on this corrected map, using the same screenshots and rules as before. Findings must cite these step IDs.',
      ctx,
      map,
      RETURN_SHAPE,
    ].join('\n\n')
  }
  const fb = feedbackText(audit) || 'No specific feedback; re-check each finding against the evidence.'
  return [
    'FirstRun follow-up for the audit above: I reviewed your findings.',
    'Re-evaluate with my feedback. Keep findings I agreed with unless the evidence changes. For each disputed finding, reconsider it using my reason: drop it, downgrade it, or keep it with clearer evidence. Update scores, friction and experiments to match.',
    fb,
    ctx,
    map,
    RETURN_SHAPE,
  ].join('\n\n')
}

/**
 * Apply a follow-up result to an existing audit, in place: same ID, version and history;
 * new findings, scores, friction and plan. Feedback is cleared, like an API re-evaluation.
 */
export function applyChatUpdate(opts: { text: string; audit: Audit; parent?: Audit; kind: FollowUpKind }): ImportOutcome {
  const { audit } = opts
  const out = buildAuditFromChat({
    text: opts.text,
    screens: audit.screens,
    context: audit.context,
    parent: opts.parent,
    steps: audit.steps,
  })
  const updated: Audit = {
    ...out.audit,
    id: audit.id,
    createdAt: audit.createdAt,
    version: audit.version,
    parentId: audit.parentId,
    funnel: audit.funnel,
    inferred: audit.inferred,
    context: audit.context,
    steps: audit.steps,
    feedback: {},
    revisions: (audit.revisions || 0) + 1,
    model: audit.model,
    usage: audit.usage,
    source: audit.source ?? 'claude-chat',
    status: 'complete',
  }
  return { audit: updated, warnings: out.warnings.filter((w) => !w.startsWith('Claude referred to S')) }
}

/** A product name read off the screens: short, single-line, or nothing. */
function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''
  return s.length > 0 && s.length <= 60 && !/^(unknown|n\/a|none|not visible|untitled)/i.test(s) ? s : ''
}
