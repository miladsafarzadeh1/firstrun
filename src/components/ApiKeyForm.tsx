import { useState } from 'react'
import { getApiKey, getModel, getRememberKey, setApiKey, clearApiKey, maskKey } from '../lib/settings'
import { testKey } from '../lib/anthropic'
import { Spinner, toast } from './ui'

export function ApiKeyForm({ onSaved, compact }: { onSaved?: () => void; compact?: boolean }) {
  const existing = getApiKey()
  const [key, setKey] = useState('')
  const [remember, setRemember] = useState(existing ? getRememberKey() : true)
  const [state, setState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle')
  const [msg, setMsg] = useState('')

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
      setKey('')
      setState('ok')
      toast('API key saved')
      onSaved?.()
    } else {
      setState('error')
      setMsg(res.message)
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
            }}
          />
          {!compact && (
            <span className="hint">
              Create one at{' '}
              <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
                console.anthropic.com
              </a>
              . We check it with a tiny test call, then store it only in this browser.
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
        {state === 'error' && <div className="callout callout-error small">{msg}</div>}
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
