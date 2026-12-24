import { create } from 'zustand'
import { presets, speeds } from '../physics/orbit'
import {
  DEFAULT_LAUNCH_CONFIG,
  LIMITS,
  normalizeAzimuth,
  type LaunchConfig,
} from '../physics/propagator'
import {
  SimulationController,
  type TelemetrySnapshot,
} from '../physics/simulation'
import {
  isStorageUnavailable,
  loadPrefs,
  loadProgress,
  savePrefs,
  saveProgress,
} from './storage'

export type PresetKey = keyof typeof presets | 'Custom'
export type TimeWarp = 1 | 10 | 100 | 500 | 1000 | 10000
export type CameraMode = 'default' | 'top-down' | 'follow'
export type CameraCommandType = 'zoom-in' | 'zoom-out' | 'fit' | 'top-down' | 'reset'
export type QualityTier = 'high' | 'balanced' | 'lite'

export interface OverlaysState {
  predictedPath: boolean
  trail: boolean
  velocity: boolean
  gravity: boolean
  apsides: boolean
  radiusLine: boolean
  stars: boolean
}

// Single imperative physics controller outside React render tree
let controllerSingleton: SimulationController | null = null
export function getSimController(): SimulationController {
  if (!controllerSingleton) {
    controllerSingleton = new SimulationController(DEFAULT_LAUNCH_CONFIG)
  }
  return controllerSingleton
}

export const TIME_WARPS: readonly TimeWarp[] = [1, 10, 100, 500, 1000, 10000]

interface SimStoreState {
  launchConfig: LaunchConfig
  activePreset: PresetKey
  playing: boolean
  hasLaunched: boolean
  timeWarp: TimeWarp
  keepPriorPaths: boolean
  ghostCount: number

  overlays: OverlaysState
  telemetry: TelemetrySnapshot

  // Camera & presentation
  cameraMode: CameraMode
  cinematic: boolean
  cameraCommand: { id: number; type: CameraCommandType } | null
  qualityTier: QualityTier
  webglFallback: boolean

  // First-minute guidance & accessibility announcements
  seenDragHint: boolean
  seenLapPrompt: boolean
  lapPromptVisible: boolean
  impactHintDismissed: boolean
  statusAnnouncement: string
  toast: { id: number; text: string; tone?: 'info' | 'warning' } | null
  storageNotice: boolean

  // Modals & responsive panels
  paletteOpen: boolean
  helpOpen: boolean
  tabletTab: 'controls' | 'telemetry'
  tabletPanelOpen: boolean
  mobileTab: 'controls' | 'telemetry' | 'view'
  mobileSheetExpanded: boolean

  // Experiment progress
  completedExperiments: string[]
  hydratedStorage: boolean

  // Actions
  hydrateFromStorage: () => void
  applyLaunchConfig: (
    partial: Partial<LaunchConfig>,
    options?: { preset?: PresetKey; recordGhost?: boolean; pause?: boolean }
  ) => void
  selectPreset: (name: keyof typeof presets) => void
  setCircularShortcut: () => void
  setEscapeShortcut: () => void
  launch: () => void
  togglePlay: () => void
  setPlaying: (playing: boolean) => void
  setTimeWarp: (warp: TimeWarp) => void
  reset: () => void
  rewindPrevious: () => void
  stepOnce: () => void
  toggleGravityMidFlight: (keepReferenceArc?: boolean) => void
  setKeepPriorPaths: (keep: boolean) => void
  clearHistory: () => void
  toggleOverlay: (key: keyof OverlaysState) => void
  setOverlay: (key: keyof OverlaysState, value: boolean) => void
  publishTelemetry: (snap: TelemetrySnapshot) => void
  issueCameraCommand: (type: CameraCommandType) => void
  setCameraMode: (mode: CameraMode) => void
  setCinematic: (cinematic: boolean) => void
  setQualityTier: (tier: QualityTier) => void
  setWebglFallback: (fallback: boolean) => void
  dismissDragHint: () => void
  triggerLapPrompt: () => void
  dismissLapPrompt: () => void
  dismissImpactHint: () => void
  announce: (msg: string) => void
  showToast: (text: string, tone?: 'info' | 'warning') => void
  clearToast: () => void
  setPaletteOpen: (open: boolean) => void
  setHelpOpen: (open: boolean) => void
  setTabletTab: (tab: 'controls' | 'telemetry') => void
  setTabletPanelOpen: (open: boolean) => void
  setMobileTab: (tab: 'controls' | 'telemetry' | 'view') => void
  setMobileSheetExpanded: (expanded: boolean) => void
  markExperimentComplete: (id: string) => void
}

function clampConfig(cfg: LaunchConfig): LaunchConfig {
  return {
    altitude: Math.max(LIMITS.altitudeMin, Math.min(LIMITS.altitudeMax, cfg.altitude)),
    velocity: Math.max(LIMITS.velocityMin, Math.min(LIMITS.velocityMax, cfg.velocity)),
    angle: Math.max(LIMITS.angleMin, Math.min(LIMITS.angleMax, cfg.angle)),
    mass: Math.max(LIMITS.massMin, Math.min(LIMITS.massMax, cfg.mass)),
    gravityOn: Boolean(cfg.gravityOn),
    azimuth: normalizeAzimuth(cfg.azimuth),
  }
}

let cmdCounter = 0
let toastCounter = 0

export const useSimStore = create<SimStoreState>((set, get) => ({
  launchConfig: { ...DEFAULT_LAUNCH_CONFIG },
  activePreset: 'ISS',
  playing: false,
  hasLaunched: false,
  timeWarp: 100,
  keepPriorPaths: false,
  ghostCount: 0,

  overlays: {
    predictedPath: true,
    trail: true,
    velocity: true,
    gravity: false,
    apsides: false, // keep initial view minimal; user can enable in Overlays
    radiusLine: false,
    stars: true,
  },
  telemetry: getSimController().getTelemetrySnapshot(),

  cameraMode: 'default',
  cinematic: false,
  cameraCommand: null,
  qualityTier: 'high',
  webglFallback: false,

  seenDragHint: false,
  seenLapPrompt: false,
  lapPromptVisible: false,
  impactHintDismissed: false,
  statusAnnouncement: '',
  toast: null,
  storageNotice: false,

  paletteOpen: false,
  helpOpen: false,
  tabletTab: 'controls',
  tabletPanelOpen: true,
  mobileTab: 'controls',
  mobileSheetExpanded: false,

  completedExperiments: [],
  hydratedStorage: false,

  hydrateFromStorage: () => {
    if (get().hydratedStorage) return
    const progress = loadProgress()
    const prefs = loadPrefs()
    set((s) => ({
      hydratedStorage: true,
      completedExperiments: progress.completedExperiments,
      seenDragHint: prefs.seenDragHint,
      seenLapPrompt: prefs.seenLapPrompt,
      overlays: { ...s.overlays, stars: prefs.showStars },
      storageNotice: isStorageUnavailable(),
    }))
  },

  applyLaunchConfig: (partial, options) => {
    const state = get()
    const ctrl = getSimController()
    const nextCfg = clampConfig({ ...state.launchConfig, ...partial })
    const shouldRecordGhost =
      options?.recordGhost ?? (state.keepPriorPaths && state.hasLaunched)

    ctrl.resetToLaunch(nextCfg, shouldRecordGhost)
    const snap = ctrl.getTelemetrySnapshot()

    set({
      launchConfig: nextCfg,
      activePreset: options?.preset ?? 'Custom',
      playing: options?.pause === false ? state.playing : false,
      hasLaunched: false,
      ghostCount: ctrl.ghostPaths.length,
      telemetry: snap,
      impactHintDismissed: false,
      lapPromptVisible: false,
    })
  },

  selectPreset: (name) => {
    const alt = presets[name]
    const circ = speeds(alt, 1).circular
    get().applyLaunchConfig(
      {
        altitude: alt,
        velocity: circ,
        angle: 0,
        mass: 1,
        gravityOn: true,
      },
      { preset: name, pause: true }
    )
    get().issueCameraCommand('fit')
    get().announce(`Preset ${name} selected: ${alt.toLocaleString()} km circular orbit.`)
  },

  setCircularShortcut: () => {
    const { launchConfig } = get()
    const circ = speeds(launchConfig.altitude, launchConfig.mass).circular
    if (circ > LIMITS.velocityMax) return
    get().applyLaunchConfig({ velocity: circ, angle: 0 }, { pause: true })
    get().announce(`Speed set to circular orbit: ${circ.toFixed(3)} km/s.`)
  },

  setEscapeShortcut: () => {
    const { launchConfig } = get()
    const esc = speeds(launchConfig.altitude, launchConfig.mass).escape
    if (esc > LIMITS.velocityMax) return
    get().applyLaunchConfig({ velocity: esc, angle: 0 }, { pause: true })
    get().announce(`Speed set to escape threshold: ${esc.toFixed(3)} km/s.`)
  },

  launch: () => {
    const state = get()
    const ctrl = getSimController()
    if (state.telemetry.impacted) {
      ctrl.resetToLaunch(state.launchConfig, false)
    }
    if (!state.seenDragHint) {
      state.dismissDragHint()
    }
    set({
      playing: true,
      hasLaunched: true,
      telemetry: ctrl.getTelemetrySnapshot(),
    })
    get().announce('Satellite launched.')
  },

  togglePlay: () => {
    const state = get()
    if (state.playing) {
      set({ playing: false })
      get().announce('Simulation paused.')
    } else {
      state.launch()
    }
  },

  setPlaying: (playing) => set({ playing }),

  setTimeWarp: (warp) => {
    set({ timeWarp: warp })
    get().announce(`Simulation speed set to ${warp.toLocaleString()}x.`)
  },

  reset: () => {
    const ctrl = getSimController()
    ctrl.resetToLaunch(get().launchConfig, false)
    set({
      playing: false,
      hasLaunched: false,
      lapPromptVisible: false,
      telemetry: ctrl.getTelemetrySnapshot(),
    })
    get().announce('Simulation reset to launch point.')
  },

  rewindPrevious: () => {
    const ctrl = getSimController()
    const ok = ctrl.rewindPrevious()
    if (ok) {
      set({
        playing: false,
        telemetry: ctrl.getTelemetrySnapshot(),
      })
      get().announce('Rewound to previous recorded sample.')
    }
  },

  stepOnce: () => {
    const state = get()
    const ctrl = getSimController()
    const stepSimSec = Math.max(1, state.timeWarp * 0.25)
    ctrl.step(stepSimSec)
    set({
      playing: false,
      hasLaunched: true,
      telemetry: ctrl.getTelemetrySnapshot(),
    })
  },

  toggleGravityMidFlight: (keepReferenceArc = false) => {
    const state = get()
    const ctrl = getSimController()
    const nextGravity = !ctrl.currentGravityOn
    if (ctrl.simTime === 0 && !state.hasLaunched) {
      // Editing before launch updates launch config cleanly
      state.applyLaunchConfig({ gravityOn: nextGravity }, { pause: true })
    } else {
      ctrl.toggleGravityMidFlight(nextGravity, keepReferenceArc)
      set({
        telemetry: ctrl.getTelemetrySnapshot(),
        lapPromptVisible: false,
      })
    }
    get().announce(nextGravity ? 'Gravity restored.' : 'Gravity switched off.')
  },

  setKeepPriorPaths: (keep) => {
    set({ keepPriorPaths: keep })
  },

  clearHistory: () => {
    const ctrl = getSimController()
    ctrl.clearGhostPaths()
    set({ ghostCount: 0 })
    get().announce('Prior paths cleared.')
  },

  toggleOverlay: (key) => {
    const nextVal = !get().overlays[key]
    get().setOverlay(key, nextVal)
  },

  setOverlay: (key, value) => {
    set((s) => {
      const overlays = { ...s.overlays, [key]: value }
      if (key === 'stars') {
        savePrefs({
          seenDragHint: s.seenDragHint,
          seenLapPrompt: s.seenLapPrompt,
          showStars: value,
        })
      }
      return { overlays }
    })
  },

  publishTelemetry: (snap) => set({ telemetry: snap }),

  issueCameraCommand: (type) => {
    cmdCounter += 1
    set((s) => ({
      cameraMode: type === 'top-down' ? 'top-down' : type === 'reset' ? 'default' : s.cameraMode === 'follow' && type !== 'zoom-in' && type !== 'zoom-out' ? 'default' : s.cameraMode,
      cameraCommand: { id: cmdCounter, type },
    }))
  },

  setCameraMode: (mode) => set({ cameraMode: mode }),

  setCinematic: (cinematic) => {
    set({ cinematic })
    get().announce(cinematic ? 'Cinematic mode enabled. Press Escape to restore interface.' : 'Interface restored.')
  },

  setQualityTier: (tier) => set({ qualityTier: tier }),
  setWebglFallback: (fallback) => set({ webglFallback: fallback }),

  dismissDragHint: () => {
    const s = get()
    if (s.seenDragHint) return
    savePrefs({
      seenDragHint: true,
      seenLapPrompt: s.seenLapPrompt,
      showStars: s.overlays.stars,
    })
    set({ seenDragHint: true })
  },

  triggerLapPrompt: () => {
    const s = get()
    if (s.seenLapPrompt) return
    set({ lapPromptVisible: true })
  },

  dismissLapPrompt: () => {
    const s = get()
    savePrefs({
      seenDragHint: s.seenDragHint,
      seenLapPrompt: true,
      showStars: s.overlays.stars,
    })
    set({ seenLapPrompt: true, lapPromptVisible: false })
  },

  dismissImpactHint: () => set({ impactHintDismissed: true }),

  announce: (msg) => set({ statusAnnouncement: msg }),

  showToast: (text, tone = 'info') => {
    toastCounter += 1
    set({ toast: { id: toastCounter, text, tone } })
  },

  clearToast: () => set({ toast: null }),

  setPaletteOpen: (open) => set({ paletteOpen: open }),
  setHelpOpen: (open) => set({ helpOpen: open }),
  setTabletTab: (tab) => set({ tabletTab: tab, tabletPanelOpen: true }),
  setTabletPanelOpen: (open) => set({ tabletPanelOpen: open }),
  setMobileTab: (tab) => set({ mobileTab: tab }),
  setMobileSheetExpanded: (expanded) => set({ mobileSheetExpanded: expanded }),

  markExperimentComplete: (id) => {
    const s = get()
    if (s.completedExperiments.includes(id)) return
    const next = [...s.completedExperiments, id]
    saveProgress(next)
    set({
      completedExperiments: next,
      storageNotice: isStorageUnavailable(),
    })
  },
}))
