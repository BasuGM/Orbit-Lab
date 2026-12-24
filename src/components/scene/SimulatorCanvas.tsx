'use client'

import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { EarthGlobe } from './EarthGlobe'
import { OrbitDiagram, type ScreenLabelItem } from './OrbitDiagram'
import { CameraRig } from './CameraRig'
import { EarthCanvas2D } from './EarthCanvas2D'
import { useSimStore } from '@/lib/store/useSimStore'

interface SimulatorCanvasProps {
  experimentDragLock?: 'none' | 'velocity-only' | 'locked'
  experimentLockAngleZero?: boolean
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; onError: () => void; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; onError: () => void; children: ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

function probeWebGL(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl')
    return Boolean(gl)
  } catch {
    return false
  }
}

export function SimulatorCanvas({
  experimentDragLock = 'none',
  experimentLockAngleZero = false,
}: SimulatorCanvasProps) {
  const [draggingHandle, setDraggingHandle] = useState(false)
  const [labels, setLabels] = useState<ScreenLabelItem[]>([])
  const [reducedMotion, setReducedMotion] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)

  const showStars = useSimStore((s) => s.overlays.stars)
  const qualityTier = useSimStore((s) => s.qualityTier)
  const webglFallback = useSimStore((s) => s.webglFallback)
  const setWebglFallback = useSimStore((s) => s.setWebglFallback)
  const issueCameraCommand = useSimStore((s) => s.issueCameraCommand)

  useEffect(() => {
    if (!probeWebGL()) {
      setWebglFallback(true)
      setSceneReady(true)
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [setWebglFallback])

  const handleDoubleClick = useCallback(() => {
    if (!draggingHandle) {
      issueCameraCommand('reset')
    }
  }, [draggingHandle, issueCameraCommand])

  const maxDpr = qualityTier === 'high' ? 1.5 : 1.0

  if (webglFallback) {
    return (
      <div className="sim-canvas-layer" onDoubleClick={handleDoubleClick}>
        <EarthCanvas2D
          experimentDragLock={experimentDragLock}
          experimentLockAngleZero={experimentLockAngleZero}
        />
      </div>
    )
  }

  return (
    <div
      className="sim-canvas-layer"
      onDoubleClick={handleDoubleClick}
      role="application"
      aria-label="Interactive 3D Earth and orbital mechanics simulator"
    >
      {!sceneReady && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#07080a',
            zIndex: 5,
            color: 'var(--mute)',
            fontSize: 13,
          }}
        >
          Initializing orbital scene…
        </div>
      )}

      <SceneErrorBoundary
        onError={() => setWebglFallback(true)}
        fallback={
          <EarthCanvas2D
            experimentDragLock={experimentDragLock}
            experimentLockAngleZero={experimentLockAngleZero}
          />
        }
      >
        <Canvas
          dpr={[1, maxDpr]}
          camera={{ fov: 40, near: 0.05, far: 450, position: [0.35, -1.25, 5.5] }}
          gl={{
            antialias: qualityTier !== 'lite',
            alpha: false,
            powerPreference: 'high-performance',
          }}
          onCreated={({ gl }) => {
            gl.setClearColor('#07080a', 1)
            setSceneReady(true)
            gl.domElement.addEventListener(
              'webglcontextlost',
              (e) => {
                e.preventDefault()
                setWebglFallback(true)
              },
              false
            )
          }}
        >
          <EarthGlobe
            showStars={showStars}
            qualityTier={qualityTier}
            reducedMotion={reducedMotion}
          />
          <OrbitDiagram
            onDragStateChange={setDraggingHandle}
            onLabelsUpdate={setLabels}
            experimentDragLock={experimentDragLock}
            experimentLockAngleZero={experimentLockAngleZero}
          />
          <CameraRig draggingHandle={draggingHandle} reducedMotion={reducedMotion} />
        </Canvas>
      </SceneErrorBoundary>

      {/* Screen-space projected labels (depth-occluded behind Earth, zero pointer interference) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
          zIndex: 2,
        }}
      >
        {labels.map((lbl) =>
          lbl.visible ? (
            <div
              key={lbl.id}
              className="tabular"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                transform: `translate3d(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px, 0)`,
                padding: '2px 6px',
                borderRadius: 4,
                background: 'rgba(7, 8, 10, 0.78)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: lbl.color,
                fontSize: 11,
                fontWeight: 500,
                lineHeight: 1.25,
                whiteSpace: 'nowrap',
              }}
            >
              {lbl.text}
            </div>
          ) : null
        )}
      </div>
    </div>
  )
}
