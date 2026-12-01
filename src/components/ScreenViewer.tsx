import { useEffect, useState } from 'react'
import { Modal } from './ui'
import type { Screen, Step } from '../lib/types'
import { formatTime } from '../lib/images'

interface Props {
  screens: Screen[]
  steps?: Step[]
  openId: string | null
  onClose: () => void
}

export function ScreenViewer({ screens, steps, openId, onClose }: Props) {
  const [idx, setIdx] = useState(0)
  useEffect(() => {
    if (openId) setIdx(Math.max(0, screens.findIndex((s) => s.id === openId)))
  }, [openId, screens])

  useEffect(() => {
    if (!openId) return
    const on = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(screens.length - 1, i + 1))
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1))
    }
    document.addEventListener('keydown', on)
    return () => document.removeEventListener('keydown', on)
  }, [openId, screens.length])

  const s = screens[idx]
  const step = steps?.find((st) => s && st.screenIds.includes(s.id))
  return (
    <Modal open={!!openId && !!s} onClose={onClose} wide label="Screen viewer">
      {s && (
        <div className="stack" style={{ ['--gap' as string]: '12px' }}>
          <div className="spread">
            <div className="row" style={{ gap: 8 }}>
              <span className="tag tag-ink">{s.id}</span>
              {step && (
                <span className="tag">
                  {step.id} {step.title}
                </span>
              )}
              {s.timestamp !== undefined && <span className="tag">rec {formatTime(s.timestamp)}</span>}
              <span className="small faint">
                {idx + 1} of {screens.length}
              </span>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn btn-sm" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0}>
                Previous
              </button>
              <button className="btn btn-sm" onClick={() => setIdx((i) => Math.min(screens.length - 1, i + 1))} disabled={idx === screens.length - 1}>
                Next
              </button>
              <button className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Close">
                Close
              </button>
            </div>
          </div>
          <div style={{ background: 'var(--surface-2)', borderRadius: 10, overflow: 'auto', maxHeight: 'calc(100vh - 160px)' }}>
            <img src={s.dataUrl} alt={`Screen ${s.id}`} style={{ margin: '0 auto', maxHeight: 'none' }} />
          </div>
          {step && (
            <p className="small muted">
              <b className="muted">User action:</b> {step.userAction}
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}
