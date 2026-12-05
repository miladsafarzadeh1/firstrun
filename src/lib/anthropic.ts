import type { Usage } from './types'

const API_URL = 'https://api.anthropic.com/v1/messages'
const API_VERSION = '2023-06-01'

export type ContentBlock =
  | { type: 'text'; text: string }
  | {
      type: 'image'
      source: { type: 'base64'; media_type: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }
    }

export interface ToolDef {
  name: string
  description: string
  input_schema: Record<string, unknown>
}

export class ApiError extends Error {
  status: number
  kind: 'auth' | 'billing' | 'rate_limit' | 'overloaded' | 'bad_request' | 'network' | 'truncated' | 'format' | 'aborted' | 'other'
  constructor(message: string, status: number, kind: ApiError['kind']) {
    super(message)
    this.status = status
    this.kind = kind
  }
}

interface CallOptions {
  apiKey: string
  model: string
  system: string
  content: ContentBlock[]
  tool: ToolDef
  maxTokens: number
  signal?: AbortSignal
  onRetry?: (attempt: number, waitMs: number, reason: string) => void
}

export async function callTool<T>(opts: CallOptions): Promise<{ input: T; usage: Usage }> {
  const body = {
    model: opts.model,
    max_tokens: opts.maxTokens,
    system: opts.system,
    tools: [opts.tool],
    tool_choice: { type: 'tool', name: opts.tool.name },
    messages: [{ role: 'user', content: opts.content }],
  }

  const maxAttempts = 4
  for (let attempt = 1; ; attempt++) {
    let res: Response
    try {
      res = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': opts.apiKey,
          'anthropic-version': API_VERSION,
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify(body),
        signal: opts.signal,
      })
    } catch (e) {
      if (opts.signal?.aborted) throw new ApiError('Audit cancelled.', 0, 'aborted')
      if (attempt < maxAttempts) {
        const wait = backoff(attempt)
        opts.onRetry?.(attempt, wait, 'Network hiccup')
        await sleep(wait, opts.signal)
        continue
      }
      throw new ApiError(
        'Could not reach the Claude API. Check your connection (and VPN, if you use one) and try again.',
        0,
        'network',
      )
    }

    if (res.ok) {
      const data = await res.json()
      const usage: Usage = {
        inputTokens: data?.usage?.input_tokens ?? 0,
        outputTokens: data?.usage?.output_tokens ?? 0,
      }
      if (data?.stop_reason === 'max_tokens') {
        throw new ApiError(
          'The analysis was cut off because it ran too long. Try fewer screens, or switch to a model with more output room.',
          200,
          'truncated',
        )
      }
      const block = (data?.content || []).find((b: { type: string }) => b.type === 'tool_use')
      if (!block || typeof block.input !== 'object') {
        throw new ApiError('Claude returned an unexpected format. Please run it again.', 200, 'format')
      }
      return { input: block.input as T, usage }
    }

    const errText = await safeErrorMessage(res)
    const retryable = res.status === 429 || res.status === 529 || res.status >= 500
    if (retryable && attempt < maxAttempts) {
      const retryAfter = Number(res.headers.get('retry-after'))
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoff(attempt)
      opts.onRetry?.(attempt, wait, res.status === 429 ? 'Rate limited' : 'Claude is busy')
      await sleep(wait, opts.signal)
      continue
    }

    if (res.status === 401 || res.status === 403) {
      throw new ApiError(
        `Your API key was rejected (${res.status}). Check it in Settings. ${errText}`.trim(),
        res.status,
        'auth',
      )
    }
    if (res.status === 429) {
      throw new ApiError(`Rate limit reached. Wait a minute and try again. ${errText}`.trim(), 429, 'rate_limit')
    }
    if (res.status === 529) {
      throw new ApiError('Claude is overloaded right now. Try again in a few minutes.', 529, 'overloaded')
    }
    if (isCreditError(res.status, errText)) {
      throw new ApiError(CREDIT_HELP, 400, 'billing')
    }
    if (res.status === 400 || res.status === 404 || res.status === 413) {
      throw new ApiError(`Request rejected: ${errText || res.statusText}`, res.status, 'bad_request')
    }
    throw new ApiError(`Claude API error ${res.status}: ${errText || res.statusText}`, res.status, 'other')
  }
}

/** Cheap call to verify a key + model pair. */
export async function testKey(
  apiKey: string,
  model: string,
): Promise<{ ok: true } | { ok: false; message: string; kind?: 'credit' }> {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': API_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 5,
        messages: [{ role: 'user', content: 'Reply with OK.' }],
      }),
    })
    if (res.ok) return { ok: true }
    const msg = await safeErrorMessage(res)
    if (res.status === 401) return { ok: false, message: 'Key rejected. Double-check that you copied the whole key.' }
    if (isCreditError(res.status, msg)) return { ok: false, message: CREDIT_HELP, kind: 'credit' }
    if (res.status === 404) return { ok: false, message: `Model not found: ${model}. ${msg}` }
    return { ok: false, message: `Error ${res.status}: ${msg}` }
  } catch {
    return { ok: false, message: 'Could not reach the Claude API. Check your connection.' }
  }
}

/** Anthropic returns 400 (not 402) when the key's Console organization has no prepaid API credits. */
export function isCreditError(status: number, message: string) {
  return status === 400 && /credit balance is too low/i.test(message)
}

export const CREDIT_HELP =
  "Anthropic says the Console organization this key belongs to has no API credits. Check three things: " +
  "1) The balance is in the Claude Console (platform.claude.com → Settings → Billing). A Claude Pro or Max plan, or usage credits in the Claude app, don't pay for the API. " +
  "2) The key was created in the same Console organization as the credits. If you have more than one organization, switch to the one with the balance and create the key there. " +
  "3) If you just bought credits, wait a few minutes and try again. If the Console shows a balance and this keeps happening, contact Anthropic support; it's on their side."

async function safeErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json()
    return data?.error?.message || ''
  } catch {
    return ''
  }
}

function backoff(attempt: number) {
  return Math.min(20000, 1500 * 2 ** (attempt - 1)) + Math.round(Math.random() * 500)
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t)
        reject(new ApiError('Audit cancelled.', 0, 'aborted'))
      },
      { once: true },
    )
  })
}
