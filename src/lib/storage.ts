import { get, set, del, createStore } from 'idb-keyval'
import type { Audit, AuditSummary } from './types'
import { overallScore } from './rubric'
import { getSamples, isSampleId, loadSample, SAMPLE_TOGGL_ID } from './sample'
import { TOGGL_SAMPLE, TOGGL_THUMB } from './sampleToggl'

const store = createStore('firstrun-db', 'kv')
const INDEX_KEY = 'index'
const auditKey = (id: string) => `audit:${id}`

type Listener = () => void
const listeners = new Set<Listener>()
export function onStorageChange(fn: Listener) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const emit = () => listeners.forEach((l) => l())

export function newId() {
  const rnd = crypto.getRandomValues(new Uint32Array(2))
  return `a_${Date.now().toString(36)}_${rnd[0].toString(36)}${rnd[1].toString(36)}`.slice(0, 24)
}

export async function listAudits(): Promise<AuditSummary[]> {
  const idx = ((await get(INDEX_KEY, store)) as AuditSummary[] | undefined) || []
  return [...idx].sort((a, b) => b.updatedAt - a.updatedAt)
}

export function listSamples(): AuditSummary[] {
  const toggl: AuditSummary = {
    id: SAMPLE_TOGGL_ID,
    productName: TOGGL_SAMPLE.productName,
    version: 1,
    status: 'complete',
    overall: TOGGL_SAMPLE.overall,
    updatedAt: TOGGL_SAMPLE.createdAt,
    createdAt: TOGGL_SAMPLE.createdAt,
    thumb: TOGGL_THUMB,
    screenCount: TOGGL_SAMPLE.screenCount,
    isSample: true,
  }
  return [toggl, ...getSamples().map(summarize)]
}

export async function getAudit(id: string): Promise<Audit | undefined> {
  if (isSampleId(id)) return loadSample(id)
  return (await get(auditKey(id), store)) as Audit | undefined
}

export async function saveAudit(audit: Audit): Promise<Audit> {
  if (audit.isSample) return audit
  const next = { ...audit, updatedAt: Date.now() }
  await set(auditKey(next.id), next, store)
  const idx = ((await get(INDEX_KEY, store)) as AuditSummary[] | undefined) || []
  const existing = idx.find((s) => s.id === next.id)
  let thumb = existing?.thumb
  if (!thumb && next.screens[0]) {
    try {
      thumb = await makeThumb(next.screens[0].dataUrl)
    } catch {
      thumb = undefined
    }
  }
  const summary = { ...summarize(next), thumb }
  const updated = existing ? idx.map((s) => (s.id === next.id ? summary : s)) : [summary, ...idx]
  await set(INDEX_KEY, updated, store)
  if (!existing && idx.length === 0) requestPersistence()
  emit()
  return next
}

/**
 * Ask the browser not to clear FirstRun's storage on its own (for example under storage pressure).
 * Asked once, when the first audit is saved. Some browsers decide silently; Firefox may ask the user.
 */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted?.()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export async function isPersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null
  } catch {
    return null
  }
}

export async function deleteAudit(id: string) {
  if (isSampleId(id)) return
  await del(auditKey(id), store)
  const idx = ((await get(INDEX_KEY, store)) as AuditSummary[] | undefined) || []
  await set(
    INDEX_KEY,
    idx.filter((s) => s.id !== id),
    store,
  )
  emit()
}

export async function deleteAllAudits() {
  const idx = ((await get(INDEX_KEY, store)) as AuditSummary[] | undefined) || []
  for (const s of idx) await del(auditKey(s.id), store)
  await set(INDEX_KEY, [], store)
  emit()
}

export async function importAudit(raw: unknown): Promise<Audit> {
  const a = raw as Audit
  if (!a || typeof a !== 'object' || !Array.isArray(a.screens) || !a.context) {
    throw new Error('This file is not a FirstRun audit export.')
  }
  const imported: Audit = {
    ...a,
    id: newId(),
    isSample: false,
    parentId: undefined,
    feedback: a.feedback || {},
    revisions: a.revisions || 0,
    usage: a.usage || { inputTokens: 0, outputTokens: 0 },
    createdAt: Date.now(),
  }
  return saveAudit(imported)
}

export function summarize(a: Audit): AuditSummary {
  return {
    id: a.id,
    productName: a.context.productName || 'Untitled product',
    version: a.version,
    parentId: a.parentId,
    status: a.status,
    overall: a.result ? overallScore(a.result.scores) : undefined,
    updatedAt: a.updatedAt,
    createdAt: a.createdAt,
    thumb: a.isSample ? a.screens[0]?.dataUrl : undefined,
    screenCount: a.screens.length,
    isSample: a.isSample,
  }
}

async function makeThumb(dataUrl: string): Promise<string> {
  const img = new Image()
  img.src = dataUrl
  await img.decode()
  const w = 360
  const h = Math.round((img.naturalHeight / img.naturalWidth) * w)
  const c = document.createElement('canvas')
  c.width = w
  c.height = Math.min(h, 480)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, w, h)
  return c.toDataURL('image/jpeg', 0.75)
}

/** Rough storage usage, for the settings page. */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.()
    if (!e) return null
    return { usage: e.usage || 0, quota: e.quota || 0 }
  } catch {
    return null
  }
}
