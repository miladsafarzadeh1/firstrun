import { useEffect, useState } from 'react'
import { ApiKeyForm } from '../components/ApiKeyForm'
import { MODELS, getCustomModel, setModel } from '../lib/settings'
import { useSettings } from '../lib/hooks'
import { deleteAllAudits, storageEstimate } from '../lib/storage'
import { toast } from '../components/ui'

export function Settings() {
  const { model } = useSettings()
  const [custom, setCustom] = useState(getCustomModel())
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null)
  const isCustom = !MODELS.some((m) => m.id === model)

  useEffect(() => {
    storageEstimate().then(setUsage)
  }, [])

  return (
    <div className="page narrow">
      <div className="page-head">
        <h2>Settings</h2>
        <p className="muted">Everything here is stored in this browser only.</p>
      </div>

      <section className="panel stack">
        <h3>Anthropic API key</h3>
        <p className="small muted">
          FirstRun sends your screenshots from this browser straight to Anthropic's API with your key. You are billed by Anthropic for what
          you use. FirstRun never sees your key or your screens.
        </p>
        <ApiKeyForm />
      </section>

      <section className="panel stack" style={{ marginTop: 20 }}>
        <h3>Model</h3>
        <div className="stack" style={{ ['--gap' as string]: '10px' }}>
          {MODELS.map((m) => (
            <label key={m.id} className="check" style={{ padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 10 }}>
              <input type="radio" name="model" checked={model === m.id} onChange={() => setModel(m.id)} />
              <span>
                <b>{m.label}</b>
                <span className="small muted" style={{ display: 'block' }}>
                  {m.note}. About ${m.inputPerMTok} per million input tokens and ${m.outputPerMTok} per million output tokens.
                </span>
              </span>
            </label>
          ))}
          <label className="check" style={{ padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 10 }}>
            <input type="radio" name="model" checked={isCustom} onChange={() => custom && setModel(custom, true)} />
            <span style={{ flex: 1 }}>
              <b>Another model ID</b>
              <span className="small muted" style={{ display: 'block', marginBottom: 8 }}>
                For newer models. It must support images and tool use.
              </span>
              <span className="row" style={{ gap: 8 }}>
                <input className="input input-sm" style={{ flex: 1 }} placeholder="claude-…" value={custom} onChange={(e) => setCustom(e.target.value)} />
                <button
                  className="btn btn-sm"
                  disabled={!custom.trim()}
                  onClick={() => {
                    setModel(custom.trim(), true)
                    toast('Model updated')
                  }}
                >
                  Use this model
                </button>
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className="panel stack" style={{ marginTop: 20 }}>
        <h3>Your data</h3>
        <p className="small muted">
          Audits, including your screenshots, are saved in this browser's storage.
          {usage && ` FirstRun is using about ${(usage.usage / 1e6).toFixed(1)} MB.`} Clearing your browser data deletes them, so export
          reports you want to keep.
        </p>
        <div className="row">
          <button
            className="btn btn-danger"
            onClick={async () => {
              if (confirm('Delete every audit saved in this browser? This cannot be undone.')) {
                await deleteAllAudits()
                toast('All audits deleted')
                storageEstimate().then(setUsage)
              }
            }}
          >
            Delete all audits
          </button>
        </div>
      </section>

      <section className="panel stack" style={{ marginTop: 20 }}>
        <h3>No API key?</h3>
        <p className="small muted">
          You can run the same audit in your own Claude chat. Upload your screens on New audit and choose "Run it in Claude instead":
          FirstRun gives you the numbered screens and a prompt with the full framework, and you paste Claude's reply back to get the
          complete report.
        </p>
        <div className="row">
          <a className="btn" href="#/new">
            Start an audit
          </a>
        </div>
      </section>
    </div>
  )
}
