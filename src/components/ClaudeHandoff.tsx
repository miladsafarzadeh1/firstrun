import { useMemo, useState } from 'react'
import type { Audit, AuditContext, Screen } from '../lib/types'
import { buildAuditFromChat, buildClaudePrompt, CLAUDE_NEW_CHAT_URL, ImportError, screensZip } from '../lib/claudeChat'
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
 * "No key? Run it in Claude." Three steps: download numbered screens, copy the prompt
 * into a Claude chat, paste the reply back. Nothing passes through a FirstRun server.
 */
export function ClaudeHandoff({ open, onClose, screens, context, parent, recordings = [] }: Props) {
  const [reply, setReply] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ audit: Audit; warnings: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState({ zip: false, prompt: false })
  const [zipping, setZipping] = useState<number | null>(null)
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
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `firstrun-${slug(context.productName)}-screens.zip`
    document.body.appendChild(a)
    a.click()
    a.remove()
    // Large recordings take a moment to hand over to the download; keep the URL alive.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    setDone((d) => ({ ...d, zip: true }))
    track('Claude screens downloaded', { screens: bucket(n), withRecording: rec > 0 })
  }

  async function finish(audit: Audit) {
    await saveAudit(audit)
    track('Claude result imported', { screens: bucket(n), version: audit.version > 1 ? 'v2+' : 'v1' })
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
      const reason = e instanceof ImportError ? 'parse' : 'other'
      track('Claude import failed', { reason })
      setError(e instanceof Error ? e.message : 'Could not read that reply.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={close} label="Run this audit in Claude" className="modal-roomy">
      <div className="handoff">
        <header className="modal-head">
          <h3>Run this audit in Claude</h3>
          <p className="muted">
            No API key needed. You run the FirstRun framework in your own Claude chat, then paste the result back here to get the full
            report: friction map, experiments, version compare and funnel overlay. Your screens go to Claude under your own account, the
            same as any chat. Nothing passes through FirstRun.
          </p>
        </header>

        <ol className="handoff-steps">
          <li className={done.zip ? 'is-done' : ''}>
            <div>
              <h4>
                Download your {n} screens{rec ? (rec > 1 ? ` and ${rec} recordings` : ' and the recording') : ''}, numbered
              </h4>
              <p className="small muted">
                Unzip and attach the screens to a new chat in order, S1 to S{n}. If Claude won't take them all in one message, send them
                across two messages before the prompt.
                {rec > 0 && (
                  <>
                    {' '}
                    The recording{rec > 1 ? 's are' : ' is'} in the zip too ({formatBytes(recBytes)}). Attach {rec > 1 ? 'them' : 'it'} as
                    well if your chat accepts video; the screens alone are enough for the audit.
                  </>
                )}
              </p>
            </div>
            <button className="btn btn-sm" onClick={downloadZip} disabled={!n || zipping !== null}>
              {zipping !== null ? `Preparing zip… ${Math.round(zipping * 100)}%` : 'Download (.zip)'}
            </button>
          </li>

          <li className={done.prompt ? 'is-done' : ''}>
            <div>
              <h4>Copy the prompt and open Claude</h4>
              <p className="small muted">Paste it in the same message as the screens.</p>
              <details className="prompt-preview">
                <summary className="small">See the prompt</summary>
                <pre>{prompt}</pre>
              </details>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => {
                  copyText(prompt, 'Prompt copied')
                  setDone((d) => ({ ...d, prompt: true }))
                  track('Claude prompt copied', { screens: bucket(n), withPrior: !!parent })
                }}
              >
                Copy prompt
              </button>
              <a className="btn btn-sm" href={CLAUDE_NEW_CHAT_URL} target="_blank" rel="noreferrer" onClick={() => track('Claude opened')}>
                Open Claude ↗
              </a>
            </div>
          </li>

          <li>
            <div style={{ width: '100%' }}>
              <h4>Paste Claude's reply</h4>
              <p className="small muted">The whole reply is fine. FirstRun reads the JSON block at the end.</p>
              <textarea
                className="textarea mono"
                style={{ marginTop: 12, minHeight: 150 }}
                value={reply}
                onChange={(e) => {
                  setReply(e.target.value)
                  setError(null)
                  setPending(null)
                }}
                placeholder={'…Claude\'s summary…\n\n```json\n{ "firstrun": 1, "steps": [ … ] }\n```'}
                aria-label="Claude's reply"
              />
            </div>
          </li>
        </ol>

        {error && <div className="callout callout-error small handoff-msg">{error}</div>}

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
                Fix the reply first
              </button>
            </div>
          </div>
        ) : (
          <div className="spread modal-foot">
            <span className="small muted">The report is saved in this browser, like every FirstRun audit.</span>
            <button className="btn btn-primary" disabled={!reply.trim() || busy} onClick={importReply}>
              Build my report
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function formatBytes(b: number) {
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`
  if (b < 1024 * 1024 * 1024) return `${Math.round(b / (1024 * 1024))} MB`
  return `${(b / (1024 * 1024 * 1024)).toFixed(1)} GB`
}
