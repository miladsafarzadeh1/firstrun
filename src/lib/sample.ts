import type { Audit, Screen } from './types'
import * as S from './svgScreens'

const mk = (id: string, svg: string): Screen => ({ id, dataUrl: S.toDataUrl(svg), width: 1280, height: 800 })

export const SAMPLE_V1_ID = 'sample-taskloom-v1'
export const SAMPLE_V2_ID = 'sample-taskloom-v2'
/** A real audit of Toggl's public sign-up flow. Its 30 screenshots load on demand from public/samples/. */
export const SAMPLE_TOGGL_ID = 'sample-toggl-v1'

let togglPromise: Promise<Audit | undefined> | null = null
function loadToggl(): Promise<Audit | undefined> {
  if (!togglPromise) {
    const base = (import.meta.env?.BASE_URL as string | undefined) || '/'
    togglPromise = fetch(`${base}samples/toggl-v1.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Audit>) : undefined))
      .then((a) => (a ? { ...a, id: SAMPLE_TOGGL_ID, isSample: true } : undefined))
      .catch(() => {
        togglPromise = null
        return undefined
      })
  }
  return togglPromise
}

/** Any sample, including ones whose data loads on demand. */
export function loadSample(id: string): Promise<Audit | undefined> {
  if (id === SAMPLE_TOGGL_ID) return loadToggl()
  return Promise.resolve(getSample(id))
}

const created = Date.UTC(2026, 10, 2)

let cache: Audit[] | null = null

export function getSamples(): Audit[] {
  if (cache) return cache
  cache = [buildV1(), buildV2()]
  return cache
}

export function getSample(id: string): Audit | undefined {
  return getSamples().find((a) => a.id === id)
}

export function isSampleId(id: string) {
  return id.startsWith('sample-')
}

const baseContext = {
  productName: 'Taskloom (sample)',
  productType: 'B2B project management SaaS',
  persona: 'Marketing lead at a 10–50 person company, evaluating tools alone',
  activationEvent: 'Creates a project and adds at least 3 tasks within 24 hours',
  platform: 'Web (desktop)',
  notes: 'Fictional product used to demonstrate FirstRun.',
  metrics: {},
}

function buildV1(): Audit {
  const screens = [
    mk('S1', S.v1Landing()),
    mk('S2', S.v1Signup()),
    mk('S3', S.v1Verify()),
    mk('S4', S.v1Survey()),
    mk('S5', S.v1Workspace()),
    mk('S6', S.v1Invite()),
    mk('S7', S.v1Integrations()),
    mk('S8', S.v1EmptyBoard()),
    mk('S9', S.v1FirstTask()),
  ]
  return {
    id: SAMPLE_V1_ID,
    isSample: true,
    createdAt: created,
    updatedAt: created,
    version: 1,
    status: 'complete',
    context: { ...baseContext, metrics: { signupToActivation: '18%' } },
    inferred: {
      productSummary: 'A project management tool with boards, timelines and docs for small teams.',
    },
    screens,
    steps: [
      { id: 'P1', screenIds: ['S1'], title: 'Landing page', screenType: 'landing', userAction: 'Click "Start free — no card needed"', inputFields: 0, decisions: 0, estSeconds: 15, isValueMoment: false, observations: 'Clear headline promise. Product image is a generic board illustration.' },
      { id: 'P2', screenIds: ['S2'], title: 'Create account', screenType: 'signup', userAction: 'Fill 5 fields, accept terms, click Create account', inputFields: 6, decisions: 2, estSeconds: 70, isValueMoment: false, observations: 'Company size and role are required selects. No social sign-in. Terms checkbox is unchecked by default.' },
      { id: 'P3', screenIds: ['S3'], title: 'Verify email', screenType: 'verification', userAction: 'Switch to inbox, copy 6-digit code, enter it', inputFields: 1, decisions: 0, estSeconds: 60, isValueMoment: false, observations: 'Blocks progress until verified. "Resend code" link is visible.' },
      { id: 'P4', screenIds: ['S4'], title: 'Use-case survey', screenType: 'survey', userAction: 'Pick use cases and attribution source, click Continue', inputFields: 1, decisions: 2, estSeconds: 30, isValueMoment: false, observations: '"Marketing campaigns" selected. "How did you hear about us?" is required.' },
      { id: 'P5', screenIds: ['S5'], title: 'Workspace setup', screenType: 'setup', userAction: 'Name workspace, confirm URL, optionally upload logo, pick theme color', inputFields: 4, decisions: 2, estSeconds: 50, isValueMoment: false, observations: 'Workspace name and URL required. Logo upload and theme color shown at equal weight.' },
      { id: 'P6', screenIds: ['S6'], title: 'Invite team', screenType: 'invite', userAction: 'Enter teammate emails or find the small skip link', inputFields: 3, decisions: 1, estSeconds: 30, isValueMoment: false, observations: '"I\'ll do this later" is 11px light grey text below the primary button.' },
      { id: 'P7', screenIds: ['S7'], title: 'Connect tools', screenType: 'setup', userAction: 'Connect integrations or click Continue', inputFields: 0, decisions: 4, estSeconds: 20, isValueMoment: false, observations: 'Four integrations with equal emphasis. Continue works without connecting.' },
      { id: 'P8', screenIds: ['S8'], title: 'Empty projects + tour', screenType: 'empty_state', userAction: 'Dismiss 7-step tour, click + New project', inputFields: 0, decisions: 1, estSeconds: 45, isValueMoment: false, observations: 'Blank "No projects yet" state. Product tour (1 of 7) dims the screen and starts with the sidebar.' },
      { id: 'P9', screenIds: ['S9'], title: 'First project + task', screenType: 'core_action', userAction: 'Name project, add first task', inputFields: 2, decisions: 1, estSeconds: 60, isValueMoment: true, observations: 'Project created from "Blank". One task in To do. Toast confirms creation.' },
    ],
    result: {
      headline: 'Taskloom makes new users build an office before they can do any work.',
      summary:
        'Value lands at step 9, after roughly six minutes and 17 fields. Three setup screens (workspace, team invite, integrations) sit between sign-up and the first project, and the use-case survey answer ("Marketing campaigns") never changes what the user sees — they still land on a blank board. The fastest win is to move setup after the first project and use the survey answer to pre-load a matching template.',
      strengths: [
        'The landing promise is specific and outcome-led ("projects your team actually finishes").',
        'The integrations step is honest: Continue works without connecting anything.',
        'Email verification includes a visible resend option, so users are not stranded.',
      ],
      scores: [
        { dimension: 'value_clarity', score: 2, confidence: 0.8, rationale: 'Clear outcome on the landing page, but nothing after sign-up reminds the user what they are working toward.' },
        { dimension: 'time_to_value', score: 1, confidence: 0.85, rationale: 'Value is reached at P9 after ~6 minutes and 8 screens of preparation.' },
        { dimension: 'setup_vs_doing', score: 0, confidence: 0.9, rationale: 'Workspace, invites and integrations (P5–P7) all happen before any core action.' },
        { dimension: 'decision_load', score: 1, confidence: 0.75, rationale: 'Required qualification selects in sign-up, multi-select survey, attribution question and theme color all ask for decisions that do not matter yet.' },
        { dimension: 'empty_states', score: 1, confidence: 0.8, rationale: 'The first in-product screen is a blank "No projects yet" state; templates exist but default to "Blank".' },
        { dimension: 'personalization_payoff', score: 0, confidence: 0.75, rationale: 'The "Marketing campaigns" answer in P4 has no visible effect on P8 or P9.' },
        { dimension: 'permission_timing', score: 1, confidence: 0.7, rationale: 'Team invites are requested before the user has anything worth sharing; the skip option is visually suppressed.' },
        { dimension: 'momentum', score: 1, confidence: 0.65, rationale: 'No progress indicator through the 8 pre-value screens; the first progress cue is a 7-step tour.' },
        { dimension: 'recovery', score: 2, confidence: 0.6, rationale: 'Most steps can be skipped or continued without input, and verification offers a resend, but skips are de-emphasised.' },
        { dimension: 'day2_hook', score: 1, confidence: 0.5, rationale: 'The flow ends at one task with no due date, reminder or next step to pull the user back.' },
      ],
      findings: [
        {
          id: 'F1',
          title: 'Three setup screens stand between sign-up and the first project',
          dimension: 'setup_vs_doing',
          severity: 'high',
          confidence: 0.85,
          stepIds: ['P5', 'P6', 'P7'],
          screenIds: ['S5', 'S6', 'S7'],
          evidence: 'Workspace name + URL + logo + theme (S5), three teammate email fields (S6) and four integration cards (S7) all appear before any project can be created.',
          whyItMatters: 'Every pre-value screen is an exit point. Users have not experienced anything yet that justifies the effort, so setup reads as cost without reward.',
          suggestion: 'Auto-create the workspace from the email domain, and move invites and integrations into a post-activation checklist that appears after the first project exists.',
        },
        {
          id: 'F2',
          title: 'The use-case survey answer changes nothing',
          dimension: 'personalization_payoff',
          severity: 'high',
          confidence: 0.75,
          stepIds: ['P4', 'P8', 'P9'],
          screenIds: ['S4', 'S8', 'S9'],
          evidence: 'The user selects "Marketing campaigns" in S4, then lands on a generic blank state (S8) and creates a "Blank project" (S9).',
          whyItMatters: 'Questions that do not pay off feel like data collection, and they waste the strongest signal you have for shortening time-to-value.',
          suggestion: 'Use the answer to pre-load a Marketing campaign template and say so: "We set up a campaign board for you."',
        },
        {
          id: 'F3',
          title: 'Blank board hides the templates that would show value',
          dimension: 'empty_states',
          severity: 'high',
          confidence: 0.8,
          stepIds: ['P8', 'P9'],
          screenIds: ['S8', 'S9'],
          evidence: '"No projects yet" with a single "+ New project" button (S8); the created project is labelled "Blank project" (S9).',
          whyItMatters: 'A blank canvas forces users to imagine the outcome. Showing a realistic board teaches the product faster than a tour.',
          suggestion: 'Replace the empty state with 3 template previews matched to the survey answer, with the top one pre-selected.',
        },
        {
          id: 'F4',
          title: 'Sign-up asks qualification questions before value',
          dimension: 'decision_load',
          severity: 'medium',
          confidence: 0.7,
          stepIds: ['P2'],
          screenIds: ['S2'],
          evidence: '"Company size *" and "Your role *" are required selects in the sign-up form, alongside name, email and password. No social sign-in.',
          whyItMatters: 'Required qualification fields lengthen the highest-intent moment and add decisions that do not affect the first experience.',
          suggestion: 'Reduce sign-up to email + password (or Google). Ask company size and role later, in context, or infer from the email domain.',
        },
        {
          id: 'F5',
          title: 'Team invite comes before the user has anything to share',
          dimension: 'permission_timing',
          severity: 'medium',
          confidence: 0.7,
          stepIds: ['P6'],
          screenIds: ['S6'],
          evidence: 'Three email fields with "Send invites" as the primary action; "I\'ll do this later" is small, light grey text.',
          whyItMatters: 'Evaluators usually explore alone first. Pressuring invites before value slows them down and produces low-quality invites.',
          suggestion: 'Ask for invites from inside a project ("Invite someone to Spring campaign"), after the first tasks exist.',
        },
        {
          id: 'F6',
          title: 'A 7-step tour interrupts the first action',
          dimension: 'momentum',
          severity: 'medium',
          confidence: 0.6,
          stepIds: ['P8'],
          screenIds: ['S8'],
          evidence: 'The tour (1 of 7) dims the screen and starts by explaining the sidebar, covering the "+ New project" button.',
          whyItMatters: 'Linear tours delay the action they describe; most users skip them and lose the guidance entirely.',
          suggestion: 'Replace the tour with one contextual hint on "+ New project", and teach other areas when the user first needs them.',
        },
        {
          id: 'F7',
          title: 'Nothing pulls the user back tomorrow',
          dimension: 'day2_hook',
          severity: 'low',
          confidence: 0.5,
          stepIds: ['P9'],
          screenIds: ['S9'],
          evidence: 'The flow ends with one task and a "Task created" toast. No due date, reminder or next step is suggested.',
          whyItMatters: 'Activation that does not create a reason to return tends to decay before day 7.',
          suggestion: 'After the first task, offer "Set a due date and we\'ll remind you" and show a short next-steps checklist.',
        },
      ],
      friction: [
        { stepId: 'P1', level: 'low', reason: 'Clear promise and single CTA.' },
        { stepId: 'P2', level: 'medium', reason: '6 inputs including required qualification selects.' },
        { stepId: 'P3', level: 'medium', reason: 'Context switch to inbox blocks progress.' },
        { stepId: 'P4', level: 'medium', reason: 'Required attribution question; answers unused later.' },
        { stepId: 'P5', level: 'high', reason: 'Four setup inputs before any value.' },
        { stepId: 'P6', level: 'high', reason: 'Invite pressure with a suppressed skip.' },
        { stepId: 'P7', level: 'high', reason: 'Four integration decisions before value.' },
        { stepId: 'P8', level: 'medium', reason: 'Blank state plus tour blocking the first action.' },
        { stepId: 'P9', level: 'low', reason: 'Core action is quick once reached.' },
      ],
      experiments: [
        {
          id: 'E1',
          title: 'Defer setup until after the first project',
          hypothesis: 'If we move workspace details, invites and integrations after the first project is created, then more sign-ups will reach activation, because users reach the core action 3 screens sooner.',
          change: 'Auto-name workspace from email domain; remove P6–P7 from the linear flow; surface them as a post-activation checklist.',
          primaryMetric: '% of sign-ups creating a project with 3+ tasks within 24h',
          guardrail: 'Teammates invited per workspace by day 7',
          findingIds: ['F1', 'F5'],
          impact: 9,
          confidence: 7,
          ease: 6,
          effort: 'M',
          eventsNeeded: ['signup_completed', 'project_created', 'task_created', 'teammate_invited'],
        },
        {
          id: 'E2',
          title: 'Pre-load a template from the survey answer',
          hypothesis: 'If the use-case answer pre-loads a matching template, then time-to-first-task will drop, because users start from a realistic board instead of a blank one.',
          change: 'Map each use case to a template; land users inside that board with a banner explaining why.',
          primaryMetric: 'Median time from sign-up to first task created',
          guardrail: '% of users who delete the template project within 1 day',
          findingIds: ['F2', 'F3'],
          impact: 8,
          confidence: 7,
          ease: 7,
          effort: 'S',
          eventsNeeded: ['survey_answered', 'project_created', 'task_created'],
        },
        {
          id: 'E3',
          title: 'Two-field sign-up',
          hypothesis: 'If sign-up asks only for email and password (plus Google), then sign-up completion will rise, because the form is shorter at the highest-intent moment.',
          change: 'Remove company size and role from sign-up; ask in-product later or infer from the domain.',
          primaryMetric: 'Sign-up start → sign-up complete rate',
          guardrail: 'Sales-qualified lead rate from new sign-ups',
          findingIds: ['F4'],
          impact: 6,
          confidence: 6,
          ease: 9,
          effort: 'S',
          eventsNeeded: ['signup_started', 'signup_completed'],
        },
        {
          id: 'E4',
          title: 'Replace the tour with one contextual hint',
          hypothesis: 'If we replace the 7-step tour with a single hint on "+ New project", then more users will create a project in their first session, because nothing blocks the primary action.',
          change: 'Remove the linear tour; add a single pulse hint; teach other areas on first use.',
          primaryMetric: '% of first sessions with project_created',
          guardrail: 'Support tickets tagged "how do I" in week 1',
          findingIds: ['F6'],
          impact: 5,
          confidence: 5,
          ease: 8,
          effort: 'S',
          eventsNeeded: ['onboarding_step_viewed', 'project_created'],
        },
        {
          id: 'E5',
          title: 'Due-date reminder after the first task',
          hypothesis: 'If we prompt users to set a due date with a reminder after their first task, then day-2 return will rise, because they have a concrete reason to come back.',
          change: 'Show "Set a due date and we\'ll remind you" after first task; send the reminder at the chosen time.',
          primaryMetric: 'D1 return rate of activated users',
          guardrail: 'Notification / email unsubscribe rate',
          findingIds: ['F7'],
          impact: 6,
          confidence: 4,
          ease: 6,
          effort: 'M',
          eventsNeeded: ['task_created', 'reminder_set', 'session_started'],
        },
      ],
      instrumentation: [
        { event: 'signup_started', trigger: 'Sign-up form first focused', properties: ['source', 'utm_campaign'], purpose: 'Top of funnel for completion rate.' },
        { event: 'signup_completed', trigger: 'Account created', properties: ['method', 'company_size', 'role'], purpose: 'Measures E3 and segments activation.' },
        { event: 'email_verified', trigger: 'Code accepted', properties: ['seconds_to_verify', 'resend_count'], purpose: 'Quantifies verification drop-off.' },
        { event: 'onboarding_step_viewed', trigger: 'Each onboarding screen shown', properties: ['step', 'step_index'], purpose: 'Step-level funnel and drop-off map.' },
        { event: 'onboarding_step_skipped', trigger: 'Skip / later chosen', properties: ['step'], purpose: 'Shows which asks users reject.' },
        { event: 'survey_answered', trigger: 'Use-case survey submitted', properties: ['use_cases[]'], purpose: 'Input for template matching (E2).' },
        { event: 'project_created', trigger: 'Project saved', properties: ['template', 'source', 'seconds_since_signup'], purpose: 'Core step toward activation.' },
        { event: 'task_created', trigger: 'Task saved', properties: ['project_id', 'task_index', 'is_first'], purpose: 'Activation threshold (3 tasks).' },
        { event: 'teammate_invited', trigger: 'Invite sent', properties: ['count', 'context'], purpose: 'Guardrail for E1.' },
        { event: 'integration_connected', trigger: 'OAuth completed', properties: ['provider', 'context'], purpose: 'Shows whether deferring integrations hurts adoption.' },
        { event: 'reminder_set', trigger: 'Due date with reminder saved', properties: ['channel', 'hours_ahead'], purpose: 'Measures E5.' },
        { event: 'activation_reached', trigger: '3rd task created within 24h of sign-up', properties: ['seconds_since_signup', 'template'], purpose: 'Single activation metric for all experiments.' },
      ],
      activationDefinition: {
        event: 'Creates a project and adds 3+ tasks',
        window: 'Within 24 hours of sign-up',
        rationale: 'Three tasks show the user is planning real work, not just testing the editor.',
      },
      limitations: [
        'Only the desktop web path was captured; mobile and invited-user flows may differ.',
        'Emails, reminders and notifications sent after the session cannot be assessed.',
        'This is a heuristic audit; confirm drop-off points with your funnel data.',
      ],
    },
    // Illustrative numbers for the fictional sample, consistent with its 18% sign-up → activation.
    funnel: {
      counts: { P1: null, P2: 2000, P3: 1800, P4: 1380, P5: 1320, P6: 890, P7: 690, P8: 670, P9: 480 },
      activated: 360,
      source: 'Sample data',
      period: 'New sign-ups, one month (fictional)',
      updatedAt: created,
    },
    feedback: {},
    revisions: 0,
    model: 'claude-sonnet-5-5',
    usage: { inputTokens: 0, outputTokens: 0 },
  }
}

function buildV2(): Audit {
  const screens = [
    mk('S1', S.v1Landing()),
    mk('S2', S.v2Signup()),
    mk('S3', S.v2Question()),
    mk('S4', S.v2Board()),
    mk('S5', S.v2Success()),
  ]
  return {
    id: SAMPLE_V2_ID,
    parentId: SAMPLE_V1_ID,
    isSample: true,
    createdAt: created + 86400000 * 14,
    updatedAt: created + 86400000 * 14,
    version: 2,
    status: 'complete',
    context: { ...baseContext, metrics: { signupToActivation: '18% (v1 baseline)' } },
    inferred: { productSummary: 'A project management tool with boards, timelines and docs for small teams.' },
    screens,
    steps: [
      { id: 'P1', screenIds: ['S1'], title: 'Landing page', screenType: 'landing', userAction: 'Click "Start free — no card needed"', inputFields: 0, decisions: 0, estSeconds: 15, isValueMoment: false, observations: 'Unchanged from v1.' },
      { id: 'P2', screenIds: ['S2'], title: 'Create account', screenType: 'signup', userAction: 'Continue with Google, or enter email + password', inputFields: 2, decisions: 1, estSeconds: 25, isValueMoment: false, observations: 'Google sign-in added. Qualification fields removed. Headline promises "60 seconds".' },
      { id: 'P3', screenIds: ['S3'], title: 'Pick what to plan', screenType: 'survey', userAction: 'Choose one board type, click Build my board', inputFields: 0, decisions: 1, estSeconds: 15, isValueMoment: false, observations: 'Single question with visual previews. "Step 1 of 2". "You can change it anytime" copy.' },
      { id: 'P4', screenIds: ['S4'], title: 'Pre-built board', screenType: 'core_action', userAction: 'Add a first real task in the highlighted input', inputFields: 1, decisions: 0, estSeconds: 25, isValueMoment: false, observations: 'Template with example tasks labelled "Sample". Banner explains what to do. "Change template" button visible.' },
      { id: 'P5', screenIds: ['S5'], title: 'First task + next steps', screenType: 'success', userAction: 'See task on board; optionally set reminder', inputFields: 0, decisions: 1, estSeconds: 20, isValueMoment: true, observations: 'Checklist with reminder, invite and "clear example tasks". "Remind me" does not say which channel or time.' },
    ],
    result: {
      headline: 'Taskloom v2 gets users to their own board in under two minutes.',
      summary:
        'Value now lands at step 5 after ~100 seconds and 3 fields, down from 9 steps and ~6 minutes. Setup moved into a post-value checklist and the one onboarding question directly builds the board. Remaining gaps are small: the reminder opt-in does not say how or when it will remind, and example tasks could be confused with real work if users skip the banner.',
      strengths: [
        'One question, and its answer visibly builds the board.',
        'Invites and reminders now appear after value, inside a checklist.',
        'Clear "Step 1 of 2 / 2 of 2" progress and a reversible template choice.',
      ],
      scores: [
        { dimension: 'value_clarity', score: 3, confidence: 0.8, rationale: '"Start planning in 60 seconds" plus the banner keep the outcome visible throughout.' },
        { dimension: 'time_to_value', score: 3, confidence: 0.8, rationale: 'Five steps, about 100 seconds to the first real task.' },
        { dimension: 'setup_vs_doing', score: 3, confidence: 0.85, rationale: 'No configuration before the core action.' },
        { dimension: 'decision_load', score: 2, confidence: 0.7, rationale: 'Single decision per screen, though sign-up still presents two paths.' },
        { dimension: 'empty_states', score: 3, confidence: 0.75, rationale: 'The board starts populated with labelled examples and a highlighted first action.' },
        { dimension: 'personalization_payoff', score: 3, confidence: 0.8, rationale: 'The board type choice directly determines the template the user lands in.' },
        { dimension: 'permission_timing', score: 3, confidence: 0.75, rationale: 'Invites and reminders are offered after value, as optional checklist items.' },
        { dimension: 'momentum', score: 2, confidence: 0.65, rationale: 'Progress steps and a celebrated first task; checklist could show completion count.' },
        { dimension: 'recovery', score: 2, confidence: 0.6, rationale: 'Template is changeable, but there is no clear undo for example tasks beyond the checklist item.' },
        { dimension: 'day2_hook', score: 2, confidence: 0.55, rationale: 'Reminder offer exists, but its channel and timing are unspecified.' },
      ],
      findings: [
        {
          id: 'F1',
          title: 'Reminder opt-in does not say how or when',
          dimension: 'day2_hook',
          severity: 'medium',
          confidence: 0.55,
          stepIds: ['P5'],
          screenIds: ['S5'],
          evidence: '"Remind me" is the primary button in the next-steps card, with no channel (email / push) or time shown.',
          whyItMatters: 'Vague reminder asks get lower opt-in and can feel spammy when they arrive unexpectedly.',
          suggestion: 'Make it concrete: "Email me tomorrow at 9:00 about Draft launch email", with the time editable inline.',
        },
        {
          id: 'F2',
          title: 'Example tasks could be mistaken for real work',
          dimension: 'empty_states',
          severity: 'low',
          confidence: 0.5,
          stepIds: ['P4', 'P5'],
          screenIds: ['S4', 'S5'],
          evidence: 'Example tasks use the same card shape as real tasks; only a grey "Sample" tag and "Example:" prefix distinguish them.',
          whyItMatters: 'Users who skip the banner may edit examples instead of adding their own, delaying ownership.',
          suggestion: 'Render example cards with a dashed outline and a one-tap "Clear examples" in the board header.',
        },
        {
          id: 'F3',
          title: 'Two sign-up paths compete',
          dimension: 'decision_load',
          severity: 'low',
          confidence: 0.45,
          stepIds: ['P2'],
          screenIds: ['S2'],
          evidence: '"Continue with Google" and a full email form share the screen with equal visual weight.',
          whyItMatters: 'Minor, but a clear default speeds the highest-intent moment.',
          suggestion: 'Lead with Google for business domains and collapse the email form behind "Use email instead".',
        },
      ],
      friction: [
        { stepId: 'P1', level: 'low', reason: 'Clear promise and CTA.' },
        { stepId: 'P2', level: 'low', reason: 'Two fields or one click.' },
        { stepId: 'P3', level: 'low', reason: 'One visual choice.' },
        { stepId: 'P4', level: 'low', reason: 'Highlighted first action with guidance.' },
        { stepId: 'P5', level: 'medium', reason: 'Vague reminder ask.' },
      ],
      priorComparison: [
        { priorId: 'F1', priorTitle: 'Three setup screens stand between sign-up and the first project', status: 'resolved', note: 'Workspace, invites and integrations are gone from the pre-value path.' },
        { priorId: 'F2', priorTitle: 'The use-case survey answer changes nothing', status: 'resolved', note: 'The single question now builds the board.' },
        { priorId: 'F3', priorTitle: 'Blank board hides the templates that would show value', status: 'resolved', note: 'Users land in a populated template.' },
        { priorId: 'F4', priorTitle: 'Sign-up asks qualification questions before value', status: 'resolved', note: 'Company size and role removed; Google sign-in added.' },
        { priorId: 'F5', priorTitle: 'Team invite comes before the user has anything to share', status: 'resolved', note: 'Invite moved into the post-value checklist.' },
        { priorId: 'F6', priorTitle: 'A 7-step tour interrupts the first action', status: 'resolved', note: 'Replaced by an inline banner and highlighted input.' },
        { priorId: 'F7', priorTitle: 'Nothing pulls the user back tomorrow', status: 'improved', note: 'Reminder offered, but channel and time are unclear (see F1).' },
      ],
      experiments: [
        {
          id: 'E1',
          title: 'Concrete reminder offer',
          hypothesis: 'If the reminder ask names channel and time, then opt-in and D1 return will rise, because users know exactly what they are agreeing to.',
          change: '"Email me tomorrow at 9:00" with inline time edit.',
          primaryMetric: 'Reminder opt-in rate among activated users',
          guardrail: 'Email unsubscribe rate in week 1',
          findingIds: ['F1'],
          impact: 6,
          confidence: 6,
          ease: 9,
          effort: 'S',
          eventsNeeded: ['reminder_set', 'session_started'],
        },
        {
          id: 'E2',
          title: 'Distinct example cards + clear-all',
          hypothesis: 'If example tasks look distinct and are clearable in one tap, then more users will add their own tasks first, because ownership is obvious.',
          change: 'Dashed example cards; "Clear examples" in board header.',
          primaryMetric: '% of users whose first task edit is a new task (not an example)',
          guardrail: 'Template project deletion within 1 day',
          findingIds: ['F2'],
          impact: 4,
          confidence: 5,
          ease: 8,
          effort: 'S',
          eventsNeeded: ['task_created', 'example_task_edited', 'examples_cleared'],
        },
        {
          id: 'E3',
          title: 'Google-first sign-up',
          hypothesis: 'If Google is the default path for business domains, then sign-up time will drop slightly with no quality loss.',
          change: 'Collapse email form behind "Use email instead".',
          primaryMetric: 'Median seconds on sign-up screen',
          guardrail: 'Share of personal-domain sign-ups',
          findingIds: ['F3'],
          impact: 3,
          confidence: 5,
          ease: 9,
          effort: 'S',
          eventsNeeded: ['signup_started', 'signup_completed'],
        },
      ],
      instrumentation: [
        { event: 'board_type_selected', trigger: 'Build my board clicked', properties: ['board_type'], purpose: 'Template popularity and downstream activation by type.' },
        { event: 'template_changed', trigger: 'Change template used', properties: ['from', 'to'], purpose: 'Detects poor template matches.' },
        { event: 'task_created', trigger: 'Task saved', properties: ['is_first', 'is_example'], purpose: 'Activation threshold.' },
        { event: 'reminder_set', trigger: 'Reminder confirmed', properties: ['channel', 'hours_ahead'], purpose: 'Measures E1.' },
        { event: 'examples_cleared', trigger: 'Clear examples clicked', properties: ['seconds_since_signup'], purpose: 'Measures E2.' },
        { event: 'activation_reached', trigger: '3rd real task within 24h', properties: ['seconds_since_signup', 'board_type'], purpose: 'Primary KPI.' },
      ],
      activationDefinition: {
        event: 'Adds 3+ real (non-example) tasks',
        window: 'Within 24 hours of sign-up',
        rationale: 'With templates, "creates a project" is automatic — only the user\'s own tasks show intent.',
      },
      limitations: [
        'Only the desktop web path was captured.',
        'Reminder delivery and copy cannot be assessed from screenshots.',
      ],
    },
    feedback: {},
    revisions: 0,
    model: 'claude-sonnet-5-5',
    usage: { inputTokens: 0, outputTokens: 0 },
  }
}
