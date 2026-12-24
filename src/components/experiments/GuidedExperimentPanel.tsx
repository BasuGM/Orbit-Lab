'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Dices, ExternalLink, Pause, Play, RotateCcw } from 'lucide-react'
import { speeds } from '@/lib/physics/orbit'
import { LIMITS } from '@/lib/physics/propagator'
import { serializeShareQuery } from '@/lib/physics/query'
import { formatPeriod } from '@/lib/format'
import { EXPERIMENTS, type ExperimentId } from '@/lib/experiments/definitions'
import { MathFormula } from '@/components/learn/MathFormula'
import { getSimController, useSimStore } from '@/lib/store/useSimStore'

const FALL_TARGETS = [
  { id: '2', label: '2 km/s', velocity: 2 },
  { id: '4', label: '4 km/s', velocity: 4 },
  { id: '6', label: '6 km/s', velocity: 6 },
  { id: 'circ', label: 'Circular (7.673)', velocity: speeds(400, 1).circular },
] as const

type GravityGuess = 'inward' | 'outward' | 'tangent' | 'stopped'

export function GuidedExperimentPanel({ id }: { id: ExperimentId }) {
  const meta = EXPERIMENTS[id]

  const launchConfig = useSimStore((s) => s.launchConfig)
  const playing = useSimStore((s) => s.playing)
  const hasLaunched = useSimStore((s) => s.hasLaunched)
  const telemetry = useSimStore((s) => s.telemetry)
  const completedExperiments = useSimStore((s) => s.completedExperiments)

  const applyLaunchConfig = useSimStore((s) => s.applyLaunchConfig)
  const launch = useSimStore((s) => s.launch)
  const togglePlay = useSimStore((s) => s.togglePlay)
  const setTimeWarp = useSimStore((s) => s.setTimeWarp)
  const setKeepPriorPaths = useSimStore((s) => s.setKeepPriorPaths)
  const clearHistory = useSimStore((s) => s.clearHistory)
  const toggleGravityMidFlight = useSimStore((s) => s.toggleGravityMidFlight)
  const issueCameraCommand = useSimStore((s) => s.issueCameraCommand)
  const markExperimentComplete = useSimStore((s) => s.markExperimentComplete)
  const setOverlay = useSimStore((s) => s.setOverlay)

  // Local experiment progress state
  const [fallVisited, setFallVisited] = useState<string[]>([])
  const [circleAlt, setCircleAlt] = useState<number>(850)
  const [escapeVisited, setEscapeVisited] = useState<{
    ellipse: boolean
    threshold: boolean
    hyperbola: boolean
  }>({ ellipse: false, threshold: false, hyperbola: false })
  const [compareOuterAlt, setCompareOuterAlt] = useState<number>(20200)
  const [gravityGuess, setGravityGuess] = useState<GravityGuess | null>(null)
  const [gravityCutDone, setGravityCutDone] = useState(false)

  const isDonePersisted = completedExperiments.includes(id)
  const [justCompleted, setJustCompleted] = useState(false)

  // Initialize simulator cleanly whenever experiment ID changes
  useEffect(() => {
    const ctrl = getSimController()
    ctrl.clearGhostPaths()
    ctrl.setCompanionAltitude(null)
    ctrl.setMaxGhostPaths(id === 'fall' ? 4 : 3)
    setJustCompleted(false)
    setOverlay('predictedPath', true)
    setOverlay('trail', true)
    setOverlay('velocity', true)

    if (id === 'fall') {
      setFallVisited([])
      setKeepPriorPaths(true)
      setTimeWarp(100)
      applyLaunchConfig(
        { altitude: 400, velocity: 2, angle: 0, mass: 1, gravityOn: true, azimuth: 30 },
        { preset: 'Custom', recordGhost: false, pause: true }
      )
      issueCameraCommand('reset')
    } else if (id === 'circle') {
      setKeepPriorPaths(false)
      const randAlt = Math.round((300 + Math.random() * 1700) / 10) * 10
      setCircleAlt(randAlt)
      setTimeWarp(100)
      applyLaunchConfig(
        { altitude: randAlt, velocity: 6.2, angle: 0, mass: 1, gravityOn: true, azimuth: 30 },
        { preset: 'Custom', recordGhost: false, pause: true }
      )
      issueCameraCommand('fit')
    } else if (id === 'escape') {
      setEscapeVisited({ ellipse: false, threshold: false, hyperbola: false })
      setKeepPriorPaths(false)
      setTimeWarp(100)
      applyLaunchConfig(
        { altitude: 400, velocity: 8.8, angle: 0, mass: 1, gravityOn: true, azimuth: 30 },
        { preset: 'Custom', recordGhost: false, pause: true }
      )
      issueCameraCommand('fit')
    } else if (id === 'compare') {
      setCompareOuterAlt(20200)
      setKeepPriorPaths(false)
      setTimeWarp(500)
      applyLaunchConfig(
        {
          altitude: 400,
          velocity: speeds(400, 1).circular,
          angle: 0,
          mass: 1,
          gravityOn: true,
          azimuth: 30,
        },
        { preset: 'ISS', recordGhost: false, pause: true }
      )
      ctrl.setCompanionAltitude(20200)
      useSimStore.getState().publishTelemetry(ctrl.getTelemetrySnapshot())
      issueCameraCommand('fit')
    } else if (id === 'gravity') {
      setGravityGuess(null)
      setGravityCutDone(false)
      setKeepPriorPaths(false)
      setTimeWarp(100)
      applyLaunchConfig(
        {
          altitude: 400,
          velocity: speeds(400, 1).circular,
          angle: 0,
          mass: 1,
          gravityOn: true,
          azimuth: 30,
        },
        { preset: 'ISS', recordGhost: false, pause: true }
      )
      issueCameraCommand('reset')
    }

    return () => {
      ctrl.setCompanionAltitude(null)
      ctrl.setMaxGhostPaths(3)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Track completion predicates reactively from real live telemetry!
  useEffect(() => {
    if (id === 'fall') {
      if (fallVisited.length >= 4) {
        setJustCompleted(true)
        markExperimentComplete('fall')
      }
    } else if (id === 'circle') {
      if (
        hasLaunched &&
        !telemetry.impacted &&
        telemetry.eccentricity !== null &&
        telemetry.eccentricity < 0.005
      ) {
        setJustCompleted(true)
        markExperimentComplete('circle')
      }
    } else if (id === 'escape') {
      const next = {
        ellipse: escapeVisited.ellipse || telemetry.kind === 'elliptical',
        threshold: escapeVisited.threshold || telemetry.kind === 'parabolic',
        hyperbola: escapeVisited.hyperbola || telemetry.kind === 'hyperbolic',
      }
      if (
        next.ellipse !== escapeVisited.ellipse ||
        next.threshold !== escapeVisited.threshold ||
        next.hyperbola !== escapeVisited.hyperbola
      ) {
        setEscapeVisited(next)
      }
      if (next.ellipse && next.threshold && next.hyperbola) {
        setJustCompleted(true)
        markExperimentComplete('escape')
      }
    } else if (id === 'compare') {
      if (telemetry.laps >= 1) {
        setJustCompleted(true)
        markExperimentComplete('compare')
      }
    } else if (id === 'gravity') {
      if (gravityCutDone && !telemetry.gravityOn) {
        setJustCompleted(true)
        markExperimentComplete('gravity')
      }
    }
  }, [
    id,
    fallVisited.length,
    hasLaunched,
    telemetry.impacted,
    telemetry.eccentricity,
    telemetry.kind,
    telemetry.laps,
    telemetry.gravityOn,
    escapeVisited,
    gravityCutDone,
    markExperimentComplete,
  ])

  const completed = justCompleted || isDonePersisted

  const tryInSimHref = useMemo(() => {
    return `/${serializeShareQuery(launchConfig)}`
  }, [launchConfig])

  const circleExactSpeed = speeds(circleAlt, 1).circular
  const escapeExactSpeed = speeds(400, 1).escape

  const handleFallLaunch = (target: (typeof FALL_TARGETS)[number]) => {
    const ctrl = getSimController()
    // Capture previous attempted path before switching
    if (fallVisited.length > 0) {
      ctrl.captureGhostPath(`${launchConfig.velocity.toFixed(2)} km/s`)
    }
    applyLaunchConfig(
      { altitude: 400, velocity: target.velocity, angle: 0, mass: 1, gravityOn: true },
      { preset: 'Custom', recordGhost: false, pause: true }
    )
    if (!fallVisited.includes(target.id)) {
      setFallVisited((prev) => [...prev, target.id])
    }
    launch()
  }

  const handleRerollCircle = () => {
    const randAlt = Math.round((300 + Math.random() * 1700) / 10) * 10
    setCircleAlt(randAlt)
    setJustCompleted(false)
    applyLaunchConfig(
      { altitude: randAlt, velocity: 6.0, angle: 0, mass: 1, gravityOn: true, azimuth: 30 },
      { preset: 'Custom', recordGhost: false, pause: true }
    )
    issueCameraCommand('fit')
  }

  const handleCompareOuterChange = (alt: number) => {
    setCompareOuterAlt(alt)
    const ctrl = getSimController()
    ctrl.resetToLaunch(launchConfig, false)
    ctrl.setCompanionAltitude(alt)
    useSimStore.getState().setPlaying(false)
    useSimStore.getState().publishTelemetry(ctrl.getTelemetrySnapshot())
    issueCameraCommand('fit')
  }

  const handleGravityCut = () => {
    if (!hasLaunched) {
      launch()
    }
    toggleGravityMidFlight(true)
    setGravityCutDone(true)
    if (!useSimStore.getState().playing) {
      launch()
    }
  }

  return (
    <div className="field-stack">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Link
          href="/experiments/"
          className="btn-ghost"
          style={{ padding: '4px 6px', minHeight: 28, fontSize: 12 }}
        >
          <ArrowLeft size={13} /> All experiments
        </Link>
        <span className="keycap">{meta.duration}</span>
      </div>

      <div>
        <h1 className="panel-title" style={{ marginBottom: 6 }}>
          {meta.title}
        </h1>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--mute)' }}>
          {meta.task}
        </p>
      </div>

      {/* ---------- Experiment-Specific Focused Controls ---------- */}
      {id === 'fall' && (
        <div className="field-stack" style={{ borderTop: '1px solid var(--edge)', paddingTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--mute)' }}>
            <span>Launch attempts ({fallVisited.length}/4)</span>
            <button
              type="button"
              className="btn-ghost"
              style={{ minHeight: 24, padding: '0 6px', fontSize: 11 }}
              onClick={() => {
                clearHistory()
                setFallVisited([])
              }}
            >
              <RotateCcw size={11} /> Clear
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {FALL_TARGETS.map((t) => {
              const tested = fallVisited.includes(t.id)
              const active = Math.abs(launchConfig.velocity - t.velocity) < 0.02
              return (
                <button
                  key={t.id}
                  type="button"
                  className={active && !tested ? 'btn-primary' : 'btn-surface'}
                  style={{ minHeight: 38, padding: '6px 8px', fontSize: 12.5 }}
                  aria-pressed={active}
                  onClick={() => handleFallLaunch(t)}
                >
                  {tested && <CheckCircle2 size={13} color="var(--speed)" />}
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {id === 'circle' && (
        <div className="field-stack" style={{ borderTop: '1px solid var(--edge)', paddingTop: 12 }}>
          <div className="field-row">
            <span className="field-label">Target altitude</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <strong className="tabular" style={{ fontSize: 14 }}>
                {circleAlt.toLocaleString('en-US')} km
              </strong>
              <button
                type="button"
                className="btn-icon"
                style={{ width: 28, height: 28 }}
                onClick={handleRerollCircle}
                aria-label="Randomize target altitude"
                title="Randomize altitude (300–2,000 km)"
              >
                <Dices size={13} />
              </button>
            </div>
          </div>

          <div className="field-group">
            <div className="field-row">
              <label htmlFor="exp-circle-speed" className="field-label">
                Speed (angle fixed 0°)
              </label>
              <div className="num-input-wrap">
                <input
                  id="exp-circle-speed"
                  type="number"
                  className="num-input tabular"
                  min={LIMITS.velocityMin}
                  max={LIMITS.velocityMax}
                  step={0.005}
                  value={launchConfig.velocity.toFixed(3)}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (Number.isFinite(v) && v >= LIMITS.velocityMin && v <= LIMITS.velocityMax) {
                      applyLaunchConfig({ velocity: v, angle: 0 })
                    }
                  }}
                />
                <span className="num-unit">km/s</span>
              </div>
            </div>
            <input
              type="range"
              className="slider"
              aria-label="Circular orbit speed slider"
              min={5}
              max={9.5}
              step={0.005}
              value={Math.max(5, Math.min(9.5, launchConfig.velocity))}
              onChange={(e) => applyLaunchConfig({ velocity: Number(e.target.value), angle: 0 })}
            />
          </div>

          <div className="readout" style={{ padding: '8px 10px', background: 'var(--raised)', borderRadius: 8, border: '1px solid var(--edge)' }}>
            <dt>Goal: eccentricity</dt>
            <dd className="tabular" style={{ color: (telemetry.eccentricity ?? 1) < 0.005 ? 'var(--speed)' : 'var(--ink)' }}>
              {telemetry.eccentricity !== null ? telemetry.eccentricity.toFixed(4) : '—'} &lt; 0.005
            </dd>
          </div>

          <button
            type="button"
            className="btn-primary"
            style={{ width: '100%' }}
            onClick={() => (hasLaunched && !telemetry.impacted ? togglePlay() : launch())}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? 'Pause test' : 'Launch test orbit'}
          </button>

          {completed && (
            <p className="tabular" style={{ margin: 0, fontSize: 12.5, color: 'var(--speed)' }}>
              Exact circular speed at {circleAlt.toLocaleString('en-US')} km is{' '}
              <strong>{circleExactSpeed.toFixed(3)} km/s</strong>.
            </p>
          )}
        </div>
      )}

      {id === 'escape' && (
        <div className="field-stack" style={{ borderTop: '1px solid var(--edge)', paddingTop: 12 }}>
          <div className="field-group">
            <div className="field-row">
              <label htmlFor="exp-escape-speed" className="field-label">
                Tangential speed
              </label>
              <div className="num-input-wrap">
                <input
                  id="exp-escape-speed"
                  type="number"
                  className="num-input tabular"
                  min={7.6}
                  max={15}
                  step={0.01}
                  value={launchConfig.velocity.toFixed(3)}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (Number.isFinite(v) && v >= 0 && v <= 15) {
                      applyLaunchConfig({ altitude: 400, velocity: v, angle: 0 })
                    }
                  }}
                />
                <span className="num-unit">km/s</span>
              </div>
            </div>
            <input
              type="range"
              className="slider"
              aria-label="Escape experiment speed slider"
              min={7.8}
              max={14}
              step={0.01}
              value={Math.max(7.8, Math.min(14, launchConfig.velocity))}
              onChange={(e) =>
                applyLaunchConfig({ altitude: 400, velocity: Number(e.target.value), angle: 0 })
              }
            />
          </div>

          <button
            type="button"
            className="btn-surface"
            style={{ width: '100%' }}
            onClick={() => {
              applyLaunchConfig({ altitude: 400, velocity: escapeExactSpeed, angle: 0 })
              issueCameraCommand('fit')
            }}
          >
            Snap to exact escape ({escapeExactSpeed.toFixed(3)} km/s)
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
            {[
              { done: escapeVisited.ellipse, label: 'Closed ellipse (v < 10.851 km/s)' },
              { done: escapeVisited.threshold, label: 'Parabolic threshold (v = 10.851 km/s)' },
              { done: escapeVisited.hyperbola, label: 'Open hyperbola (v > 10.851 km/s)' },
            ].map((step) => (
              <div key={step.label} style={{ display: 'flex', alignItems: 'center', gap: 8, color: step.done ? 'var(--ink)' : 'var(--mute)' }}>
                <CheckCircle2 size={14} color={step.done ? 'var(--speed)' : 'var(--stone)'} />
                <span>{step.label}</span>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="btn-primary"
            style={{ width: '100%' }}
            onClick={() => (hasLaunched ? togglePlay() : launch())}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? 'Pause flight' : 'Launch trajectory'}
          </button>
        </div>
      )}

      {id === 'compare' && (
        <div className="field-stack" style={{ borderTop: '1px solid var(--edge)', paddingTop: 12 }}>
          <div className="field-group">
            <div className="field-row">
              <label htmlFor="exp-compare-alt" className="field-label">
                Outer orbit altitude
              </label>
              <span className="tabular" style={{ fontSize: 13, fontWeight: 500 }}>
                {compareOuterAlt.toLocaleString('en-US')} km
              </span>
            </div>
            <input
              id="exp-compare-alt"
              type="range"
              className="slider"
              min={1000}
              max={42000}
              step={200}
              value={compareOuterAlt}
              onChange={(e) => handleCompareOuterChange(Number(e.target.value))}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 8,
              padding: 10,
              background: 'var(--raised)',
              border: '1px solid var(--edge)',
              borderRadius: 8,
              fontSize: 12,
            }}
          >
            <div>
              <div style={{ color: 'var(--path)', fontWeight: 600, marginBottom: 4 }}>Inner · 400 km</div>
              <div className="tabular">Angle: {Math.round(telemetry.sweptDegrees)}°</div>
              <div className="tabular" style={{ color: 'var(--mute)' }}>
                T = {formatPeriod(telemetry.period).value} {formatPeriod(telemetry.period).unit}
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--gravity)', fontWeight: 600, marginBottom: 4 }}>
                Outer · {Math.round(compareOuterAlt / 1000)}k km
              </div>
              <div className="tabular">
                Angle: {Math.round(telemetry.companion?.sweptDegrees ?? 0)}°
              </div>
              <div className="tabular" style={{ color: 'var(--mute)' }}>
                T = {formatPeriod(telemetry.companion?.period ?? null).value}{' '}
                {formatPeriod(telemetry.companion?.period ?? null).unit}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-primary"
            style={{ width: '100%' }}
            onClick={() => (hasLaunched ? togglePlay() : launch())}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? 'Pause clocks' : 'Run both orbits'}
          </button>
        </div>
      )}

      {id === 'gravity' && (
        <div className="field-stack" style={{ borderTop: '1px solid var(--edge)', paddingTop: 12 }}>
          <div style={{ fontSize: 12.5, color: 'var(--body)' }}>
            1. Predict where the satellite goes if gravity vanishes:
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {(
              [
                { k: 'inward', label: 'Falls inward' },
                { k: 'outward', label: 'Flings outward' },
                { k: 'tangent', label: 'Straight tangent' },
                { k: 'stopped', label: 'Stops in place' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.k}
                type="button"
                className="btn-surface"
                aria-pressed={gravityGuess === opt.k}
                onClick={() => setGravityGuess(opt.k)}
                style={{ fontSize: 12, padding: '6px 8px' }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {!hasLaunched ? (
              <button
                type="button"
                className="btn-primary"
                disabled={!gravityGuess}
                onClick={launch}
              >
                <Play size={15} /> Start circular flight
              </button>
            ) : (
              <button
                type="button"
                className={telemetry.gravityOn ? 'btn-primary' : 'btn-surface'}
                disabled={!gravityGuess}
                onClick={handleGravityCut}
              >
                {telemetry.gravityOn ? 'Switch gravity off now' : 'Gravity is off — observe path'}
              </button>
            )}
          </div>

          {gravityCutDone && gravityGuess && (
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: 'var(--body)' }}>
              {gravityGuess === 'tangent'
                ? 'Right on target! With gravity gone, the satellite continues in a straight line tangent to its dashed original orbit.'
                : 'Notice the straight yellow tangent line beside the dashed circle: without gravity pulling inward, inertia keeps the satellite moving straight along its velocity vector.'}
            </p>
          )}
        </div>
      )}

      {/* ---------- Completion Observation, Equation & Next Steps ---------- */}
      {completed && (
        <div
          style={{
            marginTop: 4,
            padding: 12,
            background: 'var(--raised)',
            border: '1px solid var(--edge-strong)',
            borderRadius: 8,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600, color: 'var(--speed)' }}>
            <CheckCircle2 size={15} />
            <span>Experiment complete</span>
          </div>

          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--body)' }}>
            {meta.observation}
          </p>

          <div
            style={{
              padding: '8px 10px',
              background: 'var(--surface)',
              border: '1px solid var(--edge)',
              borderRadius: 6,
              textAlign: 'center',
            }}
          >
            <MathFormula tex={meta.tex} accessibleText={meta.accessibleTex} displayMode />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <Link href={tryInSimHref} className="btn-surface" style={{ flex: 1, fontSize: 12.5 }}>
              <ExternalLink size={13} /> Try in simulator
            </Link>
            {meta.nextId ? (
              <Link
                href={`/experiments/?id=${meta.nextId}`}
                className="btn-primary"
                style={{ minHeight: 36, padding: '6px 14px', fontSize: 12.5 }}
              >
                Next <ArrowRight size={13} />
              </Link>
            ) : (
              <Link
                href="/learn/"
                className="btn-primary"
                style={{ minHeight: 36, padding: '6px 14px', fontSize: 12.5 }}
              >
                Learn <ArrowRight size={13} />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
