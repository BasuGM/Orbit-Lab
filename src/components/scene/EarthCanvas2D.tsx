'use client'

import { useEffect, useRef } from 'react'
import { R } from '@/lib/physics/orbit'
import { LIMITS, stateVectorToLaunchParams } from '@/lib/physics/propagator'
import { getSimController, useSimStore } from '@/lib/store/useSimStore'

interface EarthCanvas2DProps {
  experimentDragLock?: 'none' | 'velocity-only' | 'locked'
  experimentLockAngleZero?: boolean
}

/**
 * Full-featured interactive 2D Canvas fallback automatically activated if WebGL
 * context creation fails or is lost. Runs the exact same imperative SimulationController.
 */
export function EarthCanvas2D({
  experimentDragLock = 'none',
  experimentLockAngleZero = false,
}: EarthCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const zoomRef = useRef(1)
  const dragRef = useRef<'velocity' | 'satellite' | null>(null)
  const lastCmdIdRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let lastTime = performance.now()
    let lastTelemetry = 0

    const getCenterAndScale = (w: number, h: number) => {
      const store = useSimStore.getState()
      const cx = w >= 1100 && !store.cinematic ? w * 0.5 + 20 : w * 0.5
      const cy = w < 700 && !store.cinematic ? h * 0.36 : h * 0.5
      const baseR = Math.min(w, h) * 0.22 * zoomRef.current
      return { cx, cy, scale: baseR }
    }

    const toScreen = (xKm: number, yKm: number, cx: number, cy: number, scale: number) => ({
      x: cx + (xKm / R) * scale,
      y: cy - (yKm / R) * scale,
    })

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }

      const store = useSimStore.getState()
      const ctrl = getSimController()

      // Handle camera commands in 2D mode
      if (store.cameraCommand && store.cameraCommand.id !== lastCmdIdRef.current) {
        lastCmdIdRef.current = store.cameraCommand.id
        if (store.cameraCommand.type === 'zoom-in') zoomRef.current = Math.min(5, zoomRef.current * 1.3)
        else if (store.cameraCommand.type === 'zoom-out') zoomRef.current = Math.max(0.12, zoomRef.current / 1.3)
        else if (store.cameraCommand.type === 'reset') zoomRef.current = 1
        else if (store.cameraCommand.type === 'fit') {
          let maxR = 1.25
          for (const p of ctrl.predictedPath.points) {
            const d = Math.hypot(p.x / R, p.y / R)
            if (d < 20) maxR = Math.max(maxR, d)
          }
          zoomRef.current = Math.max(0.14, Math.min(1.8, 1.55 / maxR))
        }
      }

      // Advance simulation
      let forcePub = false
      if (store.playing && !ctrl.impacted && !document.hidden) {
        const events = ctrl.step(dt * store.timeWarp)
        for (const ev of events) {
          if (ev.type === 'impact') {
            store.setPlaying(false)
            forcePub = true
          } else if (ev.type === 'lap') {
            if (ev.laps === 1 && !store.seenLapPrompt) store.triggerLapPrompt()
            forcePub = true
          }
        }
      }

      if (forcePub || now - lastTelemetry >= 100) {
        lastTelemetry = now
        if (store.playing || forcePub) {
          store.publishTelemetry(ctrl.getTelemetrySnapshot())
        }
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.fillStyle = '#07080a'
      ctx.fillRect(0, 0, w, h)

      const { cx, cy, scale } = getCenterAndScale(w, h)

      // Subtle atmospheric glow + shaded Earth disk
      const atmoGrad = ctx.createRadialGradient(cx, cy, scale * 0.92, cx, cy, scale * 1.14)
      atmoGrad.addColorStop(0, 'rgba(87, 193, 255, 0.28)')
      atmoGrad.addColorStop(1, 'rgba(87, 193, 255, 0)')
      ctx.fillStyle = atmoGrad
      ctx.beginPath()
      ctx.arc(cx, cy, scale * 1.14, 0, Math.PI * 2)
      ctx.fill()

      const earthGrad = ctx.createRadialGradient(
        cx + scale * 0.35,
        cy - scale * 0.3,
        scale * 0.1,
        cx,
        cy,
        scale
      )
      earthGrad.addColorStop(0, '#3a78b8')
      earthGrad.addColorStop(0.55, '#193b63')
      earthGrad.addColorStop(1, '#0b1322')
      ctx.fillStyle = earthGrad
      ctx.beginPath()
      ctx.arc(cx, cy, scale, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = 'rgba(87, 193, 255, 0.35)'
      ctx.lineWidth = 1.2
      ctx.stroke()

      // Ghost paths (dashed)
      for (const g of ctrl.ghostPaths) {
        ctx.save()
        ctx.setLineDash([5, 5])
        ctx.strokeStyle = g.kind === 'impact' ? 'rgba(255,97,97,0.5)' : 'rgba(87,193,255,0.45)'
        ctx.lineWidth = 1.25
        ctx.beginPath()
        g.points.forEach((p, idx) => {
          const sp = toScreen(p.x, p.y, cx, cy, scale)
          if (idx === 0) ctx.moveTo(sp.x, sp.y)
          else ctx.lineTo(sp.x, sp.y)
        })
        ctx.stroke()
        ctx.restore()
      }

      // Predicted path
      if (store.overlays.predictedPath && ctrl.predictedPath.points.length >= 2) {
        ctx.strokeStyle =
          ctrl.currentAnalysis.kind === 'impact' ? '#ff6161' : ctrl.currentGravityOn ? '#57c1ff' : '#ffc533'
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctrl.predictedPath.points.forEach((p, idx) => {
          const sp = toScreen(p.x, p.y, cx, cy, scale)
          if (idx === 0) ctx.moveTo(sp.x, sp.y)
          else ctx.lineTo(sp.x, sp.y)
        })
        ctx.stroke()
      }

      // Companion path & satellite
      if (ctrl.companionPath && ctrl.companionR) {
        ctx.strokeStyle = 'rgba(255, 197, 51, 0.7)'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctrl.companionPath.points.forEach((p, idx) => {
          const sp = toScreen(p.x, p.y, cx, cy, scale)
          if (idx === 0) ctx.moveTo(sp.x, sp.y)
          else ctx.lineTo(sp.x, sp.y)
        })
        ctx.stroke()
        const cs = toScreen(ctrl.companionR.x, ctrl.companionR.y, cx, cy, scale)
        ctx.fillStyle = '#ffc533'
        ctx.beginPath()
        ctx.arc(cs.x, cs.y, 5, 0, Math.PI * 2)
        ctx.fill()
      }

      // Impact marker
      if (ctrl.predictedPath.impactPoint && store.overlays.predictedPath) {
        const ip = toScreen(ctrl.predictedPath.impactPoint.x, ctrl.predictedPath.impactPoint.y, cx, cy, scale)
        ctx.strokeStyle = '#ff6161'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(ip.x, ip.y, 7, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Satellite & velocity arrow
      const sat = toScreen(ctrl.currentR.x, ctrl.currentR.y, cx, cy, scale)
      const vMag = Math.hypot(ctrl.currentV.x, ctrl.currentV.y)
      const vPxPerKms = 9
      const vLen = Math.max(18, vMag * vPxPerKms)
      const vAng = Math.atan2(-ctrl.currentV.y, ctrl.currentV.x)
      const tipX = sat.x + Math.cos(vAng) * vLen
      const tipY = sat.y + Math.sin(vAng) * vLen

      if (store.overlays.velocity || !store.hasLaunched) {
        ctx.strokeStyle = '#59d499'
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.moveTo(sat.x, sat.y)
        ctx.lineTo(tipX, tipY)
        ctx.stroke()

        ctx.fillStyle = '#59d499'
        ctx.beginPath()
        ctx.arc(tipX, tipY, 6, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(sat.x, sat.y, 5.5, 0, Math.PI * 2)
      ctx.fill()

      ctx.restore()
      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)

    const onPointerDown = (e: PointerEvent) => {
      if (experimentDragLock === 'locked') return
      const rect = canvas.getBoundingClientRect()
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      const { cx, cy, scale } = getCenterAndScale(rect.width, rect.height)
      const ctrl = getSimController()
      const sat = toScreen(ctrl.currentR.x, ctrl.currentR.y, cx, cy, scale)
      const vMag = Math.hypot(ctrl.currentV.x, ctrl.currentV.y)
      const vLen = Math.max(18, vMag * 9)
      const vAng = Math.atan2(-ctrl.currentV.y, ctrl.currentV.x)
      const tipX = sat.x + Math.cos(vAng) * vLen
      const tipY = sat.y + Math.sin(vAng) * vLen

      if (Math.hypot(px - tipX, py - tipY) < 26) {
        dragRef.current = 'velocity'
        canvas.setPointerCapture(e.pointerId)
      } else if (experimentDragLock === 'none' && !useSimStore.getState().hasLaunched && Math.hypot(px - sat.x, py - sat.y) < 22) {
        dragRef.current = 'satellite'
        canvas.setPointerCapture(e.pointerId)
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current) return
      const rect = canvas.getBoundingClientRect()
      const px = e.clientX - rect.left
      const py = e.clientY - rect.top
      const { cx, cy, scale } = getCenterAndScale(rect.width, rect.height)
      const ctrl = getSimController()
      const store = useSimStore.getState()

      if (dragRef.current === 'velocity') {
        const sat = toScreen(ctrl.currentR.x, ctrl.currentR.y, cx, cy, scale)
        const dx = px - sat.x
        const dy = -(py - sat.y)
        const len = Math.hypot(dx, dy)
        const velocity = Math.max(LIMITS.velocityMin, Math.min(LIMITS.velocityMax, len / 9))
        let angle = 0
        if (!experimentLockAngleZero && len > 2) {
          const rMag = Math.hypot(ctrl.currentR.x, ctrl.currentR.y)
          const erX = ctrl.currentR.x / rMag
          const erY = ctrl.currentR.y / rMag
          const vr = (dx / len) * erX + (dy / len) * erY
          const vt = (dx / len) * -erY + (dy / len) * erX
          angle = Math.max(LIMITS.angleMin, Math.min(LIMITS.angleMax, (Math.atan2(vr, Math.max(1e-4, vt)) * 180) / Math.PI))
        }
        store.applyLaunchConfig({ velocity, angle }, { pause: true })
      } else if (dragRef.current === 'satellite') {
        const xKm = ((px - cx) / scale) * R
        const yKm = (-(py - cy) / scale) * R
        const params = stateVectorToLaunchParams({ x: xKm, y: yKm }, ctrl.currentV)
        store.applyLaunchConfig(
          {
            altitude: Math.max(LIMITS.altitudeMin, Math.min(LIMITS.altitudeMax, params.altitude)),
            azimuth: params.azimuth,
          },
          { pause: true }
        )
      }
    }

    const onPointerUp = () => {
      dragRef.current = null
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    return () => {
      cancelAnimationFrame(rafId)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
    }
  }, [experimentDragLock, experimentLockAngleZero])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        aria-label="Interactive 2D orbital mechanics canvas"
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
      />
      <div
        style={{
          position: 'fixed',
          bottom: 12,
          left: 16,
          zIndex: 22,
          padding: '4px 10px',
          borderRadius: 6,
          background: 'rgba(13,13,13,0.9)',
          border: '1px solid var(--edge)',
          fontSize: 12,
          color: 'var(--mute)',
        }}
      >
        2D Canvas mode (WebGL unavailable)
      </div>
    </div>
  )
}
