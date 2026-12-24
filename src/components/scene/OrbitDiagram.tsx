'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { R } from '@/lib/physics/orbit'
import { LIMITS, stateVectorToLaunchParams, type Vec2 } from '@/lib/physics/propagator'
import { getSimController, useSimStore } from '@/lib/store/useSimStore'

export interface ScreenLabelItem {
  id: string
  text: string
  x: number
  y: number
  color: string
  visible: boolean
}

interface OrbitDiagramProps {
  onDragStateChange: (dragging: boolean) => void
  onLabelsUpdate: (labels: ScreenLabelItem[]) => void
  experimentDragLock?: 'none' | 'velocity-only' | 'locked'
  experimentLockAngleZero?: boolean
}

const MAX_LINE_VERTS = 2200
const ORBIT_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)

/**
 * Project pointer ray onto the orbital XY plane safely, including when
 * the camera is nearly edge-on (|ray.direction.z| small) so dragging never
 * explodes to infinity or jumps erratically.
 */
function projectRayToOrbitalPlane(
  ray: THREE.Ray,
  camera: THREE.Camera,
  anchorWorld: THREE.Vector3
): THREE.Vector3 | null {
  const out = new THREE.Vector3()
  const absDz = Math.abs(ray.direction.z)

  if (absDz > 0.14) {
    const hit = ray.intersectPlane(ORBIT_PLANE, out)
    if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.y)) {
      return hit
    }
  }

  // Edge-on fallback: intersect a camera-facing plane through anchorWorld,
  // then project cleanly onto z = 0 with a sane distance clamp
  const camDir = new THREE.Vector3()
  camera.getWorldDirection(camDir)
  const fallbackPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, anchorWorld)
  const hit = ray.intersectPlane(fallbackPlane, out)
  if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.y)) {
    return null
  }
  hit.z = 0
  // Prevent runaway jumps on extreme grazing angles
  const maxStep = Math.max(12, anchorWorld.length() * 4)
  if (hit.distanceTo(anchorWorld) > maxStep) {
    hit.sub(anchorWorld).setLength(maxStep).add(anchorWorld)
    hit.z = 0
  }
  return hit
}

/**
 * Ray-sphere occlusion check: returns true if world point P is hidden behind Earth (unit sphere at origin).
 */
function isOccludedByEarth(point: THREE.Vector3, cameraPos: THREE.Vector3): boolean {
  const toPoint = new THREE.Vector3().subVectors(point, cameraPos)
  const distToPoint = toPoint.length()
  if (distToPoint < 1e-6) return false
  const dir = toPoint.divideScalar(distToPoint)
  const b = cameraPos.dot(dir)
  const c = cameraPos.lengthSq() - 0.992 * 0.992 // slight margin so surface impact markers remain visible
  const disc = b * b - c
  if (disc <= 0) return false
  const tHit = -b - Math.sqrt(disc)
  return tHit > 0 && tHit < distToPoint - 0.015
}

function projectToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number
): { x: number; y: number; visible: boolean } {
  const v = worldPos.clone().project(camera)
  if (v.z > 1 || v.z < -1) {
    return { x: 0, y: 0, visible: false }
  }
  const occluded = isOccludedByEarth(worldPos, camera.position)
  return {
    x: (v.x * 0.5 + 0.5) * width,
    y: (-v.y * 0.5 + 0.5) * height,
    visible: !occluded && v.x >= -1.05 && v.x <= 1.05 && v.y >= -1.05 && v.y <= 1.05,
  }
}

export function OrbitDiagram({
  onDragStateChange,
  onLabelsUpdate,
  experimentDragLock = 'none',
  experimentLockAngleZero = false,
}: OrbitDiagramProps) {
  const { camera, size, gl } = useThree()
  const [dragTarget, setDragTarget] = useState<'velocity' | 'satellite' | null>(null)
  const [hoverTarget, setHoverTarget] = useState<'velocity' | 'satellite' | null>(null)

  const overlays = useSimStore((s) => s.overlays)
  const ghostCount = useSimStore((s) => s.ghostCount)

  // Refs for imperative 60 fps updates without React re-renders
  const predictedGeoRef = useRef<THREE.BufferGeometry>(null)
  const trailGeoRef = useRef<THREE.BufferGeometry>(null)
  const radiusGeoRef = useRef<THREE.BufferGeometry>(null)
  const velShaftGeoRef = useRef<THREE.BufferGeometry>(null)
  const gravShaftGeoRef = useRef<THREE.BufferGeometry>(null)
  const gravHeadGeoRef = useRef<THREE.BufferGeometry>(null)
  const contHeadGeoRef = useRef<THREE.BufferGeometry>(null)
  const compPathGeoRef = useRef<THREE.BufferGeometry>(null)
  const refPathGeoRef = useRef<THREE.BufferGeometry>(null)

  const satGroupRef = useRef<THREE.Group>(null)
  const compSatGroupRef = useRef<THREE.Group>(null)
  const velHeadGroupRef = useRef<THREE.Group>(null)
  const velHandleGroupRef = useRef<THREE.Group>(null)
  const impactGroupRef = useRef<THREE.Group>(null)
  const periGroupRef = useRef<THREE.Group>(null)
  const apoGroupRef = useRef<THREE.Group>(null)

  // Pre-allocated typed buffers (zero per-frame allocations)
  const predictedBuf = useMemo(() => new Float32Array(MAX_LINE_VERTS * 3), [])
  const trailBuf = useMemo(() => new Float32Array(MAX_LINE_VERTS * 3), [])
  const compPathBuf = useMemo(() => new Float32Array(600 * 3), [])
  const refPathBuf = useMemo(() => new Float32Array(600 * 3), [])
  const radiusBuf = useMemo(() => new Float32Array(6), [])
  const velShaftBuf = useMemo(() => new Float32Array(6), [])
  const gravShaftBuf = useMemo(() => new Float32Array(6), [])
  const gravHeadBuf = useMemo(() => new Float32Array(9), []) // 3-point open chevron
  const contHeadBuf = useMemo(() => new Float32Array(9), [])

  // Pre-built Three.js Line objects (avoids SVG <line> JSX typing conflicts)
  const predictedLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(predictedBuf, 3))
    geo.setDrawRange(0, 0)
    const mat = new THREE.LineBasicMaterial({ color: '#57c1ff', transparent: true, opacity: 0.92 })
    return new THREE.Line(geo, mat)
  }, [predictedBuf])

  const trailLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(trailBuf, 3))
    geo.setDrawRange(0, 0)
    const mat = new THREE.LineBasicMaterial({ color: '#c8ebff', transparent: true, opacity: 0.72 })
    return new THREE.Line(geo, mat)
  }, [trailBuf])

  const compPathLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(compPathBuf, 3))
    geo.setDrawRange(0, 0)
    const mat = new THREE.LineBasicMaterial({ color: '#ffc533', transparent: true, opacity: 0.72 })
    return new THREE.Line(geo, mat)
  }, [compPathBuf])

  const refPathLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(refPathBuf, 3))
    geo.setDrawRange(0, 0)
    const mat = new THREE.LineDashedMaterial({
      color: '#57c1ff',
      dashSize: 0.08,
      gapSize: 0.055,
      transparent: true,
      opacity: 0.52,
    })
    return new THREE.Line(geo, mat)
  }, [refPathBuf])

  const radiusLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(radiusBuf, 3))
    const mat = new THREE.LineDashedMaterial({
      color: '#9c9c9d',
      dashSize: 0.06,
      gapSize: 0.05,
      transparent: true,
      opacity: 0.65,
    })
    return new THREE.Line(geo, mat)
  }, [radiusBuf])

  const velShaftLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(velShaftBuf, 3))
    const mat = new THREE.LineBasicMaterial({ color: '#59d499' })
    return new THREE.Line(geo, mat)
  }, [velShaftBuf])

  const gravShaftLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(gravShaftBuf, 3))
    const mat = new THREE.LineBasicMaterial({ color: '#ffc533' })
    return new THREE.Line(geo, mat)
  }, [gravShaftBuf])

  const gravHeadLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(gravHeadBuf, 3))
    const mat = new THREE.LineBasicMaterial({ color: '#ffc533' })
    return new THREE.Line(geo, mat)
  }, [gravHeadBuf])

  const contHeadLine = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(contHeadBuf, 3))
    const mat = new THREE.LineBasicMaterial({ color: '#57c1ff' })
    return new THREE.Line(geo, mat)
  }, [contHeadBuf])

  // Assign geometry refs & dispose on unmount
  useEffect(() => {
    predictedGeoRef.current = predictedLine.geometry
    trailGeoRef.current = trailLine.geometry
    compPathGeoRef.current = compPathLine.geometry
    refPathGeoRef.current = refPathLine.geometry
    radiusGeoRef.current = radiusLine.geometry
    velShaftGeoRef.current = velShaftLine.geometry
    gravShaftGeoRef.current = gravShaftLine.geometry
    gravHeadGeoRef.current = gravHeadLine.geometry
    contHeadGeoRef.current = contHeadLine.geometry

    return () => {
      for (const obj of [
        predictedLine,
        trailLine,
        compPathLine,
        refPathLine,
        radiusLine,
        velShaftLine,
        gravShaftLine,
        gravHeadLine,
        contHeadLine,
      ]) {
        obj.geometry.dispose()
        ;(obj.material as THREE.Material).dispose()
      }
    }
  }, [
    predictedLine,
    trailLine,
    compPathLine,
    refPathLine,
    radiusLine,
    velShaftLine,
    gravShaftLine,
    gravHeadLine,
    contHeadLine,
  ])

  // Rebuild dashed ghost path Three.Line objects only when ghostCount changes
  const ghostLines = useMemo(() => {
    void ghostCount // explicit dependency trigger
    const ctrl = getSimController()
    return ctrl.ghostPaths.map((gp, idx) => {
      const verts = new Float32Array(gp.points.length * 3)
      for (let i = 0; i < gp.points.length; i++) {
        verts[i * 3] = gp.points[i].x / R
        verts[i * 3 + 1] = gp.points[i].y / R
        verts[i * 3 + 2] = 0
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3))
      const mat = new THREE.LineDashedMaterial({
        color: gp.kind === 'impact' ? '#ff8989' : '#8ecfff',
        dashSize: 0.065,
        gapSize: 0.055,
        transparent: true,
        opacity: Math.max(0.32, 0.62 - idx * 0.1),
      })
      const line = new THREE.Line(geo, mat)
      line.computeLineDistances()
      return { id: gp.id, line, label: gp.label, points: gp.points }
    })
  }, [ghostCount])

  useEffect(() => {
    return () => {
      for (const g of ghostLines) {
        g.line.geometry.dispose()
        ;(g.line.material as THREE.Material).dispose()
      }
    }
  }, [ghostLines])

  // Manage cursor appearance while hovering/dragging handles
  useEffect(() => {
    const dom = gl.domElement
    if (dragTarget) {
      dom.style.cursor = 'grabbing'
    } else if (hoverTarget) {
      dom.style.cursor = 'grab'
    } else {
      dom.style.cursor = ''
    }
    return () => {
      dom.style.cursor = ''
    }
  }, [dragTarget, hoverTarget, gl])

  // Velocity vector visual scale factor (units of Earth radius per km/s)
  const velScaleRef = useRef(0.055)

  // Global window pointer handlers while actively dragging a handle
  useEffect(() => {
    if (!dragTarget) return

    const dom = gl.domElement
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()

    const handleMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(ndc, camera)

      const ctrl = getSimController()
      const satWorld = new THREE.Vector3(ctrl.currentR.x / R, ctrl.currentR.y / R, 0)
      const hit = projectRayToOrbitalPlane(raycaster.ray, camera, satWorld)
      if (!hit) return

      const store = useSimStore.getState()
      if (!store.seenDragHint) store.dismissDragHint()

      if (dragTarget === 'velocity') {
        const dx = hit.x - satWorld.x
        const dy = hit.y - satWorld.y
        const worldLen = Math.hypot(dx, dy)
        const vMag = Math.max(
          LIMITS.velocityMin,
          Math.min(LIMITS.velocityMax, worldLen / Math.max(1e-4, velScaleRef.current))
        )

        // Convert dragged direction into local radial/tangential flight-path angle
        const rMag = Math.hypot(ctrl.currentR.x, ctrl.currentR.y)
        const erX = ctrl.currentR.x / rMag
        const erY = ctrl.currentR.y / rMag
        const etX = -erY
        const etY = erX

        let angle = 0
        if (!experimentLockAngleZero && worldLen > 1e-5) {
          const dirX = dx / worldLen
          const dirY = dy / worldLen
          const vr = dirX * erX + dirY * erY
          const vt = dirX * etX + dirY * etY
          const rawDeg = (Math.atan2(vr, Math.max(0.0001, vt)) * 180) / Math.PI
          // Gentle 2-degree magnetic snap to exact 0 deg horizontal so pure tangential drags feel crisp
          angle = Math.abs(rawDeg) < 2.0 ? 0 : Math.max(LIMITS.angleMin, Math.min(LIMITS.angleMax, rawDeg))
        }

        store.applyLaunchConfig({ velocity: vMag, angle }, { pause: true })
      } else if (dragTarget === 'satellite') {
        const hitKm: Vec2 = { x: hit.x * R, y: hit.y * R }
        const params = stateVectorToLaunchParams(hitKm, ctrl.currentV)
        const clampedAlt = Math.max(
          LIMITS.altitudeMin,
          Math.min(LIMITS.altitudeMax, params.altitude)
        )
        store.applyLaunchConfig(
          { altitude: clampedAlt, azimuth: params.azimuth },
          { pause: true }
        )
      }
    }

    const handleUp = () => {
      setDragTarget(null)
      onDragStateChange(false)
    }

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleUp)
    }
  }, [dragTarget, camera, gl, onDragStateChange, experimentLockAngleZero])

  // Pause automatically when browser tab is hidden and discard wall-clock gap
  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden && useSimStore.getState().playing) {
        useSimStore.getState().setPlaying(false)
      }
    }
    document.addEventListener('visibilitychange', onVisChange)
    return () => document.removeEventListener('visibilitychange', onVisChange)
  }, [])

  // Timers for 10 Hz telemetry publishing & adaptive quality monitoring
  const lastTelemetryPubRef = useRef(0)
  const lastLabelPubRef = useRef(0)
  const frameTimeEmaRef = useRef(16.6)
  const slowDurationRef = useRef(0)

  const handleVelocityPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (experimentDragLock === 'locked') return
    e.stopPropagation()
    setDragTarget('velocity')
    onDragStateChange(true)
    const store = useSimStore.getState()
    if (store.playing) store.setPlaying(false)
    if (!store.seenDragHint) store.dismissDragHint()
  }

  const handleSatellitePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (experimentDragLock !== 'none') return
    const store = useSimStore.getState()
    if (store.playing || store.hasLaunched) return
    e.stopPropagation()
    setDragTarget('satellite')
    onDragStateChange(true)
    if (!store.seenDragHint) store.dismissDragHint()
  }

  useFrame((state, delta) => {
    const dtClamped = Math.min(delta, 0.05)
    const store = useSimStore.getState()
    const ctrl = getSimController()

    // Adaptive rendering quality monitor (steps down visual complexity only under sustained slow frames)
    if (!document.hidden && delta > 0 && delta < 0.25) {
      const ms = delta * 1000
      frameTimeEmaRef.current = frameTimeEmaRef.current * 0.92 + ms * 0.08
      if (frameTimeEmaRef.current > 28) {
        slowDurationRef.current += dtClamped
        if (slowDurationRef.current > 2.5) {
          slowDurationRef.current = 0
          if (store.qualityTier === 'high') {
            store.setQualityTier('balanced')
          } else if (store.qualityTier === 'balanced') {
            store.setQualityTier('lite')
          }
        }
      } else {
        slowDurationRef.current = Math.max(0, slowDurationRef.current - dtClamped * 0.5)
      }
    }

    // Advance imperative physics simulation when playing
    let forcePublish = false
    if (store.playing && !ctrl.impacted) {
      const events = ctrl.step(dtClamped * store.timeWarp)
      for (const ev of events) {
        if (ev.type === 'impact') {
          store.setPlaying(false)
          store.announce('Satellite reached Earth surface.')
          forcePublish = true
        } else if (ev.type === 'lap') {
          store.announce(`Completed orbit lap ${ev.laps}.`)
          if (ev.laps === 1 && !store.seenLapPrompt) {
            store.triggerLapPrompt()
          }
          forcePublish = true
        }
      }
    }

    // Publish telemetry to React/Zustand at 10 Hz (or immediately on discrete events)
    const nowMs = state.clock.elapsedTime * 1000
    if (forcePublish || nowMs - lastTelemetryPubRef.current >= 100) {
      lastTelemetryPubRef.current = nowMs
      if (store.playing || forcePublish) {
        store.publishTelemetry(ctrl.getTelemetrySnapshot())
      }
    }

    // --- Update Three.js geometries directly (0 React renders!) ---
    const satX = ctrl.currentR.x / R
    const satY = ctrl.currentR.y / R
    const satPos = new THREE.Vector3(satX, satY, 0)
    const camDist = camera.position.distanceTo(satPos)
    const markerScale = Math.max(0.024, Math.min(0.38, camDist * 0.0125))

    // Satellite screen-space legible marker
    if (satGroupRef.current) {
      satGroupRef.current.position.set(satX, satY, 0)
      satGroupRef.current.scale.setScalar(markerScale)
    }

    // Companion satellite (for 'compare' experiment)
    if (compSatGroupRef.current) {
      if (ctrl.companionR) {
        const cx = ctrl.companionR.x / R
        const cy = ctrl.companionR.y / R
        const cDist = camera.position.distanceTo(new THREE.Vector3(cx, cy, 0))
        compSatGroupRef.current.visible = true
        compSatGroupRef.current.position.set(cx, cy, 0)
        compSatGroupRef.current.scale.setScalar(Math.max(0.028, Math.min(0.42, cDist * 0.0145)))
      } else {
        compSatGroupRef.current.visible = false
      }
    }

    // Predicted path geometry
    if (predictedGeoRef.current) {
      const pts = ctrl.predictedPath.points
      const count = Math.min(pts.length, MAX_LINE_VERTS)
      for (let i = 0; i < count; i++) {
        predictedBuf[i * 3] = pts[i].x / R
        predictedBuf[i * 3 + 1] = pts[i].y / R
        predictedBuf[i * 3 + 2] = 0
      }
      predictedGeoRef.current.attributes.position.needsUpdate = true
      predictedGeoRef.current.setDrawRange(0, count)
      const mat = predictedLine.material as THREE.LineBasicMaterial
      mat.color.set(
        ctrl.currentAnalysis.kind === 'impact' || ctrl.currentAnalysis.kind === 'gravity-off-impact'
          ? '#ff6161'
          : ctrl.currentGravityOn
            ? '#64c8ff'
            : '#ffc533'
      )
      mat.opacity = 1.0
    }

    // Open-path continuation arrowhead
    if (contHeadGeoRef.current) {
      const pp = ctrl.predictedPath
      if (pp.clipped && pp.continuationDir && pp.points.length >= 2) {
        const end = pp.points[pp.points.length - 1]
        const ex = end.x / R
        const ey = end.y / R
        const dx = pp.continuationDir.x
        const dy = pp.continuationDir.y
        const px = -dy
        const py = dx
        const sz = Math.max(0.18, Math.hypot(ex, ey) * 0.032)
        contHeadBuf[0] = ex - dx * sz + px * sz * 0.55
        contHeadBuf[1] = ey - dy * sz + py * sz * 0.55
        contHeadBuf[2] = 0
        contHeadBuf[3] = ex
        contHeadBuf[4] = ey
        contHeadBuf[5] = 0
        contHeadBuf[6] = ex - dx * sz - px * sz * 0.55
        contHeadBuf[7] = ey - dy * sz - py * sz * 0.55
        contHeadBuf[8] = 0
        contHeadGeoRef.current.attributes.position.needsUpdate = true
        contHeadLine.visible = store.overlays.predictedPath
      } else {
        contHeadLine.visible = false
      }
    }

    // Companion predicted path
    if (compPathGeoRef.current) {
      if (ctrl.companionPath && ctrl.companionPath.points.length >= 2) {
        const pts = ctrl.companionPath.points
        const count = Math.min(pts.length, 600)
        for (let i = 0; i < count; i++) {
          compPathBuf[i * 3] = pts[i].x / R
          compPathBuf[i * 3 + 1] = pts[i].y / R
          compPathBuf[i * 3 + 2] = 0
        }
        compPathGeoRef.current.attributes.position.needsUpdate = true
        compPathGeoRef.current.setDrawRange(0, count)
        compPathLine.visible = true
      } else {
        compPathLine.visible = false
      }
    }

    // Reference circular arc (shown when gravity switched off in 'gravity' experiment)
    if (refPathGeoRef.current) {
      if (ctrl.referencePath && ctrl.referencePath.points.length >= 2) {
        const pts = ctrl.referencePath.points
        const count = Math.min(pts.length, 600)
        for (let i = 0; i < count; i++) {
          refPathBuf[i * 3] = pts[i].x / R
          refPathBuf[i * 3 + 1] = pts[i].y / R
          refPathBuf[i * 3 + 2] = 0
        }
        refPathGeoRef.current.attributes.position.needsUpdate = true
        refPathGeoRef.current.setDrawRange(0, count)
        refPathLine.computeLineDistances()
        refPathLine.visible = true
      } else {
        refPathLine.visible = false
      }
    }

    // Live flight trail
    if (trailGeoRef.current) {
      const trailPts = ctrl.getOrderedTrailPoints()
      const count = Math.min(trailPts.length, MAX_LINE_VERTS)
      for (let i = 0; i < count; i++) {
        trailBuf[i * 3] = trailPts[i].x / R
        trailBuf[i * 3 + 1] = trailPts[i].y / R
        trailBuf[i * 3 + 2] = 0.002
      }
      trailGeoRef.current.attributes.position.needsUpdate = true
      trailGeoRef.current.setDrawRange(0, store.hasLaunched ? count : 0)
    }

    // Radius line
    if (radiusGeoRef.current) {
      radiusBuf[0] = 0
      radiusBuf[1] = 0
      radiusBuf[2] = 0
      radiusBuf[3] = satX
      radiusBuf[4] = satY
      radiusBuf[5] = 0
      radiusGeoRef.current.attributes.position.needsUpdate = true
      if (store.overlays.radiusLine) {
        radiusLine.computeLineDistances()
      }
    }

    // Velocity vector & draggable arrow handle
    const vMag = Math.hypot(ctrl.currentV.x, ctrl.currentV.y)
    // Scale velocity arrow smoothly with camera distance so it's always comfortable to grab
    const velScale = Math.max(0.044, Math.min(0.42, camDist * 0.0102))
    velScaleRef.current = velScale
    const arrowLen = Math.max(0.11, vMag * velScale)
    const vDirX = vMag > 1e-9 ? ctrl.currentV.x / vMag : -satY / Math.max(1e-6, Math.hypot(satX, satY))
    const vDirY = vMag > 1e-9 ? ctrl.currentV.y / vMag : satX / Math.max(1e-6, Math.hypot(satX, satY))
    const tipX = satX + vDirX * arrowLen
    const tipY = satY + vDirY * arrowLen

    const showVel = store.overlays.velocity || (!store.hasLaunched && experimentDragLock !== 'locked')
    velShaftLine.visible = showVel
    if (velShaftGeoRef.current && showVel) {
      velShaftBuf[0] = satX
      velShaftBuf[1] = satY
      velShaftBuf[2] = 0.004
      velShaftBuf[3] = tipX
      velShaftBuf[4] = tipY
      velShaftBuf[5] = 0.004
      velShaftGeoRef.current.attributes.position.needsUpdate = true
    }
    if (velHeadGroupRef.current) {
      velHeadGroupRef.current.visible = showVel
      velHeadGroupRef.current.position.set(tipX, tipY, 0.005)
      velHeadGroupRef.current.rotation.set(0, 0, Math.atan2(vDirY, vDirX) - Math.PI / 2)
      velHeadGroupRef.current.scale.setScalar(markerScale * 1.15)
    }
    if (velHandleGroupRef.current) {
      velHandleGroupRef.current.visible = showVel && experimentDragLock !== 'locked'
      velHandleGroupRef.current.position.set(tipX, tipY, 0.006)
      velHandleGroupRef.current.scale.setScalar(
        markerScale * (dragTarget === 'velocity' ? 2.35 : hoverTarget === 'velocity' ? 2.1 : 1.8)
      )
    }

    // Gravity vector (amber shaft + distinct open chevron arrowhead pointing toward Earth center)
    const showGrav = store.overlays.gravity && ctrl.currentGravityOn
    gravShaftLine.visible = showGrav
    gravHeadLine.visible = showGrav
    let gravTipWorld: THREE.Vector3 | null = null
    if (showGrav && gravShaftGeoRef.current && gravHeadGeoRef.current) {
      const rNorm = Math.max(1e-6, Math.hypot(satX, satY))
      const gx = -satX / rNorm
      const gy = -satY / rNorm
      const gLen = Math.min(rNorm - 1.03, Math.max(0.14, (ctrl.currentAnalysis.acceleration / 9.8) * camDist * 0.065))
      const gTipX = satX + gx * Math.max(0.08, gLen)
      const gTipY = satY + gy * Math.max(0.08, gLen)
      gravTipWorld = new THREE.Vector3(gTipX, gTipY, 0.004)

      gravShaftBuf[0] = satX
      gravShaftBuf[1] = satY
      gravShaftBuf[2] = 0.004
      gravShaftBuf[3] = gTipX
      gravShaftBuf[4] = gTipY
      gravShaftBuf[5] = 0.004
      gravShaftGeoRef.current.attributes.position.needsUpdate = true

      // Open chevron wings
      const chev = markerScale * 1.6
      const px = -gy
      const py = gx
      gravHeadBuf[0] = gTipX - gx * chev + px * chev * 0.6
      gravHeadBuf[1] = gTipY - gy * chev + py * chev * 0.6
      gravHeadBuf[2] = 0.004
      gravHeadBuf[3] = gTipX
      gravHeadBuf[4] = gTipY
      gravHeadBuf[5] = 0.004
      gravHeadBuf[6] = gTipX - gx * chev - px * chev * 0.6
      gravHeadBuf[7] = gTipY - gy * chev - py * chev * 0.6
      gravHeadBuf[8] = 0.004
      gravHeadGeoRef.current.attributes.position.needsUpdate = true
    }

    // Impact surface crossing marker (lifted slightly proud of unit sphere so Earth never z-clips it)
    const impPt = ctrl.predictedPath.impactPoint
    if (impactGroupRef.current) {
      if (impPt && store.overlays.predictedPath) {
        const ix = (impPt.x / R) * 1.012
        const iy = (impPt.y / R) * 1.012
        impactGroupRef.current.visible = true
        impactGroupRef.current.position.set(ix, iy, 0.016)
        impactGroupRef.current.scale.setScalar(markerScale * 1.15)
      } else {
        impactGroupRef.current.visible = false
      }
    }

    // Reachable apsides markers (hidden when unreachable!)
    const periPt = ctrl.currentAnalysis.periPoint
    const apoPt = ctrl.currentAnalysis.apoPoint
    if (periGroupRef.current) {
      if (store.overlays.apsides && periPt) {
        periGroupRef.current.visible = true
        periGroupRef.current.position.set(periPt.x / R, periPt.y / R, 0.006)
        periGroupRef.current.scale.setScalar(markerScale * 0.9)
      } else {
        periGroupRef.current.visible = false
      }
    }
    if (apoGroupRef.current) {
      if (store.overlays.apsides && apoPt) {
        apoGroupRef.current.visible = true
        apoGroupRef.current.position.set(apoPt.x / R, apoPt.y / R, 0.006)
        apoGroupRef.current.scale.setScalar(markerScale * 0.9)
      } else {
        apoGroupRef.current.visible = false
      }
    }

    // Project clean screen-space scientific labels at 30 Hz (zero DOM layout thrash)
    if (nowMs - lastLabelPubRef.current >= 33) {
      lastLabelPubRef.current = nowMs
      const labels: ScreenLabelItem[] = []

      if (showVel) {
        const p = projectToScreen(new THREE.Vector3(tipX, tipY, 0), camera, size.width, size.height)
        labels.push({
          id: 'vel',
          text: `v ${vMag.toFixed(2)} km/s`,
          x: p.x + 12,
          y: p.y - 12,
          color: '#59d499',
          visible: p.visible,
        })
      }

      if (showGrav && gravTipWorld) {
        const p = projectToScreen(gravTipWorld, camera, size.width, size.height)
        labels.push({
          id: 'grav',
          text: `g ${ctrl.currentAnalysis.acceleration.toFixed(2)} m/s²`,
          x: p.x + 10,
          y: p.y + 8,
          color: '#ffc533',
          visible: p.visible,
        })
      }

      if (impPt && store.overlays.predictedPath) {
        const p = projectToScreen(
          new THREE.Vector3((impPt.x / R) * 1.015, (impPt.y / R) * 1.015, 0.02),
          camera,
          size.width,
          size.height
        )
        labels.push({
          id: 'impact',
          text: 'Surface impact',
          x: p.x - 104,
          y: p.y - 26,
          color: '#ff6161',
          visible: p.visible,
        })
      }

      if (store.overlays.apsides && periPt) {
        const p = projectToScreen(
          new THREE.Vector3(periPt.x / R, periPt.y / R, 0),
          camera,
          size.width,
          size.height
        )
        labels.push({
          id: 'peri',
          text: `P · ${Math.round(ctrl.currentAnalysis.periAltitude ?? 0).toLocaleString()} km`,
          x: p.x + 10,
          y: p.y - 8,
          color: '#f4f4f6',
          visible: p.visible,
        })
      }

      if (store.overlays.apsides && apoPt) {
        const p = projectToScreen(
          new THREE.Vector3(apoPt.x / R, apoPt.y / R, 0),
          camera,
          size.width,
          size.height
        )
        labels.push({
          id: 'apo',
          text: `A · ${Math.round(ctrl.currentAnalysis.apoAltitude ?? 0).toLocaleString()} km`,
          x: p.x + 10,
          y: p.y - 8,
          color: '#f4f4f6',
          visible: p.visible,
        })
      }

      if (store.overlays.radiusLine) {
        const p = projectToScreen(
          new THREE.Vector3(satX * 0.52, satY * 0.52, 0),
          camera,
          size.width,
          size.height
        )
        labels.push({
          id: 'radius',
          text: `r = ${Math.round(Math.hypot(ctrl.currentR.x, ctrl.currentR.y)).toLocaleString()} km`,
          x: p.x + 8,
          y: p.y + 8,
          color: '#cdcdcd',
          visible: p.visible,
        })
      }

      if (ctrl.companionR) {
        const p = projectToScreen(
          new THREE.Vector3(ctrl.companionR.x / R, ctrl.companionR.y / R, 0),
          camera,
          size.width,
          size.height
        )
        labels.push({
          id: 'companion',
          text: 'Outer sat',
          x: p.x + 10,
          y: p.y - 10,
          color: '#ffc533',
          visible: p.visible,
        })
      }

      // Ghost path speed labels (so dashed paths are self-describing even without color)
      ghostLines.forEach((g, idx) => {
        if (g.points.length > 4) {
          const mid = g.points[Math.floor(g.points.length * (0.55 + idx * 0.08) % 0.92)]
          const p = projectToScreen(
            new THREE.Vector3(mid.x / R, mid.y / R, 0),
            camera,
            size.width,
            size.height
          )
          labels.push({
            id: `ghost-${g.id}`,
            text: g.label,
            x: p.x + 10,
            y: p.y - 6,
            color: '#9c9c9d',
            visible: p.visible,
          })
        }
      })

      // Lightweight screen-space vertical de-overlapping so nearby labels never stack
      const visibleLabels = labels.filter((l) => l.visible)
      for (let i = 0; i < visibleLabels.length; i++) {
        for (let j = 0; j < i; j++) {
          const a = visibleLabels[j]
          const b = visibleLabels[i]
          if (Math.abs(a.x - b.x) < 92 && Math.abs(a.y - b.y) < 22) {
            b.y = a.y + 22
          }
        }
      }

      onLabelsUpdate(labels)
    }
  })

  return (
    <group>
      {/* Predicted path */}
      {overlays.predictedPath && <primitive object={predictedLine} renderOrder={4} />}
      <primitive object={contHeadLine} renderOrder={4} />

      {/* Dashed ghost paths */}
      {ghostLines.map((g) => (
        <primitive key={g.id} object={g.line} renderOrder={4} />
      ))}

      {/* Companion orbit & reference arc */}
      <primitive object={compPathLine} renderOrder={4} />
      <primitive object={refPathLine} renderOrder={4} />

      {/* Live flight trail */}
      {overlays.trail && <primitive object={trailLine} renderOrder={5} />}

      {/* Radius line */}
      {overlays.radiusLine && <primitive object={radiusLine} renderOrder={4} />}

      {/* Velocity vector shaft + filled cone arrowhead + interactive grab ring */}
      <primitive object={velShaftLine} renderOrder={6} />
      <group ref={velHeadGroupRef} renderOrder={7}>
        <mesh position={[0, 0.35, 0]}>
          <coneGeometry args={[0.42, 1.15, 16]} />
          <meshBasicMaterial color="#59d499" />
        </mesh>
      </group>
      <group
        ref={velHandleGroupRef}
        onPointerDown={handleVelocityPointerDown}
        onPointerOver={(e) => {
          if (experimentDragLock === 'locked') return
          e.stopPropagation()
          setHoverTarget('velocity')
        }}
        onPointerOut={() => setHoverTarget((h) => (h === 'velocity' ? null : h))}
        renderOrder={8}
      >
        {/* Forgiving transparent hit target for mouse and touch */}
        <mesh>
          <circleGeometry args={[1.15, 24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <ringGeometry args={[0.38, 0.56, 28]} />
          <meshBasicMaterial
            color={dragTarget === 'velocity' || hoverTarget === 'velocity' ? '#ffffff' : '#59d499'}
            transparent
            opacity={dragTarget === 'velocity' ? 0.95 : hoverTarget === 'velocity' ? 0.85 : 0.45}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Gravity vector (amber shaft + distinct open chevron arrowhead) */}
      <primitive object={gravShaftLine} renderOrder={6} />
      <primitive object={gravHeadLine} renderOrder={6} />

      {/* Primary satellite marker (draggable when paused) */}
      <group
        ref={satGroupRef}
        onPointerDown={handleSatellitePointerDown}
        onPointerOver={(e) => {
          if (experimentDragLock !== 'none' || useSimStore.getState().hasLaunched) return
          e.stopPropagation()
          setHoverTarget('satellite')
        }}
        onPointerOut={() => setHoverTarget((h) => (h === 'satellite' ? null : h))}
        renderOrder={9}
      >
        <mesh>
          <sphereGeometry args={[0.52, 18, 18]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh>
          <ringGeometry args={[0.78, 1.02, 28]} />
          <meshBasicMaterial color="#57c1ff" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Companion satellite marker (for compare experiment) */}
      <group ref={compSatGroupRef} visible={false} renderOrder={9}>
        <mesh>
          <sphereGeometry args={[0.52, 16, 16]} />
          <meshBasicMaterial color="#ffc533" />
        </mesh>
        <mesh>
          <ringGeometry args={[0.78, 1.02, 24]} />
          <meshBasicMaterial color="#ffc533" transparent opacity={0.78} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Surface impact marker (red ring + X) */}
      <group ref={impactGroupRef} visible={false} renderOrder={8}>
        <mesh>
          <ringGeometry args={[0.62, 0.88, 24]} />
          <meshBasicMaterial color="#ff6161" side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <planeGeometry args={[1.1, 0.16]} />
          <meshBasicMaterial color="#ff6161" side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[0, 0, -Math.PI / 4]}>
          <planeGeometry args={[1.1, 0.16]} />
          <meshBasicMaterial color="#ff6161" side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Perigee diamond marker */}
      <group ref={periGroupRef} visible={false} renderOrder={7}>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <planeGeometry args={[0.7, 0.7]} />
          <meshBasicMaterial color="#f4f4f6" side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Apogee diamond marker */}
      <group ref={apoGroupRef} visible={false} renderOrder={7}>
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <ringGeometry args={[0.35, 0.58, 4]} />
          <meshBasicMaterial color="#f4f4f6" side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}
