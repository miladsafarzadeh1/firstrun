import { useMemo, useState } from 'react'
import type { Audit, AuditContext, Screen } from '../lib/types'
import { buildAuditFromChat, buildClaudePrompt, CLAUDE_NEW_CHAT_URL, CONTINUE_MESSAGE, ImportError, screensZip } from '../lib/claudeChat'
import { buildAuditPack } from '../lib/auditPack'
import { saveAudit } from '../lib/storage'
import { navigate } from '../lib/hooks'
import { slug } from '../lib/export'
import { bucket, track } from '../lib/track'
import { Modal, copyText, toast } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  screens: Screen[]
  context: AuditContext
  parent?: Audit
  /** Original recordings the screens were extracted from. Added to the zip as-is. */
  recordings?: File[]
}

/**
 * "Audit free with your Claude account." Download one PDF (instructions + labelled screens),
 * drop it into a Claude chat, bring the JSON back. Runs on the user's own Claude plan;
 * nothing passes through a FirstRun server. A zip + copied prompt remains as an alternative.
 */
export function ClaudeHandoff({ open, onClose, screens, context, parent, recordings = [] }: Props) {
  const [reply, setReply] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [cutOff, setCutOff] = useState(false)
  const [pending, setPending] = useState<{ audit: Audit; warnings: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState({ zip: false, prompt: false })
  const [zipping, setZipping] = useState<number | null>(null)
  const [packing, setPacking] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const rec = recordings.length
  const recBytes = recordings.reduce((a, f) => a + f.size, 0)

  const prompt = useMemo(
    () => (open ? buildClaudePrompt({ screenCount: screens.length, context, prior: parent, screens, recordingCount: rec }) : ''),
    [open, screens, context, parent, rec],
  )
  const n = screens.length

  const close = () => {
    setReply('')
    setError(null)
    setPending(null)
    onClose()
  }

  async function downloadZip() {
    setZipping(0)
    let blob: Blob
    try {
      blob = await screensZip(screens, recordings, (f) => setZipping(f))
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not build the zip')
      return
    } finally {
      setZipping(null)
    }
    saveBlob(blob, `firstrun-${slug(context.productName || 'audit')}-screens.zip`)
    track('Claude screens downloaded', { screens: bucket(n), withRecording: rec > 0 })
  }

  async function finish(audit: Audit) {
    await saveAudit(audit)
    track('Audit completed', { method: 'claude-chat', screens: bucket(n), version: audit.version > 1 ? 'v2+' : 'v1' })
    toast('Report built from your Claude chat')
    close()
    navigate(`/audit/${audit.id}`)
  }

  async function importReply() {
    setError(null)
    setBusy(true)
    try {
      const out = buildAuditFromChat({ text: reply, screens, context, parent })
      if (out.warnings.length) setPending(out)
      else await finish(out.audit)
    } catch (e) {
      const reason = e instanceof ImportError ? e.kind : 'other'
      track('Claude import failed', { reason })
      setCutOff(e instanceof ImportError && e.kind === 'cut-off')
      setError(e instanceof Error ? e.message : 'Could not read that reply.')
    } finally {
      setBusy(false)
    }
  }

  async function downloadPack() {
    setPacking(0)
    try {
      const pdfPrompt = buildClaudePrompt({ screenCount: n, context, prior: parent, screens, mode: 'pdf' })
      const blob = await buildAuditPack({ prompt: pdfPrompt, screens, productName: context.productName || 'Untitled', onProgress: setPacking })
      saveBlob(blob, `firstrun-${slug(context.productName || 'audit')}-audit-pack.pdf`)
      setDone((d) => ({ ...d, zip: true }))
      track('Claude pack downloaded', { screens: bucket(n), withPrior: !!parent })
    } catch (e) {
      toast(e instanceof Error ? `Could not build the PDF: ${e.message}` : 'Could not build the PDF')
    } finally {
      setPacking(null)
    }
  }

  async function readResultFile(file?: File | null) {
    if (!file) return
    if (file.size > 5_000_000) {
      setError('That file is too large to be a FirstRun result.')
      return
    }
    setReply(await file.text())
    setError(null)
    setPending(null)
  }

  return (
    <Modal open={open} onClose={close} label="Audit free with your Claude account" className="modal-roomy">
      <div className="handoff">
        <header className="modal-head">
          <h3>Audit free with your Claude account</h3>
          <p className="muted">
            Runs on your own Claude plan, with no API key. You drop one file into a Claude chat and bring the result back here for the full
            report: friction map, experiments, version compare and funnel check. Your screens go to Claude under your own account. Nothing
            passes through FirstRun.
          </p>
        </header>

        <ol className="handoff-steps">
          <li className={done.zip ? 'is-done' : ''}>
            <div>
              <h4>Download your audit pack</h4>
              <p className="small muted">
                One PDF with the instructions and your {n} screens, labelled S1 to S{n}.
              </p>
            </div>
            <button className="btn btn-sm btn-primary" onClick={downloadPack} disabled={!n || packing !== null}>
              {packing !== null ? `Building PDF… ${Math.round(packing * 100)}%` : 'Download audit pack (.pdf)'}
            </button>
          </li>

          <li className={done.prompt ? 'is-done' : ''}>
            <div>
              <h4>Drop it into a new Claude chat and send</h4>
              <p className="small muted">
                Drag the PDF into the chat. If Claude needs a message, type <b>Run this audit</b>. Claude takes a minute or two and ends with
                a JSON block.
              </p>
            </div>
            <a
              className="btn btn-sm"
              href={CLAUDE_NEW_CHAT_URL}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                setDone((d) => ({ ...d, prompt: true }))
                track('Claude opened')
              }}
            >
              Open Claude ↗
            </a>
          </li>

          <li>
            <div style={{ width: '100%' }}>
              <h4>Bring the result back</h4>
              <p className="small muted">Click Copy on Claude's JSON block and paste it here. The whole reply works too, or drop a .json file.</p>
              <textarea
                className={`textarea mono ${dragOver ? 'is-drop' : ''}`}
                style={{ marginTop: 12, minHeight: 150 }}
                value={reply}
                onChange={(e) => {
                  setReply(e.target.value)
                  setError(null)
                  setPending(null)
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('Files')) {
                    e.preventDefault()
                    setDragOver(true)
                  }
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  if (!e.dataTransfer.files.length) return
                  e.preventDefault()
                  setDragOver(false)
                  readResultFile(e.dataTransfer.files[0])
                }}
                placeholder={'Paste the JSON here, or drop firstrun-result.json\n\n{ "firstrun": 1, "steps": [ … ] }'}
                aria-label="Claude's result"
              />
              <label className="small file-pick">
                <input
                  type="file"
                  className="visually-hidden"
                  accept=".json,.txt,.md,application/json,text/plain"
                  onChange={(e) => {
                    readResultFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <span className="linklike">Choose a .json file instead</span>
              </label>
            </div>
          </li>
        </ol>

        <details className="handoff-more">
          <summary className="small">Prefer attaching images one by one?</summary>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn btn-sm" onClick={downloadZip} disabled={!n || zipping !== null}>
              {zipping !== null ? `Preparing zip… ${Math.round(zipping * 100)}%` : `Download screens${rec ? ' and recording' : ''} (.zip)`}
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                copyText(prompt, 'Prompt copied')
                track('Claude prompt copied', { screens: bucket(n), withPrior: !!parent })
              }}
            >
              Copy prompt
            </button>
          </div>
          <p className="tiny muted" style={{ marginTop: 10 }}>
            Unzip and attach the screens in order, S1 to S{n}, then paste the prompt. Claude chats take up to 20 files, so the PDF is easier
            for long flows.{rec > 0 ? ` The recording (${formatBytes(recBytes)}) is in the zip for your records; Claude chats don't read video.` : ''}
          </p>
          <details className="prompt-preview">
            <summary className="small">See the prompt</summary>
            <pre>{prompt}</pre>
          </details>
        </details>

        {error && (
          <div className="callout callout-error small handoff-msg" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
            <span>{error}</span>
            {cutOff && (
              <span>
                <button className="btn btn-sm" onClick={() => copyText(CONTINUE_MESSAGE, 'Message copied')}>
                  Copy the "send the full JSON" message
                </button>
              </span>
            )}
          </div>
        )}

        {pending ? (
          <div className="callout callout-warn small stack handoff-msg" style={{ ['--gap' as string]: '10px' }}>
            <b>FirstRun read the result, with {pending.warnings.length === 1 ? 'one thing' : 'a few things'} to check:</b>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {pending.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-sm btn-primary" onClick={() => finish(pending.audit)}>
                Open the report anyway
              </button>
              <button className="btn btn-sm btn-ghost" onClick={() => setPending(null)}>
                Fix the result first
              </button>
            </div>
          </div>
        ) : (
          <div className="spread modal-foot">
            <span className="small muted">Uses your Claude plan's usage. The report is saved in this browser.</span>
            <button className="btn btn-primary" disabled={!reply.trim() || busy} onClick={importReply}>
              Build my report
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function formatBytes(b: number) {
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`
  if (b < 1024 * 1024 * 1024) return `${Math.round(b / (1024 * 1024))} MB`
  return `${(b / (1024 * 1024 * 1024)).toFixed(1)} GB`
}
