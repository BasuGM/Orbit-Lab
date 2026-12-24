'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Pause, Play } from 'lucide-react'
import { analyze, MU, R, speeds } from '@/lib/physics/orbit'
import { serializeShareQuery } from '@/lib/physics/query'
import { formatPeriod } from '@/lib/format'
import { MathFormula } from './MathFormula'

function useReducedMotionPref(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

interface LessonShellProps {
  index: number
  title: string
  body: string
  tex: string
  accessibleTex: string
  simHref: string
  reversed?: boolean
  visual: React.ReactNode
}

function LessonSection({
  index,
  title,
  body,
  tex,
  accessibleTex,
  simHref,
  reversed = false,
  visual,
}: LessonShellProps) {
  return (
    <section className={`lesson${reversed ? ' is-reversed' : ''}`} aria-labelledby={`lesson-${index}`}>
      <div className="lesson-copy" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <span className="tabular" style={{ fontSize: 12, color: 'var(--mute)', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
          Lesson 0{index}
        </span>
        <h2 id={`lesson-${index}`} className="section-heading" style={{ margin: 0 }}>
          {title}
        </h2>
        <p style={{ margin: 0, color: 'var(--body)', fontSize: 15, lineHeight: 1.6 }}>{body}</p>

        <div
          style={{
            padding: '12px 16px',
            background: 'var(--surface)',
            border: '1px solid var(--edge)',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <MathFormula tex={tex} accessibleText={accessibleTex} />
          <Link href={simHref} className="btn-surface" style={{ fontSize: 13 }}>
            Explore in simulator <ArrowRight size={14} strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      <div className="lesson-visual">
        <div className="lesson-visual-card">{visual}</div>
      </div>
    </section>
  )
}

/* ---------- 1. Gravity (g = μ / r²) ---------- */
export function LessonGravity() {
  const [mult, setMult] = useState(1.2) // radius in Earth radii R (1.06 to 4.0)
  const rKm = mult * R
  const altKm = Math.max(200, Math.round(rKm - R))
  const gMs2 = (1000 * MU) / (rKm * rKm)
  const gSurface = (1000 * MU) / (R * R)
  const rel = gMs2 / gSurface

  const simHref = `/${serializeShareQuery({
    altitude: Math.min(50000, altKm),
    velocity: speeds(Math.min(50000, altKm), 1).circular,
    angle: 0,
    mass: 1,
    gravityOn: true,
    azimuth: 30,
  })}`

  const earthCx = 76
  const rPx = 64 // 1 Earth radius = 64 px in SVG space (surface at 1R = 140)
  const satX = earthCx + mult * rPx
  const arrowLen = Math.min(satX - (earthCx + rPx * 0.35), Math.max(16, 68 * rel))

  return (
    <LessonSection
      index={1}
      title="Gravity"
      body="Gravity reaches far into space—it never switches off at the edge of the atmosphere. Instead, acceleration falls with the square of distance from Earth’s center. Double your distance from the center and gravity drops to one quarter."
      tex="g = \frac{\mu}{r^2}"
      accessibleTex="Gravitational acceleration g equals Earth's gravitational parameter mu divided by center distance r squared."
      simHref={simHref}
      visual={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <svg viewBox="0 0 420 184" width="100%" height="184" role="img" aria-label="Inverse-square gravity diagram">
            <rect width="420" height="184" rx="8" fill="#07080a" />
            {/* Distance rings at 1R (surface), 2R, 3R, 4R from Earth's center */}
            {[1, 2, 3, 4].map((k) => {
              const x = earthCx + k * rPx
              return (
                <g key={k}>
                  <line x1={x} y1={24} x2={x} y2={156} stroke="#1d1f21" strokeDasharray="3 4" />
                  <text x={x} y={170} textAnchor="middle" fill="#6a6b6c" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
                    {k}R
                  </text>
                </g>
              )
            })}
            <line x1={earthCx} y1={92} x2={satX} y2={92} stroke="#434345" strokeDasharray="4 4" />
            <circle cx={earthCx} cy={92} r={rPx} fill="#142b47" stroke="#57c1ff" strokeWidth="1.2" />
            <text x={earthCx} y={96} textAnchor="middle" fill="#cdcdcd" fontSize="11.5" fontFamily="var(--font-inter), Inter, sans-serif">
              Earth
            </text>
            {/* Gravity force vector pointing inward */}
            <line x1={satX} y1={92} x2={satX - arrowLen} y2={92} stroke="#ffc533" strokeWidth="2.4" />
            <polyline
              points={`${satX - arrowLen + 7},87 ${satX - arrowLen},92 ${satX - arrowLen + 7},97`}
              fill="none"
              stroke="#ffc533"
              strokeWidth="2"
            />
            <circle cx={satX} cy={92} r={5.5} fill="#ffffff" stroke="#57c1ff" strokeWidth="1.5" />
            <text x={Math.min(365, Math.max(168, satX))} y={58} textAnchor="middle" fill="#ffc533" fontSize="12" fontWeight="500" fontFamily="var(--font-inter), Inter, sans-serif">
              g = {gMs2.toFixed(2)} m/s²
            </text>
          </svg>

          <div className="field-group">
            <div className="field-row">
              <label htmlFor="learn-grav-r" className="field-label">
                Center distance <strong className="tabular">{mult.toFixed(2)} R</strong> ({altKm.toLocaleString()} km alt)
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn-surface" style={{ minHeight: 28, padding: '2px 8px', fontSize: 12 }} onClick={() => setMult(1.2)}>
                  1.2R
                </button>
                <button type="button" className="btn-surface" style={{ minHeight: 28, padding: '2px 8px', fontSize: 12 }} onClick={() => setMult(2.4)}>
                  2× (2.4R)
                </button>
              </div>
            </div>
            <input
              id="learn-grav-r"
              type="range"
              className="slider"
              min={1.06}
              max={4}
              step={0.02}
              value={mult}
              onChange={(e) => setMult(Number(e.target.value))}
            />
          </div>
        </div>
      }
    />
  )
}

/* ---------- 2. Inertia (p(t) = p0 + vt) ---------- */
export function LessonInertia() {
  const reduced = useReducedMotionPref()
  const [frozen, setFrozen] = useState(true)
  const [angleDeg, setAngleDeg] = useState(35)

  useEffect(() => {
    if (frozen || reduced) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setAngleDeg((a) => (a + dt * 36) % 360)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frozen, reduced])

  const rad = (angleDeg * Math.PI) / 180
  const cx = 136
  const cy = 104
  const rOrb = 56
  const sx = cx + rOrb * Math.cos(rad)
  const sy = cy - rOrb * Math.sin(rad)
  // Unit CCW tangent
  const tx = -Math.sin(rad)
  const ty = -Math.cos(rad)

  const simHref = `/${serializeShareQuery({
    altitude: 400,
    velocity: speeds(400, 1).circular,
    angle: 0,
    mass: 1,
    gravityOn: false,
    azimuth: Math.round(angleDeg),
  })}`

  return (
    <LessonSection
      index={2}
      title="Inertia"
      body="An orbiting satellite is not pushed around a circle by an engine. At every instant its inertia wants to carry it in a straight tangent line; gravity simply bends that straight line continuously around Earth."
      tex="\mathbf{p}(t) = \mathbf{p}_0 + \mathbf{v}\,t"
      accessibleTex="Without gravity, position p of t equals initial position p naught plus velocity v times time t."
      simHref={simHref}
      reversed
      visual={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <svg viewBox="0 0 420 208" width="100%" height="208" role="img" aria-label="Curved orbit vs straight inertial tangent">
            <rect width="420" height="208" rx="8" fill="#07080a" />
            <circle cx={cx} cy={cy} r={30} fill="#142b47" stroke="#57c1ff" strokeWidth="1.2" />
            {/* Curved gravitational orbit */}
            <circle cx={cx} cy={cy} r={rOrb} fill="none" stroke="#57c1ff" strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Straight inertial tangent */}
            <line x1={sx} y1={sy} x2={sx + tx * 76} y2={sy + ty * 76} stroke="#ffc533" strokeWidth="2" />
            <circle cx={sx + tx * 76} cy={sy + ty * 76} r={3.5} fill="#ffc533" />
            {/* Velocity arrow */}
            <line x1={sx} y1={sy} x2={sx + tx * 32} y2={sy + ty * 32} stroke="#59d499" strokeWidth="2.4" />
            <circle cx={sx} cy={sy} r={5} fill="#ffffff" />
            <text x={248} y={84} fill="#57c1ff" fontSize="12" fontFamily="var(--font-inter), Inter, sans-serif">
              Dashed: Gravity on
            </text>
            <text x={248} y={102} fill="#9c9c9d" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
              Curved orbital arc
            </text>
            <text x={248} y={132} fill="#ffc533" fontSize="12" fontFamily="var(--font-inter), Inter, sans-serif">
              Solid: Gravity off
            </text>
            <text x={248} y={150} fill="#9c9c9d" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
              Straight tangent path
            </text>
          </svg>

          <div className="field-row">
            <button
              type="button"
              className="btn-surface"
              onClick={() => setFrozen((f) => !f)}
            >
              {frozen ? <Play size={14} /> : <Pause size={14} />}
              {frozen ? 'Animate orbit' : 'Freeze moment'}
            </button>
            <div style={{ flex: 1, marginLeft: 12 }}>
              <input
                type="range"
                className="slider"
                aria-label="Orbit phase angle"
                min={0}
                max={359}
                value={Math.round(angleDeg)}
                onChange={(e) => {
                  setFrozen(true)
                  setAngleDeg(Number(e.target.value))
                }}
              />
            </div>
          </div>
        </div>
      }
    />
  )
}

/* ---------- 3. Circular speed (v = √(μ / r)) ---------- */
export function LessonCircularSpeed() {
  const [alt, setAlt] = useState(400)
  const vCirc = speeds(alt, 1).circular
  const info = analyze(alt, vCirc, 0, 1)
  const per = formatPeriod(info.period)

  // Map altitude logarithmically to clean visual ring radius
  const norm = Math.log(alt / 200) / Math.log(35786 / 200)
  const rDraw = 38 + norm * 48

  const simHref = `/${serializeShareQuery({
    altitude: alt,
    velocity: vCirc,
    angle: 0,
    mass: 1,
    gravityOn: true,
    azimuth: 30,
  })}`

  return (
    <LessonSection
      index={3}
      title="Circular speed"
      body="Stay close to Earth and gravity pulls hard, demanding rapid sideways speed to keep missing the horizon. Climb higher and gravity weakens, so a circular orbit requires surprisingly less speed—ISS flies at 7.67 km/s while GEO cruises at 3.07 km/s."
      tex="v = \sqrt{\frac{\mu}{r}}"
      accessibleTex="Circular speed v equals the square root of mu divided by orbital radius r."
      simHref={simHref}
      visual={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <svg viewBox="0 0 420 196" width="100%" height="196" role="img" aria-label="Circular orbit speed versus altitude">
            <rect width="420" height="196" rx="8" fill="#07080a" />
            <circle cx={140} cy={98} r={24} fill="#142b47" stroke="#57c1ff" strokeWidth="1.2" />
            <circle cx={140} cy={98} r={rDraw} fill="none" stroke="#57c1ff" strokeWidth="1.6" />
            <circle cx={140 + rDraw} cy={98} r={5} fill="#ffffff" />
            <line
              x1={140 + rDraw}
              y1={98}
              x2={140 + rDraw}
              y2={98 - vCirc * 7.5}
              stroke="#59d499"
              strokeWidth="2.4"
            />
            <text x={266} y={70} fill="#9c9c9d" fontSize="12" fontFamily="var(--font-inter), Inter, sans-serif">
              Circular speed
            </text>
            <text x={266} y={94} fill="#59d499" fontSize="22" fontWeight="600" fontFamily="var(--font-inter), Inter, sans-serif">
              {vCirc.toFixed(3)} km/s
            </text>
            <text x={266} y={122} fill="#9c9c9d" fontSize="12" fontFamily="var(--font-inter), Inter, sans-serif">
              Period: {per.value} {per.unit}
            </text>
            <text x={266} y={142} fill="#6a6b6c" fontSize="12" fontFamily="var(--font-inter), Inter, sans-serif">
              Altitude: {alt.toLocaleString()} km
            </text>
          </svg>

          <div className="field-group">
            <div className="field-row">
              <label htmlFor="learn-circ-alt" className="field-label">
                Altitude
              </label>
              <span className="tabular" style={{ fontSize: 13, color: 'var(--ink)' }}>
                {alt.toLocaleString('en-US')} km
              </span>
            </div>
            <input
              id="learn-circ-alt"
              type="range"
              className="slider"
              min={200}
              max={35786}
              step={50}
              value={alt}
              onChange={(e) => setAlt(Number(e.target.value))}
            />
          </div>
        </div>
      }
    />
  )
}

/* ---------- 4. Ellipses (r_p = a(1 - e)) ---------- */
export function LessonEllipses() {
  const [ecc, setEcc] = useState(0.45)
  const rp = R + 400
  const a = rp / (1 - ecc)
  const ra = a * (1 + ecc)
  const apoAlt = ra - R
  // Speed at perigee for eccentricity e: v_p = sqrt(MU * (1 + e) / r_p)
  const vPeri = Math.sqrt((MU * (1 + ecc)) / rp)

  // Scale ellipse cleanly into SVG box keeping Earth at the right focus
  const maxSpan = 260
  const scale = Math.min(28 / (rp / R), maxSpan / (2 * (a / R)))
  const earthX = 300
  const earthY = 104
  const aPx = (a / R) * scale
  const cPx = aPx * ecc
  const bPx = aPx * Math.sqrt(1 - ecc * ecc)
  const centerX = earthX - cPx

  const simHref = `/${serializeShareQuery({
    altitude: 400,
    velocity: vPeri,
    angle: 0,
    mass: 1,
    gravityOn: true,
    azimuth: 30,
  })}`

  return (
    <LessonSection
      index={4}
      title="Ellipses"
      body="Push slightly faster than circular speed and the far side of the orbit stretches outward into an ellipse. Earth never sits at the geometric center—it always remains at one focus, closer to the fast perigee than the slow apogee."
      tex="r_p = a(1 - e)"
      accessibleTex="Perigee radius r sub p equals semi-major axis a times one minus eccentricity e."
      simHref={simHref}
      reversed
      visual={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <svg viewBox="0 0 420 208" width="100%" height="208" role="img" aria-label="Elliptical orbit with Earth at one focus">
            <rect width="420" height="208" rx="8" fill="#07080a" />
            <ellipse
              cx={centerX}
              cy={earthY}
              rx={aPx}
              ry={bPx}
              fill="none"
              stroke="#57c1ff"
              strokeWidth="1.6"
            />
            {/* Semi-major axis line */}
            <line x1={centerX - aPx} y1={earthY} x2={centerX + aPx} y2={earthY} stroke="#2e3133" strokeDasharray="3 3" />
            {/* Empty focus marker */}
            {ecc > 0.04 && (
              <circle cx={centerX - cPx} cy={earthY} r={2.5} fill="#6a6b6c" />
            )}
            {/* Earth at focus */}
            <circle cx={earthX} cy={earthY} r={Math.max(8, scale)} fill="#142b47" stroke="#57c1ff" strokeWidth="1.2" />
            {/* Perigee & Apogee dots */}
            <circle cx={centerX + aPx} cy={earthY} r={4} fill="#59d499" />
            <circle cx={centerX - aPx} cy={earthY} r={4} fill="#f4f4f6" />
            <text x={16} y={24} fill="#9c9c9d" fontSize="11.5" fontFamily="var(--font-inter), Inter, sans-serif">
              Perigee fixed: 400 km · Apogee: {Math.round(apoAlt).toLocaleString()} km
            </text>
            <text x={16} y={42} fill="#59d499" fontSize="11.5" fontFamily="var(--font-inter), Inter, sans-serif">
              Launch speed at perigee: {vPeri.toFixed(3)} km/s
            </text>
          </svg>

          <div className="field-group">
            <div className="field-row">
              <label htmlFor="learn-ecc" className="field-label">
                Eccentricity e
              </label>
              <span className="tabular" style={{ fontSize: 13, fontWeight: 500 }}>
                {ecc.toFixed(2)}
              </span>
            </div>
            <input
              id="learn-ecc"
              type="range"
              className="slider"
              min={0}
              max={0.8}
              step={0.01}
              value={ecc}
              onChange={(e) => setEcc(Number(e.target.value))}
            />
          </div>
        </div>
      }
    />
  )
}

/* ---------- 5. Period (T = 2π√(a³/μ)) ---------- */
export function LessonPeriod() {
  const reduced = useReducedMotionPref()
  const [outerAlt, setOuterAlt] = useState(20200)
  const [running, setRunning] = useState(false)
  const [simSec, setSimSec] = useState(0)

  const tInner = analyze(400, speeds(400, 1).circular, 0, 1).period ?? 5545
  const tOuter = analyze(outerAlt, speeds(outerAlt, 1).circular, 0, 1).period ?? 43082

  useEffect(() => {
    if (!running || reduced) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setSimSec((s) => s + dt * 900)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running, reduced])

  const angIn = ((simSec / tInner) * 2 * Math.PI) % (2 * Math.PI)
  const angOut = ((simSec / tOuter) * 2 * Math.PI) % (2 * Math.PI)
  const perIn = formatPeriod(tInner)
  const perOut = formatPeriod(tOuter)

  const simHref = `/experiments/?id=compare`

  return (
    <LessonSection
      index={5}
      title="Period"
      body="Orbit period grows faster than orbit radius. Because outer satellites travel both a larger circle and a slower speed, Kepler’s third law shows period scales with the 3/2 power of the semi-major axis."
      tex="T = 2\pi\sqrt{\frac{a^3}{\mu}}"
      accessibleTex="Orbital period T equals two pi times the square root of semi-major axis a cubed divided by mu."
      simHref={simHref}
      visual={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <svg viewBox="0 0 420 196" width="100%" height="196" role="img" aria-label="Two synchronized orbital clocks">
            <rect width="420" height="196" rx="8" fill="#07080a" />
            <circle cx={130} cy={98} r={18} fill="#142b47" stroke="#57c1ff" strokeWidth="1.2" />
            <circle cx={130} cy={98} r={34} fill="none" stroke="#57c1ff" strokeWidth="1.4" />
            <circle cx={130} cy={98} r={74} fill="none" stroke="#ffc533" strokeWidth="1.4" opacity="0.8" />
            <circle cx={130 + 34 * Math.cos(angIn)} cy={98 - 34 * Math.sin(angIn)} r={4.5} fill="#57c1ff" />
            <circle cx={130 + 74 * Math.cos(angOut)} cy={98 - 74 * Math.sin(angOut)} r={4.5} fill="#ffc533" />

            <text x={242} y={64} fill="#57c1ff" fontSize="12" fontWeight="500" fontFamily="var(--font-inter), Inter, sans-serif">
              Inner (400 km)
            </text>
            <text x={242} y={84} fill="#f4f4f6" fontSize="16" fontWeight="600" fontFamily="var(--font-inter), Inter, sans-serif">
              {perIn.value} {perIn.unit}
            </text>
            <text x={242} y={118} fill="#ffc533" fontSize="12" fontWeight="500" fontFamily="var(--font-inter), Inter, sans-serif">
              Outer ({outerAlt.toLocaleString()} km)
            </text>
            <text x={242} y={138} fill="#f4f4f6" fontSize="16" fontWeight="600" fontFamily="var(--font-inter), Inter, sans-serif">
              {perOut.value} {perOut.unit}
            </text>
            <text x={242} y={164} fill="#9c9c9d" fontSize="11.5" fontFamily="var(--font-inter), Inter, sans-serif">
              Ratio: {(tOuter / tInner).toFixed(1)}× slower
            </text>
          </svg>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="btn-surface"
              onClick={() => setRunning((r) => !r)}
            >
              {running ? <Pause size={14} /> : <Play size={14} />}
              {running ? 'Pause' : 'Run clocks'}
            </button>
            <div style={{ flex: 1 }}>
              <input
                type="range"
                className="slider"
                aria-label="Outer orbit altitude"
                min={1000}
                max={35786}
                step={200}
                value={outerAlt}
                onChange={(e) => setOuterAlt(Number(e.target.value))}
              />
            </div>
          </div>
        </div>
      }
    />
  )
}

/* ---------- 6. Escape (v_e = √(2μ / r)) ---------- */
export function LessonEscape() {
  const [speed, setSpeed] = useState(10.851)
  const { circular, escape } = speeds(400, 1)
  const info = analyze(400, speed, 0, 1)

  const simHref = `/${serializeShareQuery({
    altitude: 400,
    velocity: speed,
    angle: 0,
    mass: 1,
    gravityOn: true,
    azimuth: 30,
  })}`

  const barX = (v: number) => 24 + (v / 14) * 372

  return (
    <LessonSection
      index={6}
      title="Escape"
      body="Keep pulling the velocity arrow and the far side of the ellipse stretches out to infinity. At exactly √2 times circular speed, kinetic energy balances gravitational binding energy and the path opens into a parabola—above that threshold, the satellite escapes along a hyperbola."
      tex="v_e = \sqrt{\frac{2\mu}{r}} = \sqrt{2}\,v_c"
      accessibleTex="Escape speed v sub e equals the square root of 2 mu divided by r, which is square root of 2 times circular speed."
      simHref={simHref}
      reversed
      visual={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <svg viewBox="0 0 420 176" width="100%" height="176" role="img" aria-label="Speed scale showing circular and escape thresholds">
            <rect width="420" height="176" rx="8" fill="#07080a" />

            {/* Regime color track */}
            <rect x={24} y={84} width={barX(circular) - 24} height={8} rx={4} fill="rgba(255,97,97,0.35)" />
            <rect x={barX(circular)} y={84} width={barX(escape) - barX(circular)} height={8} fill="rgba(87,193,255,0.4)" />
            <rect x={barX(escape)} y={84} width={396 - barX(escape)} height={8} rx={4} fill="rgba(255,197,51,0.4)" />

            {/* Threshold ticks */}
            <line x1={barX(circular)} y1={66} x2={barX(circular)} y2={112} stroke="#59d499" strokeWidth="1.5" />
            <text x={barX(circular)} y={58} textAnchor="middle" fill="#59d499" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
              v_c {circular.toFixed(2)}
            </text>

            <line x1={barX(escape)} y1={66} x2={barX(escape)} y2={112} stroke="#ffc533" strokeWidth="1.5" />
            <text x={barX(escape)} y={58} textAnchor="middle" fill="#ffc533" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
              v_e {escape.toFixed(2)}
            </text>

            {/* Current speed needle */}
            <circle cx={barX(speed)} cy={88} r={6} fill="#ffffff" />
            <text x={24} y={30} fill="#f4f4f6" fontSize="14" fontWeight="600" fontFamily="var(--font-inter), Inter, sans-serif">
              {speed.toFixed(3)} km/s · {info.kind}
            </text>

            <text x={24} y={142} fill="#ff6161" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
              Impact
            </text>
            <text x={(barX(circular) + barX(escape)) / 2} y={142} textAnchor="middle" fill="#57c1ff" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
              Closed ellipse
            </text>
            <text x={396} y={142} textAnchor="end" fill="#ffc533" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
              Open escape
            </text>
          </svg>

          <div className="field-group">
            <div className="field-row">
              <label htmlFor="learn-esc-v" className="field-label">
                Speed at 400 km
              </label>
              <button
                type="button"
                className="btn-surface"
                style={{ minHeight: 28, padding: '2px 8px', fontSize: 12 }}
                onClick={() => setSpeed(escape)}
              >
                Snap to v_e ({escape.toFixed(3)})
              </button>
            </div>
            <input
              id="learn-esc-v"
              type="range"
              className="slider"
              min={2}
              max={14}
              step={0.01}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            />
          </div>
        </div>
      }
    />
  )
}
