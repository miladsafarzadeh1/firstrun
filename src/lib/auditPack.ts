/**
 * The audit pack: one PDF a user drags into a Claude chat.
 * Page 1+ carry the FirstRun prompt as real text; then one screenshot per page, labelled S1…SN.
 * Claude reads PDFs visually (text and images), so this avoids the 20-attachment limit and
 * keeps the screens in order. Built entirely in the browser; jsPDF loads only when needed.
 */
import type { Screen } from './types'
import { formatTime } from './images'

// Standard PDF fonts only cover Windows-1252. Map the few characters our prompt uses outside it,
// so Claude reads clean text instead of mojibake.
const MAP: Record<string, string> = {
  '\u2192': '->',
  '\u2190': '<-',
  '\u00F7': '/',
  '\u2265': '>=',
  '\u2264': '<=',
  '\u2212': '-',
  '\u202F': ' ',
  '\u2009': ' ',
  '\u2713': 'v',
}
export function pdfSafe(text: string): string {
  return text
    .replace(/[\u2192\u2190\u00F7\u2265\u2264\u2212\u202F\u2009\u2713]/g, (c) => MAP[c] ?? c)
    // eslint-disable-next-line no-control-regex -- tab/newline are intentionally allowed
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u2022\u00D7]/g, '?')
}

export async function buildAuditPack(opts: {
  prompt: string
  screens: Pick<Screen, 'dataUrl' | 'width' | 'height' | 'timestamp'>[]
  productName: string
  onProgress?: (fraction: number) => void
}): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const n = opts.screens.length

  // ---- instruction pages (A4 portrait, real text) ----
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true })
  doc.setProperties({ title: `FirstRun audit pack: ${pdfSafe(opts.productName)}`, creator: 'FirstRun' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 48
  let y = M

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('FirstRun audit pack', M, y + 6)
  y += 26
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10.5)
  const lead = doc.splitTextToSize(
    pdfSafe(
      `Claude: run the activation audit described on these pages, using the ${n} labelled screenshots that follow (S1 to S${n}). ` +
        'Follow the instructions exactly and end your reply with the JSON code block.',
    ),
    W - 2 * M,
  )
  doc.text(lead, M, y)
  y += lead.length * 14 + 10
  doc.setDrawColor(200)
  doc.line(M, y, W - M, y)
  y += 18

  doc.setFontSize(9.5)
  const lh = 12.5
  for (const para of pdfSafe(opts.prompt).split('\n')) {
    const lines: string[] = para.trim() === '' ? [''] : doc.splitTextToSize(para, W - 2 * M)
    for (const line of lines) {
      if (y > H - M) {
        doc.addPage('a4', 'portrait')
        y = M
      }
      doc.text(line, M, y)
      y += lh
    }
  }

  // ---- one screenshot per page, labelled ----
  const MAXW = 760
  const MAXH = 1000
  const PAD = 28
  const HEAD = 34
  for (let i = 0; i < n; i++) {
    const s = opts.screens[i]
    const k = Math.min(MAXW / s.width, MAXH / s.height, 1.2)
    const iw = Math.round(s.width * k)
    const ih = Math.round(s.height * k)
    const pw = iw + PAD * 2
    const ph = ih + PAD * 2 + HEAD
    doc.addPage([pw, ph], pw > ph ? 'landscape' : 'portrait')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.text(`S${i + 1}`, PAD, PAD + 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(110)
    doc.text(
      `Screen ${i + 1} of ${n}${s.timestamp !== undefined ? ` (recording ${formatTime(s.timestamp)})` : ''}`,
      PAD + 34,
      PAD + 13,
    )
    doc.setTextColor(0)
    const fmt = /^data:image\/png/.test(s.dataUrl) ? 'PNG' : 'JPEG'
    doc.addImage(s.dataUrl, fmt, PAD, PAD + HEAD, iw, ih, undefined, 'NONE')
    opts.onProgress?.((i + 1) / n)
    // Let the UI breathe on long packs.
    if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0))
  }

  return doc.output('blob')
}
