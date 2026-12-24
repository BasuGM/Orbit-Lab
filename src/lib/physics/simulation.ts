import { R, speeds } from './orbit.ts'
import {
  analyzeState,
  createSegment,
  DEFAULT_LAUNCH_CONFIG,
  describeOutcome,
  launchStateVector,
  propagateSegment,
  sampleSegmentPath,
  type LaunchConfig,
  type OrbitKind,
  type PropagationSegment,
  type SampledPath,
  type StateAnalysis,
  type Vec2,
} from './propagator.ts'

export interface GhostPath {
  id: string
  label: string
  points: Vec2[]
  closed: boolean
  impactPoint: Vec2 | null
  kind: OrbitKind
}

export interface RecordedSample {
  t: number
  segmentIndex: number
  r: Vec2
  v: Vec2
  gravityOn: boolean
  impacted: boolean
  sweptBeforeSegment: number
  sweptTotal: number
  laps: number
}

export interface TelemetrySnapshot {
  simTime: number
  altitude: number
  speed: number
  acceleration: number
  period: number | null
  escapeSpeed: number | null
  circularSpeed: number
  eccentricity: number | null
  periAltitude: number | null
  apoAltitude: number | null
  laps: number
  sweptDegrees: number
  kind: OrbitKind
  outcomeLabel: string
  outcomeSentence: string
  outcomeTone: 'path' | 'speed' | 'gravity' | 'impact' | 'neutral'
  gravityOn: boolean
  impacted: boolean
  canRewind: boolean
  historyCount: number
  altitudeSeries: number[]
  speedSeries: number[]
  // Optional secondary satellite telemetry for 'compare' experiment
  companion?: {
    altitude: number
    speed: number
    period: number | null
    laps: number
    sweptDegrees: number
  }
}

export type SimEvent =
  | { type: 'impact'; t: number; altitude: number }
  | { type: 'lap'; laps: number; t: number }
  | { type: 'gravity-toggled'; gravityOn: boolean; t: number }

const MAX_TRAIL_POINTS = 2048
const MAX_SPARKLINE_POINTS = 180
const MAX_HISTORY_SAMPLES = 600
const MAX_GHOST_PATHS = 3

/**
 * Imperative orbital simulation engine kept strictly outside React render state.
 * Holds Float64 physics state, propagation segments, fixed-capacity ring buffers,
 * rewind/branching history, ghost paths, and optional dual-satellite comparison.
 */
export class SimulationController {
  public launchConfig: LaunchConfig = { ...DEFAULT_LAUNCH_CONFIG }
  public segments: PropagationSegment[] = []
  public simTime = 0
  public currentR: Vec2 = { x: R + 400, y: 0 }
  public currentV: Vec2 = { x: 0, y: 7.67 }
  public currentGravityOn = true
  public impacted = false
  public sweptBeforeSegment = 0
  public sweptTotal = 0
  public laps = 0

  public predictedPath: SampledPath = {
    points: [],
    closed: true,
    clipped: false,
    continuationDir: null,
    impactPoint: null,
  }
  public currentAnalysis: StateAnalysis

  // Ghost paths (prior launch trajectories)
  public ghostPaths: GhostPath[] = []
  private maxGhostPaths = MAX_GHOST_PATHS

  // Fixed-capacity trail ring buffer (flat x,y float32 pairs in km)
  public readonly trailBuffer = new Float32Array(MAX_TRAIL_POINTS * 2)
  public trailCount = 0
  public trailHead = 0

  // Sparkline ring buffers
  private altRing = new Float64Array(MAX_SPARKLINE_POINTS)
  private spdRing = new Float64Array(MAX_SPARKLINE_POINTS)
  private sparkCount = 0
  private sparkHead = 0
  private lastSparkSimTime = -Infinity

  // Bounded rewind history with cursor for branching
  private history: RecordedSample[] = []
  private historyCursor = -1
  private lastHistoryRecordSimTime = -Infinity

  // Optional secondary satellite (used by the 'compare' experiment on the same clock)
  public companionSegment: PropagationSegment | null = null
  public companionR: Vec2 | null = null
  public companionV: Vec2 | null = null
  public companionPath: SampledPath | null = null
  public companionSwept = 0
  public companionLaps = 0

  // Optional reference path (e.g., original circular arc kept when gravity is switched off in 'gravity' experiment)
  public referencePath: SampledPath | null = null

  private eventQueue: SimEvent[] = []

  constructor(initialConfig: LaunchConfig = DEFAULT_LAUNCH_CONFIG) {
    this.launchConfig = { ...initialConfig }
    const init = launchStateVector(this.launchConfig)
    this.currentR = init.r
    this.currentV = init.v
    this.currentGravityOn = this.launchConfig.gravityOn
    this.currentAnalysis = analyzeState(
      this.currentR,
      this.currentV,
      this.launchConfig.mass,
      this.currentGravityOn
    )
    this.resetToLaunch(this.launchConfig, false)
  }

  public setMaxGhostPaths(limit: number): void {
    this.maxGhostPaths = Math.max(1, limit)
    if (this.ghostPaths.length > this.maxGhostPaths) {
      this.ghostPaths = this.ghostPaths.slice(-this.maxGhostPaths)
    }
  }

  public captureGhostPath(customLabel?: string): void {
    const seg = this.segments[0]
    if (!seg || this.predictedPath.points.length < 2) return
    const label =
      customLabel ??
      `${this.launchConfig.velocity.toFixed(2)} km/s · ${Math.round(this.launchConfig.altitude)} km`
    const ghost: GhostPath = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      points: this.predictedPath.points.map((p) => ({ ...p })),
      closed: this.predictedPath.closed,
      impactPoint: this.predictedPath.impactPoint ? { ...this.predictedPath.impactPoint } : null,
      kind: this.currentAnalysis.kind,
    }
    this.ghostPaths = [...this.ghostPaths.slice(-(this.maxGhostPaths - 1)), ghost]
  }

  public clearGhostPaths(): void {
    this.ghostPaths = []
  }

  public setCompanionAltitude(altitudeKm: number | null): void {
    if (altitudeKm === null) {
      this.companionSegment = null
      this.companionR = null
      this.companionV = null
      this.companionPath = null
      this.companionSwept = 0
      this.companionLaps = 0
      return
    }
    const circ = speeds(altitudeKm, this.launchConfig.mass).circular
    const st = launchStateVector({
      altitude: altitudeKm,
      velocity: circ,
      angle: 0,
      mass: this.launchConfig.mass,
      gravityOn: true,
      azimuth: this.launchConfig.azimuth,
    })
    this.companionSegment = createSegment(st.r, st.v, this.launchConfig.mass, true, 0)
    this.companionPath = sampleSegmentPath(this.companionSegment)
    const prop = propagateSegment(this.companionSegment, this.simTime)
    this.companionR = prop.r
    this.companionV = prop.v
    this.companionSwept = prop.sweptAngle
    this.companionLaps = Math.floor(Math.abs(prop.sweptAngle) / (2 * Math.PI))
  }

  public resetToLaunch(config: LaunchConfig = this.launchConfig, recordGhost = false): void {
    if (recordGhost && this.segments.length > 0) {
      this.captureGhostPath()
    }

    this.launchConfig = { ...config }
    const init = launchStateVector(this.launchConfig)
    const seg0 = createSegment(
      init.r,
      init.v,
      this.launchConfig.mass,
      this.launchConfig.gravityOn,
      0
    )

    this.segments = [seg0]
    this.simTime = 0
    this.currentR = { ...init.r }
    this.currentV = { ...init.v }
    this.currentGravityOn = this.launchConfig.gravityOn
    this.impacted = seg0.impactDt === 0
    this.sweptBeforeSegment = 0
    this.sweptTotal = 0
    this.laps = 0
    this.referencePath = null

    this.predictedPath = sampleSegmentPath(seg0)
    this.currentAnalysis = analyzeState(
      this.currentR,
      this.currentV,
      this.launchConfig.mass,
      this.currentGravityOn
    )

    this.clearTrail()
    this.pushTrailPoint(this.currentR)

    this.sparkCount = 0
    this.sparkHead = 0
    this.lastSparkSimTime = 0
    this.pushSparkSample(this.currentAnalysis.altitude, this.currentAnalysis.speed)

    this.history = []
    this.historyCursor = -1
    this.lastHistoryRecordSimTime = -Infinity
    this.recordSample(true)

    if (this.companionSegment) {
      const compAlt = Math.hypot(this.companionSegment.r0.x, this.companionSegment.r0.y) - R
      this.setCompanionAltitude(compAlt)
    }

    this.eventQueue = []
  }

  /**
   * Toggle gravity mid-flight, preserving exact current (r, v) and starting
   * a new propagation segment from this instant.
   */
  public toggleGravityMidFlight(gravityOn: boolean, keepReferenceArc = false): void {
    if (this.currentGravityOn === gravityOn) return

    // If we are rewound into history, branch by discarding subsequent history & segments
    this.branchFromCursor()

    if (keepReferenceArc && !gravityOn && this.currentGravityOn) {
      this.referencePath = {
        ...this.predictedPath,
        points: this.predictedPath.points.map((p) => ({ ...p })),
      }
    }

    // Freeze current swept angle before starting new segment
    this.sweptBeforeSegment = this.sweptTotal
    this.currentGravityOn = gravityOn

    const newSeg = createSegment(
      this.currentR,
      this.currentV,
      this.launchConfig.mass,
      gravityOn,
      this.simTime
    )
    this.segments.push(newSeg)
    this.predictedPath = sampleSegmentPath(newSeg)
    this.currentAnalysis = analyzeState(
      this.currentR,
      this.currentV,
      this.launchConfig.mass,
      gravityOn
    )
    this.impacted = newSeg.impactDt === 0

    this.recordSample(true)
    this.eventQueue.push({ type: 'gravity-toggled', gravityOn, t: this.simTime })
  }

  /**
   * Advance simulation by `dtSim` seconds (exact from segment epoch; splits at impact event).
   */
  public step(dtSim: number): SimEvent[] {
    if (dtSim <= 0 || this.impacted) return []

    // Branch history if user resumed after rewinding
    this.branchFromCursor()

    const seg = this.segments[this.segments.length - 1]
    const prevLaps = this.laps
    const targetTime = this.simTime + dtSim

    // Sub-step trail recording so high time warp still lays down a smooth curved trail
    const subSteps = Math.min(24, Math.max(1, Math.ceil(dtSim / 20)))
    const subDt = dtSim / subSteps

    for (let i = 1; i <= subSteps; i++) {
      const sampleT = i === subSteps ? targetTime : this.simTime + subDt * i
      const prop = propagateSegment(seg, sampleT)
      this.pushTrailPoint(prop.r)
      if (prop.impacted) {
        this.simTime = prop.t
        this.currentR = prop.r
        this.currentV = prop.v
        this.impacted = true
        this.sweptTotal = this.sweptBeforeSegment + prop.sweptAngle
        break
      }
      if (i === subSteps) {
        this.simTime = prop.t
        this.currentR = prop.r
        this.currentV = prop.v
        this.sweptTotal = this.sweptBeforeSegment + prop.sweptAngle
      }
    }

    // Recompute live state elements from current state vectors
    this.currentAnalysis = analyzeState(
      this.currentR,
      this.currentV,
      this.launchConfig.mass,
      this.currentGravityOn
    )

    // Update completed laps (no phantom laps on impact)
    const newLaps = this.impacted
      ? this.laps
      : Math.floor(Math.abs(this.sweptTotal) / (2 * Math.PI))
    if (newLaps > prevLaps) {
      this.laps = newLaps
      this.eventQueue.push({ type: 'lap', laps: newLaps, t: this.simTime })
    }

    if (this.impacted) {
      this.eventQueue.push({
        type: 'impact',
        t: this.simTime,
        altitude: Math.max(0, this.currentAnalysis.altitude),
      })
    }

    // Update companion satellite on the same clock
    if (this.companionSegment) {
      const cProp = propagateSegment(this.companionSegment, this.simTime)
      this.companionR = cProp.r
      this.companionV = cProp.v
      this.companionSwept = cProp.sweptAngle
      this.companionLaps = Math.floor(Math.abs(cProp.sweptAngle) / (2 * Math.PI))
    }

    // Update sparkline ring buffer (at most every ~5s sim time or on impact)
    if (this.impacted || this.simTime - this.lastSparkSimTime >= Math.max(5, dtSim * 0.5)) {
      this.pushSparkSample(this.currentAnalysis.altitude, this.currentAnalysis.speed)
      this.lastSparkSimTime = this.simTime
    }

    // Record rewind sample periodically or on impact
    const recordCadence = Math.max(2, dtSim)
    if (this.impacted || this.simTime - this.lastHistoryRecordSimTime >= recordCadence) {
      this.recordSample(this.impacted)
    }

    const events = this.eventQueue
    this.eventQueue = []
    return events
  }

  /**
   * Rewind to previous recorded sample in the bounded history ring.
   */
  public rewindPrevious(): boolean {
    if (this.historyCursor <= 0) return false
    this.historyCursor -= 1
    const sample = this.history[this.historyCursor]
    this.restoreSample(sample)
    return true
  }

  public canRewind(): boolean {
    return this.historyCursor > 0
  }

  private branchFromCursor(): void {
    if (this.historyCursor >= 0 && this.historyCursor < this.history.length - 1) {
      const current = this.history[this.historyCursor]
      this.history = this.history.slice(0, this.historyCursor + 1)
      // Also discard any propagation segments created after this cursor
      if (this.segments.length > current.segmentIndex + 1) {
        this.segments = this.segments.slice(0, current.segmentIndex + 1)
        const activeSeg = this.segments[this.segments.length - 1]
        this.predictedPath = sampleSegmentPath(activeSeg)
      }
    }
  }

  private restoreSample(sample: RecordedSample): void {
    this.simTime = sample.t
    this.currentR = { ...sample.r }
    this.currentV = { ...sample.v }
    this.currentGravityOn = sample.gravityOn
    this.impacted = sample.impacted
    this.sweptBeforeSegment = sample.sweptBeforeSegment
    this.sweptTotal = sample.sweptTotal
    this.laps = sample.laps

    const seg = this.segments[Math.min(sample.segmentIndex, this.segments.length - 1)]
    this.predictedPath = sampleSegmentPath(seg)
    this.currentAnalysis = analyzeState(
      this.currentR,
      this.currentV,
      this.launchConfig.mass,
      this.currentGravityOn
    )

    // Rebuild trail cleanly up to rewound sample
    this.clearTrail()
    for (let i = 0; i <= this.historyCursor; i++) {
      this.pushTrailPoint(this.history[i].r)
    }

    // Re-sync companion satellite to exact rewound time
    if (this.companionSegment) {
      const cProp = propagateSegment(this.companionSegment, this.simTime)
      this.companionR = cProp.r
      this.companionV = cProp.v
      this.companionSwept = cProp.sweptAngle
      this.companionLaps = Math.floor(Math.abs(cProp.sweptAngle) / (2 * Math.PI))
    }
  }

  private recordSample(force: boolean): void {
    if (!force && this.history.length > 0 && this.history[this.historyCursor]?.t === this.simTime) {
      return
    }
    const sample: RecordedSample = {
      t: this.simTime,
      segmentIndex: this.segments.length - 1,
      r: { ...this.currentR },
      v: { ...this.currentV },
      gravityOn: this.currentGravityOn,
      impacted: this.impacted,
      sweptBeforeSegment: this.sweptBeforeSegment,
      sweptTotal: this.sweptTotal,
      laps: this.laps,
    }

    if (this.historyCursor < this.history.length - 1) {
      this.history = this.history.slice(0, this.historyCursor + 1)
    }
    this.history.push(sample)
    if (this.history.length > MAX_HISTORY_SAMPLES) {
      this.history.shift()
    }
    this.historyCursor = this.history.length - 1
    this.lastHistoryRecordSimTime = this.simTime
  }

  private clearTrail(): void {
    this.trailCount = 0
    this.trailHead = 0
  }

  private pushTrailPoint(p: Vec2): void {
    const idx = this.trailHead * 2
    this.trailBuffer[idx] = p.x
    this.trailBuffer[idx + 1] = p.y
    this.trailHead = (this.trailHead + 1) % MAX_TRAIL_POINTS
    if (this.trailCount < MAX_TRAIL_POINTS) {
      this.trailCount += 1
    }
  }

  public getOrderedTrailPoints(): Vec2[] {
    const pts: Vec2[] = new Array(this.trailCount)
    const start = this.trailCount === MAX_TRAIL_POINTS ? this.trailHead : 0
    for (let i = 0; i < this.trailCount; i++) {
      const idx = ((start + i) % MAX_TRAIL_POINTS) * 2
      pts[i] = { x: this.trailBuffer[idx], y: this.trailBuffer[idx + 1] }
    }
    return pts
  }

  private pushSparkSample(alt: number, spd: number): void {
    this.altRing[this.sparkHead] = alt
    this.spdRing[this.sparkHead] = spd
    this.sparkHead = (this.sparkHead + 1) % MAX_SPARKLINE_POINTS
    if (this.sparkCount < MAX_SPARKLINE_POINTS) {
      this.sparkCount += 1
    }
  }

  private readSparkSeries(ring: Float64Array): number[] {
    const out: number[] = new Array(this.sparkCount)
    const start = this.sparkCount === MAX_SPARKLINE_POINTS ? this.sparkHead : 0
    for (let i = 0; i < this.sparkCount; i++) {
      out[i] = ring[(start + i) % MAX_SPARKLINE_POINTS]
    }
    return out
  }

  public getTelemetrySnapshot(): TelemetrySnapshot {
    const a = this.currentAnalysis
    const desc = describeOutcome(a, this.currentGravityOn)
    const snap: TelemetrySnapshot = {
      simTime: this.simTime,
      altitude: Math.max(0, a.altitude),
      speed: a.speed,
      acceleration: a.acceleration,
      period: a.period,
      escapeSpeed: a.escapeSpeed,
      circularSpeed: a.circularSpeed,
      eccentricity: a.eccentricity,
      periAltitude: a.periAltitude,
      apoAltitude: a.apoAltitude,
      laps: this.laps,
      sweptDegrees: (Math.abs(this.sweptTotal) * 180) / Math.PI,
      kind: a.kind,
      outcomeLabel: desc.label,
      outcomeSentence: desc.sentence,
      outcomeTone: desc.tone,
      gravityOn: this.currentGravityOn,
      impacted: this.impacted,
      canRewind: this.canRewind(),
      historyCount: this.historyCursor + 1,
      altitudeSeries: this.readSparkSeries(this.altRing),
      speedSeries: this.readSparkSeries(this.spdRing),
    }

    if (this.companionSegment && this.companionR && this.companionV) {
      const ca = analyzeState(this.companionR, this.companionV, this.launchConfig.mass, true)
      snap.companion = {
        altitude: Math.max(0, ca.altitude),
        speed: ca.speed,
        period: ca.period,
        laps: this.companionLaps,
        sweptDegrees: (Math.abs(this.companionSwept) * 180) / Math.PI,
      }
    }

    return snap
  }
}
