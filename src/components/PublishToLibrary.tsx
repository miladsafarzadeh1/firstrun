import { useState } from 'react'
import type { Audit } from '../lib/types'
import { buildLibraryFile, LIBRARY_UPLOAD_URL } from '../lib/library'
import { download, slug as toSlug } from '../lib/export'
import { track } from '../lib/track'
import { Modal, toast } from './ui'

/**
 * Publishing is a file, not an upload: FirstRun has no server. The person downloads a cleaned copy
 * (smaller screenshots, no funnel numbers, no feedback) and opens a pull request or emails it.
 */
export function PublishToLibrary({ audit, open, onClose }: { audit: Audit; open: boolean; onClose: () => void }) {
  const [author, setAuthor] = useState('')
  const [authorUrl, setAuthorUrl] = useState('')
  const [productUrl, setProductUrl] = useState('')
  const [allowed, setAllowed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const name = audit.context.productName.replace(/\(sample\)/i, '').trim()
  const slug = `${toSlug(name)}-v${audit.version}`

  async function make() {
    setBusy(true)
    try {
      const file = await buildLibraryFile(audit, {
        slug,
        author: author.trim() || undefined,
        authorUrl: /^https?:\/\//.test(authorUrl.trim()) ? authorUrl.trim() : undefined,
        productUrl: /^https?:\/\//.test(productUrl.trim()) ? productUrl.trim() : undefined,
      })
      const json = JSON.stringify(file)
      download(`${slug}.json`, json, 'application/json')
      track('Report exported', { format: 'library' })
      setDone(`${slug}.json`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not build the file')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} label="Publish to the library" className="modal-roomy">
      <header className="modal-head" style={{ marginBottom: 20 }}>
        <h3>Publish to the Activation Index</h3>
        <p className="muted">
          A public library of real onboarding audits. Your report and screenshots become public; your funnel numbers, feedback and version history stay
          here.
        </p>
      </header>

      {!done ? (
        <div className="stack" style={{ ['--gap' as string]: '14px' }}>
          <div className="grid-2">
            <label className="field">
              <span className="label">Your name <span className="opt">optional</span></span>
              <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Shown as the author" />
            </label>
            <label className="field">
              <span className="label">Your link <span className="opt">optional</span></span>
              <input className="input" value={authorUrl} onChange={(e) => setAuthorUrl(e.target.value)} placeholder="https://" inputMode="url" />
            </label>
          </div>
          <label className="field">
            <span className="label">Product website <span className="opt">optional</span></span>
            <input className="input" value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="https://" inputMode="url" />
          </label>
          <label className="check">
            <input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} />
            <span className="small">
              These screens are from a public signup flow, contain no personal or customer data, and I'm allowed to share them.
            </span>
          </label>
          <div className="spread modal-foot">
            <span className="small muted">{audit.screens.length} screens, shrunk for the web.</span>
            <button className="btn btn-primary" disabled={!allowed || busy} onClick={make}>
              {busy ? 'Preparing…' : 'Download the library file'}
            </button>
          </div>
        </div>
      ) : (
        <div className="stack" style={{ ['--gap' as string]: '14px' }}>
          <p>
            Downloaded <code>{done}</code>. Send it in either way:
          </p>
          <ol className="stack small" style={{ ['--gap' as string]: '8px', paddingLeft: 20 }}>
            <li>
              <a href={LIBRARY_UPLOAD_URL} target="_blank" rel="noreferrer">
                Upload it on GitHub ↗
              </a>{' '}
              <span className="muted">GitHub forks the repo and opens a pull request for you.</span>
            </li>
            <li>
              Not on GitHub? Send it to Milad through{' '}
              <a href="https://milaad.net" target="_blank" rel="noreferrer">
                milaad.net
              </a>
              .
            </li>
          </ol>
          <p className="small muted">It goes live on the next deploy after a quick review.</p>
          <div className="spread modal-foot">
            <span />
            <button className="btn" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
