import { useState } from 'react'
import { track } from '../lib/track'
import { getApiKey, getModel, getRememberKey, setApiKey, clearApiKey, maskKey } from '../lib/settings'
import { testKey } from '../lib/anthropic'
import { Spinner, toast } from './ui'

export function ApiKeyForm({ onSaved, compact }: { onSaved?: () => void; compact?: boolean }) {
  const existing = getApiKey()
  const [key, setKey] = useState('')
  const [remember, setRemember] = useState(existing ? getRememberKey() : true)
  const [state, setState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle')
  const [msg, setMsg] = useState('')
  const [credit, setCredit] = useState(false)

  async function save() {
    const k = key.trim()
    if (!k) return
    if (!k.startsWith('sk-ant-')) {
      setState('error')
      setMsg('Anthropic API keys start with "sk-ant-". Check that you copied the whole key.')
      return
    }
    setState('testing')
    setMsg('')
    const res = await testKey(k, getModel())
    if (res.ok) {
      setApiKey(k, remember)
      track('API key saved', { remember: remember ? 'yes' : 'no' })
      setKey('')
      setState('ok')
      toast('API key saved')
      onSaved?.()
    } else {
      setState('error')
      setMsg(res.message)
      setCredit(res.kind === 'credit')
    }
  }

  return (
    <div className="stack">
      {existing && (
        <div className="callout row" style={{ justifyContent: 'space-between' }}>
          <span className="row" style={{ gap: 8 }}>
            <span className="dot on" /> Key saved: <code>{maskKey(existing)}</code>
            <span className="small muted">{getRememberKey() ? 'Remembered on this device' : 'Cleared when you close this tab'}</span>
          </span>
          <button
            className="btn btn-sm btn-danger"
            onClick={() => {
              clearApiKey()
              toast('API key removed')
            }}
          >
            Remove key
          </button>
        </div>
      )}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label className="field">
          <span className="label">{existing ? 'Replace key' : 'Anthropic API key'}</span>
          <input
            className="input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            value={key}
            onChange={(e) => {
              setKey(e.target.value)
              setState('idle')
              setCredit(false)
            }}
          />
          {!compact && (
            <span className="hint">
              Create one at{' '}
              <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">
                platform.claude.com
              </a>
              . We check it with a tiny test call, then store it only in this browser.
              <span style={{ display: 'block', marginTop: 6 }}>
                Tip: make the key in its own{' '}
                <a href="https://platform.claude.com/settings/workspaces" target="_blank" rel="noreferrer">
                  workspace
                </a>{' '}
                with a low monthly spend limit, so FirstRun can never spend more than you planned.
              </span>
            </span>
          )}
        </label>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>
            Remember on this device
            <span className="small muted" style={{ display: 'block' }}>
              Turn off on shared computers. The key is then cleared when you close the tab.
            </span>
          </span>
        </label>
        {state === 'error' &&
          (credit ? (
            <div className="callout callout-error small stack" style={{ ['--gap' as string]: '8px' }}>
              <b>Anthropic says this key's organization has no API credits.</b>
              <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
                <li>
                  Check the balance is in the{' '}
                  <a href="https://platform.claude.com/settings/billing" target="_blank" rel="noreferrer">
                    Claude Console billing page
                  </a>
                  . A Claude Pro or Max plan, or usage credits in the Claude app, don't pay for the API.
                </li>
                <li>
                  Create the key in the <b>same Console organization</b> that has the credits. If you have more than one, switch organizations
                  first, then make a new key.
                </li>
                <li>If you just bought credits, wait a few minutes and try again. If the balance shows and this keeps failing, contact Anthropic support.</li>
              </ol>
              <span>
                No luck yet? You can <a href="#/new">run the audit in your own Claude chat</a> without a key.
              </span>
            </div>
          ) : (
            <div className="callout callout-error small">{msg}</div>
          ))}
        <div className="row">
          <button className="btn btn-primary" type="submit" disabled={!key.trim() || state === 'testing'}>
            {state === 'testing' ? (
              <>
                <Spinner /> Checking key
              </>
            ) : (
              'Save and check key'
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
