/**
 * A tiny store-only (uncompressed) ZIP writer. JPEG/PNG and video are already compressed,
 * so storing is fine and keeps this dependency-free. Runs entirely in the browser.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array, prev = 0): number {
  let c = (prev ^ 0xffffffff) >>> 0
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const CHUNK = 8 * 1024 * 1024

/** CRC-32 of a Blob/File, read in chunks so large recordings never sit in memory whole. */
async function crc32Blob(blob: Blob, onProgress?: (done: number) => void): Promise<number> {
  let crc = 0
  for (let off = 0; off < blob.size; off += CHUNK) {
    const buf = new Uint8Array(await blob.slice(off, off + CHUNK).arrayBuffer())
    crc = crc32(buf, crc)
    onProgress?.(Math.min(blob.size, off + CHUNK))
  }
  return crc
}

export interface ZipEntry {
  name: string
  /** Bytes, or a Blob/File (e.g. a recording), which is referenced rather than copied. */
  data: Uint8Array | Blob
}

const MAX_ZIP32 = 0xffffffff

/**
 * Build a store-only ZIP as a Blob. Blob entries (like a video File) are passed through
 * by reference, so the browser streams them on download instead of copying them.
 */
export async function makeZip(entries: ZipEntry[], onProgress?: (fraction: number) => void): Promise<Blob> {
  const enc = new TextEncoder()
  const parts: BlobPart[] = []
  const central: Uint8Array[] = []
  let offset = 0
  const totalBytes = entries.reduce((a, e) => a + (e.data instanceof Blob ? e.data.size : e.data.length), 0) || 1
  let doneBytes = 0

  // DOS time/date for "now"
  const d = new Date()
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()

  for (const e of entries) {
    const name = enc.encode(e.name)
    const size = e.data instanceof Blob ? e.data.size : e.data.length
    if (offset + size > MAX_ZIP32) throw new Error('These files are too large to zip together (over 4 GB).')
    const before = doneBytes
    const crc =
      e.data instanceof Blob
        ? await crc32Blob(e.data, (n) => onProgress?.((before + n) / totalBytes))
        : crc32(e.data)
    doneBytes += size
    onProgress?.(doneBytes / totalBytes)

    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true) // version needed
    local.setUint16(6, 0x0800, true) // UTF-8 names
    local.setUint16(8, 0, true) // store
    local.setUint16(10, time, true)
    local.setUint16(12, date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, size, true)
    local.setUint32(22, size, true)
    local.setUint16(26, name.length, true)
    local.setUint16(28, 0, true)
    parts.push(new Uint8Array(local.buffer), name as BlobPart, e.data as BlobPart)

    const cen = new DataView(new ArrayBuffer(46))
    cen.setUint32(0, 0x02014b50, true)
    cen.setUint16(4, 20, true)
    cen.setUint16(6, 20, true)
    cen.setUint16(8, 0x0800, true)
    cen.setUint16(10, 0, true)
    cen.setUint16(12, time, true)
    cen.setUint16(14, date, true)
    cen.setUint32(16, crc, true)
    cen.setUint32(20, size, true)
    cen.setUint32(24, size, true)
    cen.setUint16(28, name.length, true)
    cen.setUint16(30, 0, true)
    cen.setUint16(32, 0, true)
    cen.setUint16(34, 0, true)
    cen.setUint16(36, 0, true)
    cen.setUint32(38, 0, true)
    cen.setUint32(42, offset, true)
    central.push(new Uint8Array(cen.buffer), name)

    offset += 30 + name.length + size
  }

  const cenSize = central.reduce((a, p) => a + p.length, 0)
  if (offset + cenSize > MAX_ZIP32) throw new Error('These files are too large to zip together (over 4 GB).')
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, cenSize, true)
  end.setUint32(16, offset, true)

  return new Blob([...parts, ...(central as BlobPart[]), new Uint8Array(end.buffer)], { type: 'application/zip' })
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function extOf(dataUrl: string): string {
  const m = /^data:image\/(\w+)/.exec(dataUrl)
  const t = m?.[1] || 'jpeg'
  return t === 'jpeg' ? 'jpg' : t
}
