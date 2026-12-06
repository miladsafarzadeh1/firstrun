/**
 * Runs audit stages outside React so navigation never kills a running audit.
 */
import { getAudit, saveAudit } from './storage'
import { runMapping, runPlanning, runScoring } from './pipeline'
import { getApiKey, getModel, isMockMode } from './settings'
import { ApiError } from './anthropic'
import type { Audit } from './types'
import { bucket, track } from './track'

export interface Job {
  auditId: string
  kind: 'map' | 'analyze'
  message: string
  startedAt: number
  controller: AbortController
}

const jobs = new Map<string, Job>()
const listeners = new Set<() => void>()
export const onJobsChange = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const emit = () => listeners.forEach((l) => l())

export const getJob = (auditId: string) => jobs.get(auditId)

export function cancelJob(auditId: string) {
  jobs.get(auditId)?.controller.abort()
}

function deps(job: Job) {
  return {
    apiKey: getApiKey(),
    model: getModel(),
    signal: job.controller.signal,
    onStatus: (m: string) => {
      job.message = m
      emit()
    },
  }
}

function ensureKey() {
  if (!isMockMode() && !getApiKey()) {
    throw new ApiError('Add your Anthropic API key in Settings to run an audit.', 0, 'auth')
  }
}

async function withJob(auditId: string, kind: Job['kind'], fn: (job: Job) => Promise<void>) {
  if (jobs.has(auditId)) return
  const job: Job = { auditId, kind, message: 'Starting…', startedAt: Date.now(), controller: new AbortController() }
  jobs.set(auditId, job)
  emit()
  try {
    await fn(job)
  } catch (e) {
    const audit = await getAudit(auditId)
    if (!isMockMode() && !(e instanceof ApiError && e.kind === 'aborted')) {
      track('Audit failed', { stage: kind, reason: e instanceof ApiError ? e.kind : 'other' })
    }
    if (audit) {
      const aborted = e instanceof ApiError && e.kind === 'aborted'
      await saveAudit({
        ...audit,
        status: aborted ? (audit.steps.length ? 'mapped' : 'draft') : 'error',
        error: aborted ? undefined : e instanceof Error ? e.message : String(e),
      })
    }
  } finally {
    jobs.delete(auditId)
    emit()
  }
}

/** Stage 1: reconstruct the flow map. */
export function startMapping(auditId: string) {
  return withJob(auditId, 'map', async (job) => {
    ensureKey()
    let audit = (await getAudit(auditId)) as Audit
    audit = await saveAudit({ ...audit, status: 'mapping', error: undefined })
    if (!isMockMode()) track('Audit started', { screens: bucket(audit.screens.length), version: audit.version > 1 ? 'v2+' : 'v1' })
    const next = await runMapping(audit, deps(job))
    await saveAudit(next)
  })
}

/** Stages 2+3: score, then plan. Also used for re-evaluation with feedback. */
export function startAnalysis(auditId: string, opts: { withFeedback?: boolean } = {}) {
  return withJob(auditId, 'analyze', async (job) => {
    ensureKey()
    let audit = (await getAudit(auditId)) as Audit
    const prior = audit.parentId ? await getAudit(audit.parentId) : undefined
    const base: Audit = opts.withFeedback ? audit : { ...audit, feedback: {} }
    audit = await saveAudit({ ...base, status: 'scoring', error: undefined })
    let scored = await runScoring(audit, deps(job), prior)
    scored = {
      ...scored,
      feedback: {},
      revisions: opts.withFeedback ? (audit.revisions || 0) + 1 : audit.revisions || 0,
    }
    scored = await saveAudit(scored)
    const planned = await runPlanning(scored, deps(job))
    await saveAudit(planned)
    if (!isMockMode()) {
      if (opts.withFeedback) {
        track('Audit re-scored', { method: 'api-key' })
      } else {
        track('Audit completed', {
          method: 'api-key',
          screens: bucket(planned.screens.length),
          version: planned.version > 1 ? 'v2+' : 'v1',
        })
      }
    }
  })
}
