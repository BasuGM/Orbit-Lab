'use client'

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { R } from '@/lib/physics/orbit'
import { getSimController, useSimStore } from '@/lib/store/useSimStore'

interface CameraRigProps {
  draggingHandle: boolean
  reducedMotion: boolean
  isGuidedExperiment?: boolean
}

interface TransitionState {
  active: boolean
  startTime: number
  duration: number
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  fromTarget: THREE.Vector3
  toTarget: THREE.Vector3
}

/**
 * Compute default camera distance so Earth (radius = 1) fills ~48-50% of the viewport height
 * on initial desktop view, adapting cleanly for narrow or short screens.
 * At vertical FOV 40 deg, visible world height is 2 * d * tan(20 deg) = 0.7279 * d,
 * so Earth diameter (2.0) spans 2.747 / d of viewport height -> d ≈ 5.6 yields ~49% height.
 */
function computeInitialDistance(
  viewportW: number,
  viewportH: number,
  unobstructedW: number,
  unobstructedH: number,
  fovDeg: number
): number {
  const fovRad = (fovDeg * Math.PI) / 180
  const halfTanY = Math.tan(fovRad / 2)
  const aspect = Math.max(0.4, viewportW / Math.max(1, viewportH))
  const halfTanX = halfTanY * aspect

  // Note: visible half-height = d * halfTanY, so Earth diameter / viewport height = 1 / (d * halfTanY).
  // Target Earth diameter ≈ 46–50% of viewport height (capped to 58% of unobstructed width or height).
  const usableFracY = Math.max(0.42, unobstructedH / Math.max(1, viewportH))
  const usableFracX = Math.max(0.36, unobstructedW / Math.max(1, viewportW))

  const targetDiamFracY = Math.min(0.48, 0.62 * usableFracY)
  const targetDiamFracX = Math.min(0.56, 0.60 * usableFracX)

  const distForHeight = 1 / (halfTanY * targetDiamFracY)
  const distForWidth = 1 / (halfTanX * targetDiamFracX)
  return Math.max(4.8, Math.min(12.5, Math.max(distForHeight, distForWidth)))
}

/**
 * Compute unobstructed canvas center offset in pixels relative to viewport center.
 */
function computeUnobstructedMetrics(
  w: number,
  h: number,
  cinematic: boolean,
  tabletPanelOpen: boolean,
  mobileSheetExpanded: boolean
) {
  if (cinematic) {
    return {
      offsetX: 0,
      offsetY: 0,
      usableW: w,
      usableH: h,
    }
  }

  const isShortLandscape = h <= 480
  const navH = isShortLandscape ? 48 : 64
  const bottomBarH = isShortLandscape ? 58 : 76

  if (w >= 1100 && !isShortLandscape) {
    // Desktop: left 288 + 24 = 312, right 248 + 24 = 272
    const leftInset = 312
    const rightInset = 272
    const topInset = navH + 24
    const bottomInset = bottomBarH + 16
    return {
      offsetX: (rightInset - leftInset) / 2, // negative shifts globe right into clear center
      offsetY: (bottomInset - topInset) / 2,
      usableW: Math.max(280, w - leftInset - rightInset),
      usableH: Math.max(240, h - topInset - bottomInset),
    }
  }

  if (w >= 700 || isShortLandscape) {
    // Tablet or short landscape: single collapsible left panel
    const leftInset = tabletPanelOpen ? 316 : 24
    const rightInset = 24
    const topInset = navH + 16
    const bottomInset = bottomBarH + 12
    return {
      offsetX: (rightInset - leftInset) / 2,
      offsetY: (bottomInset - topInset) / 2,
      usableW: Math.max(240, w - leftInset - rightInset),
      usableH: Math.max(200, h - topInset - bottomInset),
    }
  }

  // Mobile (< 700px): bottom sheet below; reframe Earth comfortably in the upper clear area
  const sheetH = mobileSheetExpanded ? Math.min(h * 0.56, 440) : 132
  const topInset = navH + 8
  const bottomInset = sheetH + 12
  return {
    offsetX: 0,
    offsetY: (bottomInset - topInset) / 2, // positive shifts globe UP above bottom sheet
    usableW: Math.max(240, w - 24),
    usableH: Math.max(180, h - topInset - bottomInset),
  }
}

export function CameraRig({ draggingHandle, reducedMotion }: CameraRigProps) {
  const { camera, size, gl } = useThree()
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const initializedRef = useRef(false)

  const cameraCommand = useSimStore((s) => s.cameraCommand)
  const cameraMode = useSimStore((s) => s.cameraMode)
  const cinematic = useSimStore((s) => s.cinematic)
  const tabletPanelOpen = useSimStore((s) => s.tabletPanelOpen)
  const mobileSheetExpanded = useSimStore((s) => s.mobileSheetExpanded)

  const transRef = useRef<TransitionState>({
    active: false,
    startTime: 0,
    duration: 860,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  })

  const startTransition = (toPos: THREE.Vector3, toTarget: THREE.Vector3, durationMs = 860) => {
    const controls = controlsRef.current
    if (!controls) return
    if (reducedMotion || durationMs <= 0) {
      camera.position.copy(toPos)
      controls.target.copy(toTarget)
      controls.update()
      transRef.current.active = false
      return
    }
    transRef.current = {
      active: true,
      startTime: performance.now(),
      duration: durationMs,
      fromPos: camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: controls.target.clone(),
      toTarget: toTarget.clone(),
    }
  }

  // Interrupt active camera transition immediately on any user pointer or wheel input
  useEffect(() => {
    const dom = gl.domElement
    const cancel = () => {
      if (transRef.current.active) {
        transRef.current.active = false
      }
      if (useSimStore.getState().cameraMode === 'follow') {
        useSimStore.getState().setCameraMode('default')
      }
    }
    dom.addEventListener('pointerdown', cancel, { passive: true })
    dom.addEventListener('wheel', cancel, { passive: true })
    return () => {
      dom.removeEventListener('pointerdown', cancel)
      dom.removeEventListener('wheel', cancel)
    }
  }, [gl])

  // Apply unobstructed view offset cleanly whenever viewport or panel state changes
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera
    const m = computeUnobstructedMetrics(
      size.width,
      size.height,
      cinematic,
      tabletPanelOpen,
      mobileSheetExpanded
    )
    persp.setViewOffset(size.width, size.height, m.offsetX, m.offsetY, size.width, size.height)
    persp.updateProjectionMatrix()

    if (!initializedRef.current) {
      initializedRef.current = true
      const dist = computeInitialDistance(size.width, size.height, m.usableW, m.usableH, persp.fov)
      // Gentle north-front 3D perspective so 1-2 o'clock launch & impact arcs stay on the visible front hemisphere
      const dir = new THREE.Vector3(0.04, 0.16, 0.986).normalize()
      persp.position.copy(dir.multiplyScalar(dist))
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0)
        controlsRef.current.update()
      }
    }
  }, [camera, size.width, size.height, cinematic, tabletPanelOpen, mobileSheetExpanded])

  // Handle imperative camera toolbar & keyboard commands
  const lastCmdIdRef = useRef(0)
  useEffect(() => {
    if (!cameraCommand || cameraCommand.id === lastCmdIdRef.current) return
    lastCmdIdRef.current = cameraCommand.id
    const controls = controlsRef.current
    if (!controls) return

    const persp = camera as THREE.PerspectiveCamera
    const m = computeUnobstructedMetrics(
      size.width,
      size.height,
      cinematic,
      tabletPanelOpen,
      mobileSheetExpanded
    )

    const currentOffset = camera.position.clone().sub(controls.target)
    const currentDist = Math.max(1.6, currentOffset.length())

    if (cameraCommand.type === 'zoom-in') {
      const nextDist = Math.max(1.85, currentDist * 0.72)
      const toPos = controls.target.clone().add(currentOffset.normalize().multiplyScalar(nextDist))
      startTransition(toPos, controls.target.clone(), 420)
    } else if (cameraCommand.type === 'zoom-out') {
      const nextDist = Math.min(85, currentDist * 1.42)
      const toPos = controls.target.clone().add(currentOffset.normalize().multiplyScalar(nextDist))
      startTransition(toPos, controls.target.clone(), 420)
    } else if (cameraCommand.type === 'reset') {
      const dist = computeInitialDistance(size.width, size.height, m.usableW, m.usableH, persp.fov)
      const dir = new THREE.Vector3(0.04, 0.16, 0.986).normalize()
      startTransition(dir.multiplyScalar(dist), new THREE.Vector3(0, 0, 0), 860)
    } else if (cameraCommand.type === 'top-down') {
      const toPos = new THREE.Vector3(0, 0, Math.max(4.4, currentDist))
      startTransition(toPos, new THREE.Vector3(0, 0, 0), 860)
    } else if (cameraCommand.type === 'fit') {
      const ctrl = getSimController()
      let maxExtent = 1.25
      const pts = ctrl.predictedPath.points
      const cap = ctrl.predictedPath.clipped ? Math.max(4.5, (Math.hypot(ctrl.currentR.x, ctrl.currentR.y) / R) * 2.4) : 45
      for (const p of pts) {
        const d = Math.hypot(p.x / R, p.y / R)
        if (d <= cap) maxExtent = Math.max(maxExtent, d)
      }
      if (ctrl.companionPath) {
        for (const p of ctrl.companionPath.points) {
          maxExtent = Math.max(maxExtent, Math.hypot(p.x / R, p.y / R))
        }
      }
      const fovRad = (persp.fov * Math.PI) / 180
      const halfTanY = Math.tan(fovRad / 2)
      const aspect = Math.max(0.4, size.width / Math.max(1, size.height))
      const halfTanX = halfTanY * aspect
      const usableFracY = Math.max(0.35, m.usableH / Math.max(1, size.height))
      const usableFracX = Math.max(0.32, m.usableW / Math.max(1, size.width))

      const fitDistY = (maxExtent * 1.28) / (halfTanY * usableFracY)
      const fitDistX = (maxExtent * 1.28) / (halfTanX * usableFracX)
      const targetDist = Math.max(4.4, Math.min(72, Math.max(fitDistY, fitDistX)))

      const dir = currentOffset.lengthSq() > 1e-4 ? currentOffset.normalize() : new THREE.Vector3(0.04, 0.16, 0.986).normalize()
      startTransition(dir.multiplyScalar(targetDist), new THREE.Vector3(0, 0, 0), 900)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraCommand])

  // Animate smooth transitions or Follow mode
  useFrame(() => {
    const controls = controlsRef.current
    if (!controls) return

    const tr = transRef.current
    if (tr.active) {
      const elapsed = performance.now() - tr.startTime
      const t = Math.min(1, elapsed / tr.duration)
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3)
      camera.position.lerpVectors(tr.fromPos, tr.toPos, ease)
      controls.target.lerpVectors(tr.fromTarget, tr.toTarget, ease)
      controls.update()
      if (t >= 1) {
        tr.active = false
      }
      return
    }

    if (cameraMode === 'follow' && !draggingHandle) {
      const ctrl = getSimController()
      const satPos = new THREE.Vector3(ctrl.currentR.x / R, ctrl.currentR.y / R, 0)
      const deltaTarget = satPos.clone().sub(controls.target).multiplyScalar(reducedMotion ? 1 : 0.14)
      controls.target.add(deltaTarget)
      camera.position.add(deltaTarget)
      controls.update()
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={!draggingHandle}
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      enablePan={true}
      minDistance={1.65}
      maxDistance={90}
      rotateSpeed={0.65}
      zoomSpeed={0.85}
    />
  )
}
