import type { Screen } from './types'

export const MAX_LONG_EDGE = 1568
export const MAX_SCREENS = 40
const JPEG_QUALITY = 0.85

export function imageTokens(w: number, h: number) {
  return Math.ceil(w / 28) * Math.ceil(h / 28)
}

function fitWithin(w: number, h: number, maxEdge = MAX_LONG_EDGE) {
  const scale = Math.min(1, maxEdge / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) }
}

function canvasToJpeg(canvas: HTMLCanvasElement) {
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
}

function drawToCanvas(
  src: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
) {
  const canvas = document.createElement('canvas')
  canvas.width = dw
  canvas.height = dh
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, dw, dh)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh)
  return canvas
}

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    // revoke after decode; the decoded bitmap stays usable
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

/**
 * Rasterize an image data URL (e.g. the SVG sample screens) to a JPEG screen.
 * The API only accepts raster images, so SVGs must go through a canvas first.
 */
export async function dataUrlToScreen(dataUrl: string, sourceName: string, size?: { width: number; height: number }): Promise<Omit<Screen, 'id'>> {
  const img = new Image()
  img.decoding = 'async'
  img.src = dataUrl
  await img.decode()
  const W = img.naturalWidth || size?.width || 1280
  const H = img.naturalHeight || size?.height || 800
  const { w, h } = fitWithin(W, H)
  const canvas = drawToCanvas(img, 0, 0, W, H, w, h)
  return { dataUrl: canvasToJpeg(canvas), width: w, height: h, sourceName }
}

/**
 * Converts an image file into one or more screens.
 * Very tall full-page captures are sliced so text stays legible after resizing.
 */
export async function imageFileToScreens(file: File): Promise<Omit<Screen, 'id'>[]> {
  const img = await loadImage(file)
  const W = img.naturalWidth
  const H = img.naturalHeight
  const ratio = H / W
  const out: Omit<Screen, 'id'>[] = []

  if (ratio > 3.2) {
    const sliceH = Math.round(W * 2)
    const slices = Math.min(4, Math.ceil(H / sliceH))
    for (let i = 0; i < slices; i++) {
      const sy = i * sliceH
      const sh = Math.min(sliceH, H - sy)
      if (sh < W * 0.25) break
      const { w, h } = fitWithin(W, sh)
      const canvas = drawToCanvas(img, 0, sy, W, sh, w, h)
      out.push({ dataUrl: canvasToJpeg(canvas), width: w, height: h, sourceName: `${file.name} (part ${i + 1})` })
    }
    return out
  }

  const { w, h } = fitWithin(W, H)
  const canvas = drawToCanvas(img, 0, 0, W, H, w, h)
  out.push({ dataUrl: canvasToJpeg(canvas), width: w, height: h, sourceName: file.name })
  return out
}

interface FrameOptions {
  maxFrames?: number
  onProgress?: (fraction: number, kept: number) => void
  signal?: AbortSignal
}

/**
 * Extracts distinct, settled frames from a screen recording entirely in the browser.
 * A frame is kept when it differs enough from the last kept frame AND the screen
 * has stopped animating (it is similar to the previous sample).
 */
export async function videoFileToScreens(file: File, opts: FrameOptions = {}): Promise<Omit<Screen, 'id'>[]> {
  const maxFrames = opts.maxFrames ?? 24
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve()
      video.onerror = () => reject(new Error('This video format is not supported by your browser. Try MP4 (H.264) or WebM.'))
    })
    // Some browsers report Infinity until data loads
    if (!Number.isFinite(video.duration)) {
      video.currentTime = 1e7
      await once(video, 'seeked')
      video.currentTime = 0
      await once(video, 'seeked')
    }
    const duration = video.duration
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('Could not read the video length.')
    if (duration > 600) throw new Error('Recordings longer than 10 minutes are not supported. Trim to the onboarding flow.')

    const VW = video.videoWidth
    const VH = video.videoHeight
    const { w: outW, h: outH } = fitWithin(VW, VH)
    const sigW = 96
    const sigH = Math.max(16, Math.round((96 * VH) / VW))
    const sigCanvas = document.createElement('canvas')
    sigCanvas.width = sigW
    sigCanvas.height = sigH
    const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true })!

    const step = Math.max(0.4, duration / 500)
    const CHANGE = 0.012 // share of pixels that changed vs the last kept frame
    const STABLE = 0.004 // share of pixels that changed vs the previous sample

    type Cand = { t: number; sig: Float32Array; dataUrl: string; score: number }
    const kept: Cand[] = []
    let prevSig: Float32Array | null = null

    for (let t = 0; t <= duration; t += step) {
      if (opts.signal?.aborted) throw new Error('Cancelled')
      video.currentTime = Math.min(t, duration - 0.05)
      await once(video, 'seeked')
      sigCtx.drawImage(video, 0, 0, sigW, sigH)
      const sig = signature(sigCtx.getImageData(0, 0, sigW, sigH).data)
      const last = kept[kept.length - 1]
      const vsKept = last ? diff(sig, last.sig) : 1
      const vsPrev = prevSig ? diff(sig, prevSig) : 0
      if (!last || (vsKept > CHANGE && vsPrev < STABLE)) {
        const canvas = drawToCanvas(video, 0, 0, VW, VH, outW, outH)
        kept.push({ t: video.currentTime, sig, dataUrl: canvasToJpeg(canvas), score: vsKept })
      }
      prevSig = sig
      opts.onProgress?.(Math.min(1, t / duration), kept.length)
    }

    let frames = kept
    if (frames.length > maxFrames) {
      // keep the first frame plus the most distinct transitions, in time order
      const first = frames[0]
      const rest = frames
        .slice(1)
        .sort((a, b) => b.score - a.score)
        .slice(0, maxFrames - 1)
      frames = [first, ...rest].sort((a, b) => a.t - b.t)
    }
    return frames.map((f) => ({
      dataUrl: f.dataUrl,
      width: outW,
      height: outH,
      timestamp: Math.round(f.t * 10) / 10,
      sourceName: file.name,
    }))
  } finally {
    URL.revokeObjectURL(url)
  }
}

function once(el: HTMLElement, ev: string) {
  return new Promise<void>((resolve) => el.addEventListener(ev, () => resolve(), { once: true }))
}

function signature(rgba: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(rgba.length / 4)
  for (let i = 0, j = 0; i < rgba.length; i += 4, j++) {
    out[j] = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) / 255
  }
  return out
}

/** Share of pixels whose brightness changed noticeably. Robust to small UI changes on large, mostly static backgrounds. */
function diff(a: Float32Array, b: Float32Array) {
  let n = 0
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 0.08) n++
  return n / a.length
}

export function base64Of(dataUrl: string) {
  return dataUrl.slice(dataUrl.indexOf(',') + 1)
}

export function mediaTypeOf(dataUrl: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  const m = dataUrl.slice(5, dataUrl.indexOf(';'))
  if (m === 'image/png' || m === 'image/webp') return m
  return 'image/jpeg'
}

export function formatTime(sec?: number) {
  if (sec === undefined || sec === null) return ''
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
