import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function BrandMark({ size = 26 }: { size?: number }) {
  // A tiny finish-line flag: the moment of first value.
  return (
    <span className="brand-mark" style={{ width: size, height: size }} aria-hidden>
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 16 16">
        <rect x="2" y="1.5" width="1.6" height="13" rx="0.8" fill="var(--canvas)" />
        <rect x="4.4" y="2" width="3.4" height="3" fill="var(--canvas)" />
        <rect x="11.2" y="2" width="3.4" height="3" fill="var(--canvas)" />
        <rect x="7.8" y="5" width="3.4" height="3" fill="var(--canvas)" />
        <rect x="4.4" y="2" width="10.2" height="6" fill="none" stroke="var(--canvas)" strokeWidth="1" />
      </svg>
    </span>
  )
}

export function Spinner() {
  return <span className="spinner" role="status" aria-label="Loading" />
}

export function Confidence({ value, label = true }: { value: number; label?: boolean }) {
  const on = Math.round(value * 5)
  return (
    <span className="row" style={{ gap: 6, display: 'inline-flex' }} title={`Confidence ${Math.round(value * 100)}%`}>
      <span className="conf" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} className={i < on ? 'on' : ''} />
        ))}
      </span>
      {label && <span className="tiny muted num">{Math.round(value * 100)}% sure</span>}
    </span>
  )
}

export function ScoreSeg({ score }: { score: number }) {
  return (
    <span className={`seg s${score}`} aria-label={`${score} of 3`}>
      <i />
      <i />
      <i />
    </span>
  )
}

export function Modal({
  open,
  onClose,
  children,
  wide,
  label,
  className,
}: {
  open: boolean
  onClose: () => void
  children: ReactNode
  wide?: boolean
  label: string
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    setTimeout(() => ref.current?.focus(), 0)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''} ${className || ''}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={ref}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/* ---------------------------- toasts ---------------------------- */

type ToastItem = { id: number; text: string }
let toastListeners: ((t: ToastItem[]) => void)[] = []
let toasts: ToastItem[] = []
let tid = 0
export function toast(text: string) {
  const item = { id: ++tid, text }
  toasts = [...toasts, item]
  toastListeners.forEach((l) => l(toasts))
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== item.id)
    toastListeners.forEach((l) => l(toasts))
  }, 2600)
}
export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([])
  useEffect(() => {
    toastListeners.push(setItems)
    return () => {
      toastListeners = toastListeners.filter((l) => l !== setItems)
    }
  }, [])
  return (
    <div className="toast-host" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="toast">
          {t.text}
        </div>
      ))}
    </div>
  )
}

export async function copyText(text: string, done = 'Copied') {
  try {
    await navigator.clipboard.writeText(text)
    toast(done)
  } catch {
    toast('Copy failed — select and copy manually')
  }
}

/* ---------------------------- menu ---------------------------- */

export function Menu({ label, children, primary }: { label: ReactNode; children: (close: () => void) => ReactNode; primary?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const on = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', on)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', on)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div className="menu-wrap" ref={ref}>
      <button className={`btn btn-sm ${primary ? 'btn-primary' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <div className="menu" role="menu">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export function Icon({ name, size = 16 }: { name: 'up' | 'down' | 'trash' | 'star' | 'x' | 'plus' | 'check' | 'edit' | 'upload' | 'key'; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  switch (name) {
    case 'up':
      return (
        <svg {...p}>
          <path d="M4 10l4-4 4 4" />
        </svg>
      )
    case 'down':
      return (
        <svg {...p}>
          <path d="M4 6l4 4 4-4" />
        </svg>
      )
    case 'trash':
      return (
        <svg {...p}>
          <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
        </svg>
      )
    case 'star':
      return (
        <svg {...p}>
          <path d="M8 2l1.8 3.8 4.1.5-3 2.9.8 4.1L8 11.3 4.3 13.3l.8-4.1-3-2.9 4.1-.5z" />
        </svg>
      )
    case 'x':
      return (
        <svg {...p}>
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      )
    case 'plus':
      return (
        <svg {...p}>
          <path d="M8 3v10M3 8h10" />
        </svg>
      )
    case 'check':
      return (
        <svg {...p}>
          <path d="M3 8.5l3 3 7-7" />
        </svg>
      )
    case 'edit':
      return (
        <svg {...p}>
          <path d="M10.5 2.5l3 3-8 8H2.5v-3z" />
        </svg>
      )
    case 'upload':
      return (
        <svg {...p}>
          <path d="M8 11V3M4.5 6.5 8 3l3.5 3.5M3 13h10" />
        </svg>
      )
    case 'key':
      return (
        <svg {...p}>
          <circle cx="5.5" cy="10.5" r="3" />
          <path d="M7.7 8.3 13 3M11 5l1.5 1.5" />
        </svg>
      )
  }
}
