export interface ModelOption {
  id: string
  label: string
  note: string
  inputPerMTok: number // USD
  outputPerMTok: number // USD
}

// Prices as listed on platform.claude.com/docs/en/models/overview (Dec 2026).
// Shown to users as estimates only.
export const MODELS: ModelOption[] = [
  {
    id: 'claude-sonnet-5-5',
    label: 'Claude Sonnet 5.5',
    note: 'Recommended — best balance of depth and cost',
    inputPerMTok: 2,
    outputPerMTok: 10,
  },
  {
    id: 'claude-opus-5-5',
    label: 'Claude Opus 5.5',
    note: 'Deepest analysis, about 2× the cost',
    inputPerMTok: 4,
    outputPerMTok: 20,
  },
  {
    id: 'claude-haiku-5-5',
    label: 'Claude Haiku 5.5',
    note: 'Fastest and cheapest, shallower findings',
    // Docs list Haiku 5.5 as "from $0.10 / $0.50"; we estimate conservatively.
    inputPerMTok: 1,
    outputPerMTok: 5,
  },
]

export const DEFAULT_MODEL = MODELS[0].id

const KEY_STORAGE = 'firstrun.apiKey'
const KEY_REMEMBER = 'firstrun.rememberKey'
const MODEL_STORAGE = 'firstrun.model'
const CUSTOM_MODEL_STORAGE = 'firstrun.customModel'

function safeGet(store: Storage, k: string): string | null {
  try {
    return store.getItem(k)
  } catch {
    return null
  }
}
function safeSet(store: Storage, k: string, v: string | null) {
  try {
    if (v === null) store.removeItem(k)
    else store.setItem(k, v)
  } catch {
    /* storage unavailable */
  }
}

export function getApiKey(): string {
  return safeGet(sessionStorage, KEY_STORAGE) || safeGet(localStorage, KEY_STORAGE) || ''
}

export function getRememberKey(): boolean {
  return safeGet(localStorage, KEY_REMEMBER) === '1'
}

export function setApiKey(key: string, remember: boolean) {
  const trimmed = key.trim()
  safeSet(localStorage, KEY_REMEMBER, remember ? '1' : '0')
  if (remember) {
    safeSet(localStorage, KEY_STORAGE, trimmed || null)
    safeSet(sessionStorage, KEY_STORAGE, null)
  } else {
    safeSet(sessionStorage, KEY_STORAGE, trimmed || null)
    safeSet(localStorage, KEY_STORAGE, null)
  }
  emit()
}

export function clearApiKey() {
  safeSet(localStorage, KEY_STORAGE, null)
  safeSet(sessionStorage, KEY_STORAGE, null)
  emit()
}

export function getModel(): string {
  const custom = safeGet(localStorage, CUSTOM_MODEL_STORAGE)
  if (custom) return custom
  return safeGet(localStorage, MODEL_STORAGE) || DEFAULT_MODEL
}

export function setModel(id: string, custom = false) {
  if (custom) {
    safeSet(localStorage, CUSTOM_MODEL_STORAGE, id.trim() || null)
  } else {
    safeSet(localStorage, CUSTOM_MODEL_STORAGE, null)
    safeSet(localStorage, MODEL_STORAGE, id)
  }
  emit()
}

export function getCustomModel(): string {
  return safeGet(localStorage, CUSTOM_MODEL_STORAGE) || ''
}

export function modelInfo(id: string): ModelOption {
  return (
    MODELS.find((m) => m.id === id) || {
      id,
      label: id,
      note: 'Custom model ID',
      inputPerMTok: MODELS[0].inputPerMTok,
      outputPerMTok: MODELS[0].outputPerMTok,
    }
  )
}

export function maskKey(key: string) {
  if (!key) return ''
  if (key.length < 16) return '••••'
  return `${key.slice(0, 10)}…${key.slice(-4)}`
}

/** Mock mode lets you demo/test the full flow without an API key: add ?mock=1 to the URL. */
export function isMockMode(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get('mock') === '1') {
      sessionStorage.setItem('firstrun.mock', '1')
    }
    return sessionStorage.getItem('firstrun.mock') === '1'
  } catch {
    return false
  }
}

type Listener = () => void
const listeners = new Set<Listener>()
export function onSettingsChange(fn: Listener) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function emit() {
  listeners.forEach((l) => l())
}
