'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { useSimStore } from '@/lib/store/useSimStore'

const SHORTCUTS: { keys: string[]; desc: string }[] = [
  { keys: ['Space'], desc: 'Launch, pause, or resume flight' },
  { keys: ['⌘', 'K'], desc: 'Open command palette (Ctrl+K on Windows/Linux)' },
  { keys: ['R'], desc: 'Reset satellite to launch point' },
  { keys: ['F'], desc: 'Fit predicted orbit to view' },
  { keys: ['T'], desc: 'Top-down view of the orbital plane' },
  { keys: ['C'], desc: 'Toggle cinematic mode (Esc restores UI)' },
  { keys: ['+ / −'], desc: 'Zoom camera in or out' },
  { keys: ['?'], desc: 'Open this shortcuts and physics guide' },
]

export function HelpModal() {
  const open = useSimStore((s) => s.helpOpen)
  const setOpen = useSimStore((s) => s.setHelpOpen)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const prevFocusRef = useRef<HTMLElement | null>(null)

  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => prevFocusRef.current?.focus())
  }

  useEffect(() => {
    if (open) {
      prevFocusRef.current = document.activeElement as HTMLElement | null
      requestAnimationFrame(() => closeBtnRef.current?.focus())
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          close()
        }
      }}
    >
      <div className="palette-card" style={{ maxWidth: 580, maxHeight: '78dvh', display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 16px',
            borderBottom: '1px solid var(--edge)',
          }}
        >
          <h2 id="help-modal-title" className="panel-title">
            Shortcuts, model notes &amp; credits
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn-icon"
            onClick={close}
            aria-label="Close help"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        <div style={{ padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section>
            <h3 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 500, color: 'var(--mute)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Keyboard shortcuts
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {SHORTCUTS.map((s) => (
                <div
                  key={s.desc}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13 }}
                >
                  <span style={{ color: 'var(--body)' }}>{s.desc}</span>
                  <span style={{ display: 'inline-flex', gap: 4 }}>
                    {s.keys.map((k) => (
                      <kbd key={k} className="keycap">
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section style={{ borderTop: '1px solid var(--edge)', paddingTop: 16 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 500, color: 'var(--mute)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Scale &amp; physics notes
            </h3>
            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--body)', fontSize: 13, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li>
                <strong>Exaggerated satellite marker:</strong> The satellite beacon and velocity arrow scale in screen space so they stay legible from 400 km LEO out to 35,786 km GEO. Earth’s radius (6,371 km) and orbit altitudes are drawn to true proportional scale.
              </li>
              <li>
                <strong>Planar two-body model:</strong> Uses universal-variable Kepler propagation around a spherical Earth (μ = 398,600.4418 km³/s²) with no atmospheric drag or third-body perturbations. The GEO preset approximates a prograde equatorial orbit.
              </li>
              <li>
                <strong>Direct manipulation:</strong> Drag the green arrow tip to adjust speed and angle, drag the paused satellite to change altitude and azimuth, or double-click space to reset the camera.
              </li>
            </ul>
          </section>

          <section style={{ borderTop: '1px solid var(--edge)', paddingTop: 16 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 500, color: 'var(--mute)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Bundled asset credits
            </h3>
            <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--mute)', fontSize: 12, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <li>Inter Variable font (ss03 &amp; tabular numerals) by Rasmus Andersson — SIL OFL 1.1.</li>
              <li>2K Earth day, night, and cloud textures via Solar System Scope (NASA Visible Earth / Black Marble source) — CC BY 4.0.</li>
              <li>2K Earth ocean specular mask via Three.js examples (NASA Blue Marble source) — MIT / Public Domain.</li>
              <li>KaTeX math typesetting — MIT License. Lucide icons — ISC License.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
