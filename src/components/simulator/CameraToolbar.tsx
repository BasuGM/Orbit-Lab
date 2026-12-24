'use client'

import { Compass, Crosshair, EyeOff, Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { useSimStore } from '@/lib/store/useSimStore'

export function CameraToolbar({ embedded = false }: { embedded?: boolean }) {
  const cameraMode = useSimStore((s) => s.cameraMode)
  const cinematic = useSimStore((s) => s.cinematic)
  const issueCameraCommand = useSimStore((s) => s.issueCameraCommand)
  const setCameraMode = useSimStore((s) => s.setCameraMode)
  const setCinematic = useSimStore((s) => s.setCinematic)

  const buttons = (
    <>
      <button
        type="button"
        className="btn-icon"
        onClick={() => issueCameraCommand('zoom-in')}
        aria-label="Zoom in"
        title="Zoom in (+)"
      >
        <ZoomIn size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>

      <button
        type="button"
        className="btn-icon"
        onClick={() => issueCameraCommand('zoom-out')}
        aria-label="Zoom out"
        title="Zoom out (−)"
      >
        <ZoomOut size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>

      <button
        type="button"
        className="btn-icon"
        onClick={() => issueCameraCommand('fit')}
        aria-label="Fit orbit in view"
        title="Fit trajectory (F)"
      >
        <Maximize size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>

      <button
        type="button"
        className="btn-icon"
        aria-pressed={cameraMode === 'top-down'}
        onClick={() => issueCameraCommand('top-down')}
        aria-label="Top-down view"
        title="Top-down orbital plane (T)"
      >
        <Compass size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>

      <button
        type="button"
        className="btn-icon"
        aria-pressed={cameraMode === 'follow'}
        onClick={() => setCameraMode(cameraMode === 'follow' ? 'default' : 'follow')}
        aria-label="Follow satellite"
        title="Follow satellite"
      >
        <Crosshair size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>

      <button
        type="button"
        className="btn-icon"
        aria-pressed={cinematic}
        onClick={() => setCinematic(!cinematic)}
        aria-label="Cinematic mode"
        title="Cinematic mode (C · Esc to exit)"
      >
        <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </>
  )

  if (embedded) {
    return (
      <div className="field-stack">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
          }}
        >
          <button
            type="button"
            className="btn-surface"
            onClick={() => issueCameraCommand('zoom-in')}
          >
            <ZoomIn size={14} strokeWidth={1.75} /> Zoom in
          </button>
          <button
            type="button"
            className="btn-surface"
            onClick={() => issueCameraCommand('zoom-out')}
          >
            <ZoomOut size={14} strokeWidth={1.75} /> Zoom out
          </button>
          <button
            type="button"
            className="btn-surface"
            onClick={() => issueCameraCommand('fit')}
          >
            <Maximize size={14} strokeWidth={1.75} /> Fit
          </button>
          <button
            type="button"
            className="btn-surface"
            aria-pressed={cameraMode === 'top-down'}
            onClick={() => issueCameraCommand('top-down')}
          >
            <Compass size={14} strokeWidth={1.75} /> Top-down
          </button>
          <button
            type="button"
            className="btn-surface"
            aria-pressed={cameraMode === 'follow'}
            onClick={() => setCameraMode(cameraMode === 'follow' ? 'default' : 'follow')}
          >
            <Crosshair size={14} strokeWidth={1.75} /> Follow
          </button>
          <button
            type="button"
            className="btn-surface"
            onClick={() => issueCameraCommand('reset')}
          >
            Reset view
          </button>
        </div>
        <button
          type="button"
          className="btn-surface"
          style={{ width: '100%' }}
          onClick={() => setCinematic(true)}
        >
          <EyeOff size={14} strokeWidth={1.75} /> Enter cinematic mode
        </button>
      </div>
    )
  }

  return (
    <div className="camera-toolbar" role="toolbar" aria-label="Camera controls">
      {buttons}
    </div>
  )
}
