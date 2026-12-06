import { useMemo, useState } from 'react'
import type { Audit } from '../lib/types'
import {
  applyChatUpdate,
  buildClaudePrompt,
  buildFollowUpMessage,
  CLAUDE_NEW_CHAT_URL,
  CONTINUE_MESSAGE,
  ImportError,
  type FollowUpKind,
} from '../lib/claudeChat'
import { buildAuditPack } from '../lib/auditPack'
import { getAudit, saveAudit } from '../lib/storage'
import { slug } from '../lib/export'
import { track } from '../lib/track'
import { Modal, copyText, toast } from './ui'

const COPY: Record<FollowUpKind, { title: string; intro: string; button: string }> = {
  rescore: {
    title: 'Re-score with your corrected map',
    intro:
      'Claude re-runs the audit on the map you checked. Paste this message into the same Claude chat where you ran the audit, then bring the new result back.',
    button: 'Update the report',
  },
  feedback: {
    title: 'Re-evaluate with your feedback',
    intro:
      'Claude reconsiders the findings you disputed, using your reasons. Paste this message into the same Claude chat where you ran the audit, then bring the new result back.',
    button: 'Update the report',
  },
}

/**
 * The no-key version of "run it again": a follow-up message for the same Claude chat,
 * and a paste box that updates the existing audit in place.
 */
export function ClaudeFollowUp({ audit, kind, open, onClose, onDone }: { audit: Audit; kind: FollowUpKind; open: boolean; onClose: () => void; onDone?: () => void }) {
  const [reply, setReply] = useState('')
  const [error, setError] = useState<{ message: string; cutOff: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [packing, setPacking] = useState(false)
  const message = useMemo(() => (open ? buildFollowUpMessage(audit, kind) : ''), [open, audit, kind])
  const t = COPY[kind]

  async function freshPack() {
    setPacking(true)
    try {
      const prior = audit.parentId ? await getAudit(audit.parentId) : undefined
      const base = buildClaudePrompt({ screenCount: audit.screens.length, context: audit.context, prior, screens: audit.screens, mode: 'pdf' })
      const prompt = `${base}\n\nCONFIRMED BY ME BEFORE YOU START (apply it):\n${message}`
      const blob = await buildAuditPack({ prompt, screens: audit.screens, productName: audit.context.productName })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `firstrun-${slug(audit.context.productName)}-v${audit.version}-follow-up-pack.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      toast(e instanceof Error ? `Could not build the PDF: ${e.message}` : 'Could not build the PDF')
    } finally {
      setPacking(false)
    }
  }

  async function apply() {
    setError(null)
    setBusy(true)
    try {
      const parent = audit.parentId ? await getAudit(audit.parentId) : undefined
      const out = applyChatUpdate({ text: reply, audit, parent, kind })
      await saveAudit(out.audit)
      track('Audit updated', { kind })
      toast(out.warnings.length ? `Report updated. ${out.warnings[0]}` : 'Report updated')
      setReply('')
      onClose()
      onDone?.()
    } catch (e) {
      const cutOff = e instanceof ImportError && e.kind === 'cut-off'
      track('Claude import failed', { reason: cutOff ? 'cut-off' : 'other', where: 'follow-up' })
      setError({ message: e instanceof Error ? e.message : 'Could not read that reply.', cutOff })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} label={t.title} className="modal-roomy">
      <div className="handoff">
        <header className="modal-head">
          <h3>{t.title}</h3>
          <p className="muted">{t.intro}</p>
        </header>

        <ol className="handoff-steps">
          <li>
            <div style={{ minWidth: 0 }}>
              <h4>Copy the follow-up message</h4>
              <p className="small muted">Paste it into the same chat. Claude still has your screens there.</p>
              <details className="prompt-preview">
                <summary className="small">See the message</summary>
                <pre>{message}</pre>
              </details>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => {
                  copyText(message, 'Message copied')
                  track('Claude follow-up copied', { kind })
                }}
              >
                Copy message
              </button>
            </div>
          </li>
          <li>
            <div style={{ width: '100%' }}>
              <h4>Bring the new result back</h4>
              <p className="small muted">Click Copy on Claude's new JSON block and paste it here.</p>
              <textarea
                className="textarea mono"
                style={{ marginTop: 12, minHeight: 140 }}
                value={reply}
                onChange={(e) => {
                  setReply(e.target.value)
                  setError(null)
                }}
                placeholder={'{ "firstrun": 1, … }'}
                aria-label="Claude's updated result"
              />
            </div>
          </li>
        </ol>

        <p className="small muted" style={{ marginTop: 14 }}>
          Closed that chat?{' '}
          <button className="linklike" onClick={freshPack} disabled={packing}>
            {packing ? 'Building the PDF…' : 'Download a fresh audit pack with your changes'}
          </button>{' '}
          and drop it into a{' '}
          <a href={CLAUDE_NEW_CHAT_URL} target="_blank" rel="noreferrer">
            new chat
          </a>
          .
        </p>

        {error && (
          <div className="callout callout-error small handoff-msg" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
            <span>{error.message}</span>
            {error.cutOff && (
              <span>
                <button className="btn btn-sm" onClick={() => copyText(CONTINUE_MESSAGE, 'Message copied')}>
                  Copy the "send the full JSON" message
                </button>
              </span>
            )}
          </div>
        )}

        <div className="spread modal-foot">
          <span className="small muted">The report updates in place. Your funnel numbers stay.</span>
          <button className="btn btn-primary" disabled={!reply.trim() || busy} onClick={apply}>
            {t.button}
          </button>
        </div>
      </div>
    </Modal>
  )
}
