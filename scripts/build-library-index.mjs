// Builds public/library/index.json from the published audits in public/library/*.json.
// Runs before `vite build` and `vite`. Mirrors summarizeEntry() in src/lib/library.ts.
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(process.cwd(), 'public', 'library')
if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

const DIMENSIONS = 10
const rank = { high: 0, medium: 1, low: 2 }
const entries = []
const problems = []

for (const name of readdirSync(dir).sort()) {
  if (!name.endsWith('.json') || name === 'index.json') continue
  const slug = name.replace(/\.json$/, '')
  try {
    if (!/^[a-z0-9-]{1,60}$/.test(slug)) throw new Error('file name must be lowercase letters, digits and dashes')
    const file = JSON.parse(readFileSync(join(dir, name), 'utf8'))
    const a = file.audit
    const r = a?.result
    if (file.firstrunLibrary !== 1 || !r || !Array.isArray(a.screens) || !Array.isArray(r.scores)) throw new Error('not a FirstRun library file')
    if (a.funnel) throw new Error('contains funnel numbers; re-export it from FirstRun')
    const total = r.scores.reduce((t, s) => t + Math.max(0, Math.min(3, Number(s.score) || 0)), 0)
    const top = [...r.findings].sort((x, y) => rank[x.severity] - rank[y.severity] || y.confidence - x.confidence)[0]
    const friction = { high: 0, medium: 0, low: 0 }
    for (const f of r.friction || []) if (f.level in friction) friction[f.level]++
    entries.push({
      slug,
      product: a.context.productName,
      productType: a.context.productType || undefined,
      score: Math.round((total / (DIMENSIONS * 3)) * 100),
      headline: r.headline,
      topFinding: top?.title,
      friction,
      steps: a.steps.length,
      screens: a.screens.length,
      date: file.library?.publishedAt || new Date(a.updatedAt || Date.now()).toISOString().slice(0, 10),
      author: file.library?.author || undefined,
    })
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
  }
}

entries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.product.localeCompare(b.product)))
writeFileSync(join(dir, 'index.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), entries }, null, 2) + '\n')
console.log(`library: ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}`)
if (problems.length) {
  console.error('library: skipped\n  ' + problems.join('\n  '))
  if (process.env.CI) process.exit(1)
}
