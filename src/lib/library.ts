import type { Audit, LibraryMeta, Screen } from './types'
import { overallScore } from './rubric'

/**
 * The Activation Index: real audits people chose to publish. Each entry is a static JSON file in
 * public/library/, and scripts/build-library-index.mjs writes public/library/index.json at build time.
 * No server: publishing is a pull request with the file FirstRun gives you.
 */

export const LIBRARY_UPLOAD_URL = 'https://github.com/miladsafarzadeh1/firstrun/upload/main/public/library'

export interface LibraryFile {
  firstrunLibrary: 1
  library: LibraryMeta
  audit: Audit
}

export interface LibraryIndexEntry {
  slug: string
  product: string
  productType?: string
  score: number
  headline: string
  topFinding?: string
  friction: { high: number; medium: number; low: number }
  steps: number
  screens: number
  date: string
  author?: string
}

const base = () => (import.meta.env?.BASE_URL as string | undefined) || '/'

let indexPromise: Promise<LibraryIndexEntry[]> | null = null

export function loadLibraryIndex(): Promise<LibraryIndexEntry[]> {
  if (!indexPromise) {
    indexPromise = fetch(`${base()}library/index.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((d) => (Array.isArray(d?.entries) ? (d.entries as LibraryIndexEntry[]) : []))
      .catch(() => [])
  }
  return indexPromise
}

export function libraryId(slug: string) {
  return `library-${slug}`
}

export async function loadLibraryAudit(slug: string): Promise<Audit | undefined> {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return undefined
  const r = await fetch(`${base()}library/${slug}.json`)
  if (!r.ok) return undefined
  const file = (await r.json()) as LibraryFile
  if (!file?.audit?.result) return undefined
  return {
    ...file.audit,
    id: libraryId(slug),
    parentId: undefined,
    library: { ...file.library, slug },
    status: 'complete',
    feedback: {},
    funnel: undefined,
  }
}

/** The summary the index script writes. Kept here too so the app and the script agree. */
export function summarizeEntry(file: LibraryFile): LibraryIndexEntry {
  const a = file.audit
  const r = a.result!
  const rank = { high: 0, medium: 1, low: 2 }
  const top = [...r.findings].sort((x, y) => rank[x.severity] - rank[y.severity] || y.confidence - x.confidence)[0]
  const friction = { high: 0, medium: 0, low: 0 }
  for (const f of r.friction) if (f.level in friction) friction[f.level as keyof typeof friction]++
  return {
    slug: file.library.slug,
    product: a.context.productName,
    productType: a.context.productType || undefined,
    score: overallScore(r.scores),
    headline: r.headline,
    topFinding: top?.title,
    friction,
    steps: a.steps.length,
    screens: a.screens.length,
    date: file.library.publishedAt,
    author: file.library.author,
  }
}

async function shrink(s: Screen, maxW = 1000, q = 0.72): Promise<Screen> {
  const img = new Image()
  img.src = s.dataUrl
  await img.decode()
  const scale = Math.min(1, maxW / img.naturalWidth)
  const w = Math.round(img.naturalWidth * scale)
  const h = Math.round(img.naturalHeight * scale)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  return { id: s.id, dataUrl: c.toDataURL('image/jpeg', q), width: w, height: h, timestamp: s.timestamp }
}

/**
 * A publishable copy: smaller screenshots, and nothing private. Funnel numbers, feedback,
 * file names, token usage and version history are removed.
 */
export async function buildLibraryFile(audit: Audit, meta: Omit<LibraryMeta, 'publishedAt'>): Promise<LibraryFile> {
  const screens: Screen[] = []
  for (const s of audit.screens) screens.push(await shrink(s))
  const clean: Audit = {
    id: meta.slug,
    createdAt: audit.createdAt,
    updatedAt: audit.updatedAt,
    version: audit.version,
    source: audit.source,
    status: 'complete',
    context: audit.context,
    inferred: audit.inferred ? { productSummary: audit.inferred.productSummary } : undefined,
    screens,
    steps: audit.steps,
    result: audit.result ? { ...audit.result, priorComparison: undefined } : undefined,
    feedback: {},
    revisions: audit.revisions,
    model: audit.model,
    usage: { inputTokens: 0, outputTokens: 0 },
  }
  return {
    firstrunLibrary: 1,
    library: { ...meta, publishedAt: new Date().toISOString().slice(0, 10) },
    audit: clean,
  }
}
