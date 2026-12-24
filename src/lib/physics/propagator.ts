import { MU, R } from './orbit.ts'

export type Vec2 = { x: number; y: number }

export type OrbitKind =
  | 'circular'
  | 'elliptical'
  | 'parabolic'
  | 'hyperbolic'
  | 'impact'
  | 'gravity-off-escape'
  | 'gravity-off-impact'

export interface LaunchConfig {
  altitude: number // km, [200, 50000]
  velocity: number // km/s, [0, 15]
  angle: number // deg, [-90, 90], positive outward
  mass: number // Earth masses, [0.5, 5]
  gravityOn: boolean
  azimuth: number // deg, [0, 360), 0 = 3 o'clock, 30 = 2 o'clock
}

export interface StateVector {
  r: Vec2 // km
  v: Vec2 // km/s
}

export interface PropagationSegment {
  t0: number // segment start simulation time (s)
  r0: Vec2 // km
  v0: Vec2 // km/s
  mass: number // Earth masses
  gravityOn: boolean
  mu: number // km^3 / s^2
  r0Mag: number
  v0Mag: number
  sigma0: number // (r0 . v0) / sqrt(mu)
  alpha: number // 2/r0 - v0^2/mu
  h: number // specific angular momentum (km^2/s)
  energy: number // specific mechanical energy (km^2/s^2)
  period: number | null // seconds for bound non-radial / bound orbit
  impactDt: number | null // seconds from t0 until first future surface crossing (r = R)
  impactPoint: Vec2 | null // km
}

export interface StateAnalysis {
  kind: OrbitKind
  altitude: number // km
  speed: number // km/s
  acceleration: number // m/s^2
  circularSpeed: number // km/s (at current r, when gravity on; 0 when off)
  escapeSpeed: number | null // km/s (null when gravity off)
  eccentricity: number | null // null when gravity off
  periAltitude: number | null // km (only when reachable and gravity on)
  apoAltitude: number | null // km (only when reachable/bound and gravity on)
  periPoint: Vec2 | null // km (only when reachable and gravity on)
  apoPoint: Vec2 | null // km (only when reachable and gravity on)
  period: number | null // seconds (only when bound, non-impacting, gravity on)
  specificEnergy: number // km^2/s^2
  angularMomentum: number // km^2/s
  isRadial: boolean
  impactDt: number | null
  impactPoint: Vec2 | null
}

export interface SampledPath {
  points: Vec2[] // km
  closed: boolean
  clipped: boolean
  continuationDir: Vec2 | null
  impactPoint: Vec2 | null
}

export const LIMITS = {
  altitudeMin: 200,
  altitudeMax: 50000,
  velocityMin: 0,
  velocityMax: 15,
  angleMin: -90,
  angleMax: 90,
  massMin: 0.5,
  massMax: 5,
} as const

export const DEFAULT_LAUNCH_CONFIG: LaunchConfig = {
  altitude: 400,
  velocity: Math.sqrt(MU / (R + 400)),
  angle: 0,
  mass: 1,
  gravityOn: true,
  azimuth: 30, // ~2 o'clock on initial screen
}

const GRAZING_EPS_KM = 1e-7
const ALPHA_TRIG_THRESHOLD = 1e-9

export function normalizeAzimuth(deg: number): number {
  const m = deg % 360
  return m < 0 ? m + 360 : m
}

/**
 * Compute launch position (km) and velocity (km/s) in the orbital XY plane.
 * At azimuth = 0: r = (R + h, 0), v = (v sin θ, v cos θ).
 * Positive angle points outward (away from Earth).
 */
export function launchStateVector(config: LaunchConfig): StateVector {
  const rMag = R + config.altitude
  const theta = (config.angle * Math.PI) / 180
  const phi = (config.azimuth * Math.PI) / 180
  const cosPhi = Math.cos(phi)
  const sinPhi = Math.sin(phi)

  // Local frame at azimuth 0
  const rx0 = rMag
  const ry0 = 0
  const vx0 = config.velocity * Math.sin(theta)
  const vy0 = config.velocity * Math.cos(theta)

  return {
    r: {
      x: rx0 * cosPhi - ry0 * sinPhi,
      y: rx0 * sinPhi + ry0 * cosPhi,
    },
    v: {
      x: vx0 * cosPhi - vy0 * sinPhi,
      y: vx0 * sinPhi + vy0 * cosPhi,
    },
  }
}

/**
 * Extract launch parameters (altitude, speed, flight-path angle, azimuth)
 * from an arbitrary planar state vector.
 */
export function stateVectorToLaunchParams(r: Vec2, v: Vec2): {
  altitude: number
  velocity: number
  angle: number
  azimuth: number
} {
  const rMag = Math.hypot(r.x, r.y)
  const vMag = Math.hypot(v.x, v.y)
  const phi = Math.atan2(r.y, r.x)
  const azimuth = normalizeAzimuth((phi * 180) / Math.PI)

  if (vMag < 1e-12 || rMag < 1e-12) {
    return { altitude: Math.max(0, rMag - R), velocity: 0, angle: 0, azimuth }
  }

  const erX = r.x / rMag
  const erY = r.y / rMag
  const etX = -erY
  const etY = erX

  const vr = v.x * erX + v.y * erY
  const vt = v.x * etX + v.y * etY
  // Flight-path angle measured from prograde horizontal; clamp to [-90, 90]
  const angleRad = Math.atan2(vr, Math.max(0, vt))
  const angle = Math.max(-90, Math.min(90, (angleRad * 180) / Math.PI))

  return {
    altitude: rMag - R,
    velocity: vMag,
    angle,
    azimuth,
  }
}

/**
 * Stumpff functions C(z) and S(z) with smooth Taylor expansion near z = 0
 * for parabolic and near-escape numerical stability.
 */
export function stumpffCS(z: number): { c: number; s: number } {
  if (z > 1e-6) {
    const sq = Math.sqrt(z)
    return {
      c: (1 - Math.cos(sq)) / z,
      s: (sq - Math.sin(sq)) / (sq * sq * sq),
    }
  }
  if (z < -1e-6) {
    const sq = Math.sqrt(-z)
    return {
      c: (Math.cosh(sq) - 1) / -z,
      s: (Math.sinh(sq) - sq) / (sq * sq * sq),
    }
  }
  // 5-term Taylor series, accurate to < 1e-16 for |z| <= 1e-6
  const z2 = z * z
  const z3 = z2 * z
  const z4 = z2 * z2
  const c =
    0.5 - z / 24 + z2 / 720 - z3 / 40320 + z4 / 3628800
  const s =
    1 / 6 - z / 120 + z2 / 5040 - z3 / 362880 + z4 / 39916800
  return { c, s }
}

/**
 * Evaluate universal-variable radius r(chi), r'(chi), and Kepler time t(chi).
 */
function evalUniversalRadiusAndTime(
  chi: number,
  r0: number,
  sigma0: number,
  alpha: number,
  sqrtMu: number
): { r: number; dr: number; dt: number; c: number; s: number; z: number } {
  const chi2 = chi * chi
  const z = alpha * chi2
  const { c, s } = stumpffCS(z)
  const oneMinusAlphaR0 = 1 - alpha * r0
  const r = sigma0 * chi * (1 - z * s) + oneMinusAlphaR0 * chi2 * c + r0
  const dr = sigma0 * (1 - z * c) + oneMinusAlphaR0 * chi * (1 - z * s)
  const dt = (sigma0 * chi2 * c + oneMinusAlphaR0 * chi2 * chi * s + r0 * chi) / sqrtMu
  return { r, dr, dt, c, s, z }
}

/**
 * Recover position and velocity directly from a solved universal anomaly chi.
 * Uses cancellation-free form for Lagrange g.
 */
function stateFromChi(
  seg: { r0: Vec2; v0: Vec2; r0Mag: number; sigma0: number; alpha: number; mu: number },
  chi: number
): StateVector {
  const sqrtMu = Math.sqrt(seg.mu)
  const chi2 = chi * chi
  const z = seg.alpha * chi2
  const { c, s } = stumpffCS(z)

  const f = 1 - (chi2 * c) / seg.r0Mag
  // Cancellation-free g: (r0 * chi * (1 - z*s) + sigma0 * chi^2 * c) / sqrt(mu)
  const g = (seg.r0Mag * chi * (1 - z * s) + seg.sigma0 * chi2 * c) / sqrtMu

  const rx = f * seg.r0.x + g * seg.v0.x
  const ry = f * seg.r0.y + g * seg.v0.y
  const rMag = Math.hypot(rx, ry)

  if (rMag < 1e-9) {
    return { r: { x: rx, y: ry }, v: { x: seg.v0.x, y: seg.v0.y } }
  }

  const fDot = (sqrtMu / (rMag * seg.r0Mag)) * chi * (z * s - 1)
  const gDot = 1 - (chi2 * c) / rMag

  return {
    r: { x: rx, y: ry },
    v: {
      x: fDot * seg.r0.x + gDot * seg.v0.x,
      y: fDot * seg.r0.y + gDot * seg.v0.y,
    },
  }
}

/**
 * Find exact first future surface crossing (r = R) for gravity-off straight-line motion.
 */
function findStraightLineImpact(r0: Vec2, v0: Vec2): { dt: number; point: Vec2 } | null {
  const r0Sq = r0.x * r0.x + r0.y * r0.y
  const rv = r0.x * v0.x + r0.y * v0.y
  const v0Sq = v0.x * v0.x + v0.y * v0.y

  if (r0Sq <= (R + GRAZING_EPS_KM) * (R + GRAZING_EPS_KM)) {
    if (rv <= 0) {
      const r0Mag = Math.sqrt(r0Sq)
      const scale = r0Mag > 0 ? R / r0Mag : 1
      return { dt: 0, point: { x: r0.x * scale, y: r0.y * scale } }
    }
    return null
  }

  if (v0Sq < 1e-24 || rv >= 0) return null

  const c = r0Sq - R * R
  const b = 2 * rv // negative
  const disc = b * b - 4 * v0Sq * c
  const grazingTol = 1e-7 * 4 * v0Sq * R
  if (disc < -grazingTol) return null

  const sqDisc = Math.sqrt(Math.max(0, disc))
  const dt = (-b - sqDisc) / (2 * v0Sq)
  if (!Number.isFinite(dt) || dt < 0) return null

  const px = r0.x + v0.x * dt
  const py = r0.y + v0.y * dt
  const pMag = Math.hypot(px, py)
  const scale = pMag > 0 ? R / pMag : 1
  return { dt, point: { x: px * scale, y: py * scale } }
}

/**
 * Find exact first future surface crossing (r = R) under two-body gravity using
 * universal anomaly r(chi), handling bound, parabolic, hyperbolic, grazing,
 * near-radial, and strictly radial (h = 0) trajectories before any center singularity.
 */
function findKeplerSurfaceImpact(seg: {
  r0: Vec2
  v0: Vec2
  r0Mag: number
  sigma0: number
  alpha: number
  mu: number
}): { dt: number; point: Vec2 } | null {
  const { r0Mag, sigma0, alpha, mu } = seg
  const sqrtMu = Math.sqrt(mu)

  // Already at or below surface
  if (r0Mag <= R + GRAZING_EPS_KM) {
    if (sigma0 < -1e-12) {
      const scale = r0Mag > 0 ? R / r0Mag : 1
      return { dt: 0, point: { x: seg.r0.x * scale, y: seg.r0.y * scale } }
    }
    if (Math.abs(sigma0) <= 1e-12) {
      // Horizontal at surface: check if curvature pulls inward (r''(0) = 1 - alpha*r0 < 0 -> falls in)
      // r''(0) = 1 - alpha*r0 = v0^2*r0/mu - 1
      if (1 - alpha * r0Mag < -1e-12) {
        const scale = r0Mag > 0 ? R / r0Mag : 1
        return { dt: 0, point: { x: seg.r0.x * scale, y: seg.r0.y * scale } }
      }
      // Circular at surface or escaping horizontally: treat grazing at t=0 only if strictly below circular
      if (alpha > ALPHA_TRIG_THRESHOLD && 1 - alpha * r0Mag <= 1e-12) {
        return { dt: 0, point: { x: seg.r0.x, y: seg.r0.y } }
      }
      return null
    }
    // Moving outward from surface: only returns if bound
    if (alpha <= ALPHA_TRIG_THRESHOLD) return null
  }

  // Case 1: Bound orbit with well-conditioned alpha > 1e-9
  if (alpha > ALPHA_TRIG_THRESHOLD) {
    const sqrtAlpha = Math.sqrt(alpha)
    const A = 1 - alpha * r0Mag
    const B = sqrtAlpha * sigma0
    const e = Math.hypot(A, B)
    const rMin = (1 - e) / alpha

    if (rMin > R + GRAZING_EPS_KM) {
      return null
    }

    // Solve 1 - A cos(theta) + B sin(theta) = alpha * R
    // i.e., cos(theta + E0) = (1 - alpha*R) / e, where E0 = atan2(B, A)
    if (e < 1e-14) {
      // Circular orbit with radius <= R
      const scale = r0Mag > 0 ? R / r0Mag : 1
      return { dt: 0, point: { x: seg.r0.x * scale, y: seg.r0.y * scale } }
    }

    const E0 = Math.atan2(B, A)
    const cosTarget = Math.max(-1, Math.min(1, (1 - alpha * R) / e))
    const psi = Math.acos(cosTarget) // in [0, pi]

    // Descending crossing is at theta + E0 = -psi (mod 2pi)
    let thetaHit = (-psi - E0) % (2 * Math.PI)
    if (thetaHit <= 1e-12) {
      thetaHit += 2 * Math.PI
    }
    // If grazing (psi == 0) and we started right at periapsis, thetaHit = 2pi (one full orbit)
    // Wait: if r0 > R and psi > 0, check if we crossed before 2pi
    const chiHit = thetaHit / sqrtAlpha

    // Refine chiHit with 4 Newton steps on r(chi) - R = 0 if non-grazing
    let chi = chiHit
    if (rMin < R - 1e-6) {
      for (let i = 0; i < 6; i++) {
        const ev = evalUniversalRadiusAndTime(chi, r0Mag, sigma0, alpha, sqrtMu)
        const err = ev.r - R
        if (Math.abs(err) < 1e-10) break
        if (Math.abs(ev.dr) > 1e-12) {
          const next = chi - err / ev.dr
          if (next > 0 && next < (2 * Math.PI) / sqrtAlpha) {
            chi = next
          }
        }
      }
    }

    const ev = evalUniversalRadiusAndTime(chi, r0Mag, sigma0, alpha, sqrtMu)
    const st = stateFromChi(seg, chi)
    const pMag = Math.hypot(st.r.x, st.r.y)
    const scale = pMag > 0 ? R / pMag : 1
    return {
      dt: Math.max(0, ev.dt),
      point: { x: st.r.x * scale, y: st.r.y * scale },
    }
  }

  // Case 2: Parabolic, hyperbolic, or near-escape (alpha <= 1e-9)
  // If moving outward or horizontal (sigma0 >= 0), r(chi) increases monotonically -> no impact.
  if (sigma0 >= 0) {
    return null
  }

  // Moving inward (sigma0 < 0): r'(0) = sigma0 < 0 and r'(chi) increases monotonically to > 0
  // Bracket unique periapsis chiP where r'(chiP) = 0
  let loP = 0
  let hiP = Math.max(1, -2 * sigma0)
  for (let i = 0; i < 80; i++) {
    const ev = evalUniversalRadiusAndTime(hiP, r0Mag, sigma0, alpha, sqrtMu)
    if (ev.dr >= 0 || ev.r <= 0) break
    loP = hiP
    hiP *= 2
  }

  // Bisect for chiP where dr = 0 (or stop early if r already goes below 0 for radial fall)
  let chiP = hiP
  const hiEv = evalUniversalRadiusAndTime(hiP, r0Mag, sigma0, alpha, sqrtMu)
  if (hiEv.dr >= 0) {
    let a = loP
    let b = hiP
    for (let i = 0; i < 70; i++) {
      const mid = 0.5 * (a + b)
      const ev = evalUniversalRadiusAndTime(mid, r0Mag, sigma0, alpha, sqrtMu)
      if (Math.abs(ev.dr) < 1e-13 || b - a < 1e-13 * Math.max(1, mid)) {
        chiP = mid
        break
      }
      if (ev.dr < 0) a = mid
      else b = mid
      chiP = mid
    }
  }

  const periEv = evalUniversalRadiusAndTime(chiP, r0Mag, sigma0, alpha, sqrtMu)
  if (periEv.r > R + GRAZING_EPS_KM) {
    return null
  }

  // Grazing contact right at periapsis
  if (periEv.r >= R - GRAZING_EPS_KM) {
    const st = stateFromChi(seg, chiP)
    const pMag = Math.hypot(st.r.x, st.r.y)
    const scale = pMag > 0 ? R / pMag : 1
    return {
      dt: Math.max(0, periEv.dt),
      point: { x: st.r.x * scale, y: st.r.y * scale },
    }
  }

  // Strictly decreasing on [0, chiP] from r0 > R to periEv.r < R: bisect to machine precision
  let lo = 0
  let hi = chiP
  let chiHit = 0.5 * (lo + hi)
  for (let i = 0; i < 80; i++) {
    chiHit = 0.5 * (lo + hi)
    const ev = evalUniversalRadiusAndTime(chiHit, r0Mag, sigma0, alpha, sqrtMu)
    if (Math.abs(ev.r - R) < 1e-10 || hi - lo < 1e-13 * Math.max(1, chiHit)) {
      break
    }
    if (ev.r > R) lo = chiHit
    else hi = chiHit
  }

  const finalEv = evalUniversalRadiusAndTime(chiHit, r0Mag, sigma0, alpha, sqrtMu)
  const st = stateFromChi(seg, chiHit)
  const pMag = Math.hypot(st.r.x, st.r.y)
  const scale = pMag > 0 ? R / pMag : 1
  return {
    dt: Math.max(0, finalEv.dt),
    point: { x: st.r.x * scale, y: st.r.y * scale },
  }
}

/**
 * Create a new propagation segment anchored at (r0, v0, t0).
 */
export function createSegment(
  r0: Vec2,
  v0: Vec2,
  mass: number,
  gravityOn: boolean,
  t0 = 0
): PropagationSegment {
  const mu = MU * mass
  const r0Mag = Math.hypot(r0.x, r0.y)
  const v0Sq = v0.x * v0.x + v0.y * v0.y
  const v0Mag = Math.sqrt(v0Sq)
  const h = r0.x * v0.y - r0.y * v0.x
  const sigma0 = gravityOn ? (r0.x * v0.x + r0.y * v0.y) / Math.sqrt(mu) : 0
  const alpha = gravityOn ? 2 / r0Mag - v0Sq / mu : 0
  const energy = gravityOn ? 0.5 * v0Sq - mu / r0Mag : 0.5 * v0Sq

  const bound = gravityOn && alpha > 1e-12
  const period = bound ? (2 * Math.PI) / (Math.sqrt(mu) * Math.pow(alpha, 1.5)) : null

  const impact = gravityOn
    ? findKeplerSurfaceImpact({ r0, v0, r0Mag, sigma0, alpha, mu })
    : findStraightLineImpact(r0, v0)

  return {
    t0,
    r0: { ...r0 },
    v0: { ...v0 },
    mass,
    gravityOn,
    mu,
    r0Mag,
    v0Mag,
    sigma0,
    alpha,
    h,
    energy,
    period,
    impactDt: impact ? impact.dt : null,
    impactPoint: impact ? impact.point : null,
  }
}

/**
 * Solve universal Kepler equation for chi given dt >= 0 using safeguarded
 * Laguerre-Conway + bisection inside a guaranteed monotonic bracket.
 */
function solveUniversalChi(seg: PropagationSegment, dt: number): number {
  if (dt <= 0) return 0

  const { r0Mag, sigma0, alpha, mu } = seg
  const sqrtMu = Math.sqrt(mu)
  const target = sqrtMu * dt
  const oneMinusAlphaR0 = 1 - alpha * r0Mag

  const evalF = (chi: number) => {
    const chi2 = chi * chi
    const z = alpha * chi2
    const { c, s } = stumpffCS(z)
    const f = sigma0 * chi2 * c + oneMinusAlphaR0 * chi2 * chi * s + r0Mag * chi - target
    const df = sigma0 * chi * (1 - z * s) + oneMinusAlphaR0 * chi2 * c + r0Mag
    const d2f = sigma0 * (1 - z * c) + oneMinusAlphaR0 * chi * (1 - z * s)
    return { f, df, d2f }
  }

  let lo = 0
  let hi: number
  let chi: number

  if (alpha > ALPHA_TRIG_THRESHOLD) {
    hi = (2 * Math.PI) / Math.sqrt(alpha)
    // Initial Chobotov / Bate-Mueller-White guess
    chi = Math.min(hi * 0.999999, Math.max(1e-12, sqrtMu * dt * alpha))
    // Better guess for low-dt
    if (dt < (seg.period ?? Infinity) * 0.05) {
      chi = Math.min(hi * 0.999999, target / r0Mag)
    }
  } else {
    // Parabolic / hyperbolic: find upper bracket dynamically
    if (alpha < -ALPHA_TRIG_THRESHOLD) {
      const a = 1 / alpha // negative
      const denom = sigma0 + Math.sign(dt) * Math.sqrt(-a) * (1 - r0Mag * alpha)
      const arg = (-2 * mu * alpha * dt) / Math.max(1e-6, Math.abs(denom))
      chi = Math.sqrt(-a) * Math.log(Math.max(1.01, arg))
      if (!Number.isFinite(chi) || chi <= 0) chi = target / r0Mag
    } else {
      // Parabolic Barker-like initial guess
      chi = Math.cbrt(6 * target)
      if (!Number.isFinite(chi) || chi <= 0) chi = target / r0Mag
    }

    hi = Math.max(chi * 1.5, target / Math.max(1, r0Mag), 1)
    for (let i = 0; i < 80; i++) {
      if (evalF(hi).f >= 0) break
      lo = hi
      hi *= 2
    }
    chi = Math.min(hi, Math.max(lo, chi))
  }

  const tolF = 1e-12 * Math.max(1, target)
  const nOrder = 5 // Conway-Laguerre order

  for (let iter = 0; iter < 64; iter++) {
    const { f, df, d2f } = evalF(chi)
    if (f < 0) lo = Math.max(lo, chi)
    else hi = Math.min(hi, chi)

    if (Math.abs(f) <= tolF || hi - lo <= 1e-13 * Math.max(1, chi)) {
      return chi
    }

    let next: number
    if (df > 1e-14) {
      // Laguerre-Conway safeguarded step
      const disc = Math.abs(
        (nOrder - 1) * (nOrder - 1) * df * df - nOrder * (nOrder - 1) * f * d2f
      )
      const denom = df + (df >= 0 ? 1 : -1) * Math.sqrt(disc)
      const step = Math.abs(denom) > 1e-14 ? (nOrder * f) / denom : f / df
      next = chi - step
    } else {
      next = 0.5 * (lo + hi)
    }

    if (!Number.isFinite(next) || next <= lo || next >= hi) {
      next = 0.5 * (lo + hi)
    }

    if (Math.abs(next - chi) <= 1e-13 * Math.max(1, Math.abs(chi))) {
      return next
    }
    chi = next
  }

  return 0.5 * (lo + hi)
}

export interface PropagatedState extends StateVector {
  t: number
  impacted: boolean
  sweptAngle: number // signed radians swept since segment start t0
}

/**
 * Propagate a segment to absolute simulation time `t >= seg.t0`.
 * Stops cleanly on the surface at `seg.t0 + seg.impactDt` if impacting.
 * Wraps time modulo period ONLY for non-impacting bound orbits.
 */
export function propagateSegment(seg: PropagationSegment, t: number): PropagatedState {
  const rawDt = Math.max(0, t - seg.t0)
  const impacted = seg.impactDt !== null && rawDt >= seg.impactDt
  const effectiveDt = impacted ? seg.impactDt! : rawDt

  if (!seg.gravityOn) {
    const rx = seg.r0.x + seg.v0.x * effectiveDt
    const ry = seg.r0.y + seg.v0.y * effectiveDt
    const r = impacted && seg.impactPoint ? { ...seg.impactPoint } : { x: rx, y: ry }
    const startAng = Math.atan2(seg.r0.y, seg.r0.x)
    const curAng = Math.atan2(r.y, r.x)
    let dAng = curAng - startAng
    if (dAng > Math.PI) dAng -= 2 * Math.PI
    if (dAng < -Math.PI) dAng += 2 * Math.PI
    return {
      t: seg.t0 + effectiveDt,
      r,
      v: { ...seg.v0 },
      impacted,
      sweptAngle: dAng,
    }
  }

  let wrappedDt = effectiveDt
  let fullOrbits = 0
  if (seg.period !== null && seg.period > 0 && seg.impactDt === null) {
    fullOrbits = Math.floor(effectiveDt / seg.period)
    wrappedDt = effectiveDt - fullOrbits * seg.period
  }

  const chi = solveUniversalChi(seg, wrappedDt)
  const st = stateFromChi(seg, chi)

  if (impacted && seg.impactPoint) {
    st.r = { ...seg.impactPoint }
  }

  // Exact swept angle within the current revolution
  const dir = seg.h >= 0 ? 1 : -1
  let swept = 0
  if (Math.abs(seg.h) > 1e-9) {
    const startAng = Math.atan2(seg.r0.y, seg.r0.x)
    const curAng = Math.atan2(st.r.y, st.r.x)
    let delta = (curAng - startAng) * dir
    // Normalize delta into [0, 2pi)
    delta = ((delta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    // Guard against tiny negative wrap right near t = 0 or integer period
    if (wrappedDt > 0 && seg.period !== null && wrappedDt > seg.period * 0.5 && delta < 1e-4) {
      delta = 2 * Math.PI
    } else if (wrappedDt < 1e-6 && delta > Math.PI) {
      delta = 0
    }
    swept = dir * (fullOrbits * 2 * Math.PI + delta)
  }

  return {
    t: seg.t0 + effectiveDt,
    r: st.r,
    v: st.v,
    impacted,
    sweptAngle: swept,
  }
}

/**
 * Recompute full orbital elements directly from arbitrary planar state vectors (r, v),
 * including below the launch altitude range or after mid-flight gravity restore.
 */
export function analyzeState(
  r: Vec2,
  v: Vec2,
  mass: number,
  gravityOn: boolean
): StateAnalysis {
  const rMag = Math.hypot(r.x, r.y)
  const vSq = v.x * v.x + v.y * v.y
  const vMag = Math.sqrt(vSq)
  const altitude = rMag - R
  const h = r.x * v.y - r.y * v.x

  if (!gravityOn) {
    const impact = findStraightLineImpact(r, v)
    return {
      kind: impact ? 'gravity-off-impact' : 'gravity-off-escape',
      altitude,
      speed: vMag,
      acceleration: 0,
      circularSpeed: 0,
      escapeSpeed: null,
      eccentricity: null,
      periAltitude: null,
      apoAltitude: null,
      periPoint: null,
      apoPoint: null,
      period: null,
      specificEnergy: 0.5 * vSq,
      angularMomentum: h,
      isRadial: Math.abs(h) < 1e-6 * rMag,
      impactDt: impact ? impact.dt : null,
      impactPoint: impact ? impact.point : null,
    }
  }

  const mu = MU * mass
  const circularSpeed = Math.sqrt(mu / rMag)
  const escapeSpeed = circularSpeed * Math.SQRT2
  const acceleration = (1000 * mu) / (rMag * rMag) // m/s^2
  const specificEnergy = 0.5 * vSq - mu / rMag
  const rv = r.x * v.x + r.y * v.y
  const isRadial = Math.abs(h) < 1e-6 * Math.sqrt(mu * R)

  // Eccentricity vector: eVec = ((v^2 - mu/r) r - (r.v) v) / mu
  const c1 = (vSq - mu / rMag) / mu
  const c2 = rv / mu
  const ex = c1 * r.x - c2 * v.x
  const ey = c1 * r.y - c2 * v.y
  const eccentricity = Math.hypot(ex, ey)

  const q = 1 - vSq / (escapeSpeed * escapeSpeed) // = 1 - (v/v_esc)^2
  const bound = q > 1e-12
  const axis = bound ? rMag / (2 * q) : null

  const seg = createSegment(r, v, mass, true, 0)
  const hits = seg.impactDt !== null

  let kind: OrbitKind
  if (hits) {
    kind = 'impact'
  } else if (!bound) {
    kind = q < -1e-12 ? 'hyperbolic' : 'parabolic'
  } else if (eccentricity < 1e-7 && !isRadial) {
    kind = 'circular'
  } else {
    kind = 'elliptical'
  }

  // Compute physical apsis positions and hide unreachable apsides
  const eHatX = eccentricity > 1e-12 ? ex / eccentricity : r.x / rMag
  const eHatY = eccentricity > 1e-12 ? ey / eccentricity : r.y / rMag

  let periAltitude: number | null = null
  let apoAltitude: number | null = null
  let periPoint: Vec2 | null = null
  let apoPoint: Vec2 | null = null

  if (!hits) {
    const rPeri = isRadial
      ? 0
      : (h * h) / (mu * (1 + eccentricity))
    // On unbound trajectories, perigee is only reachable in the future if moving inward (rv < 0)
    const periReachable = bound || rv <= 1e-9
    if (periReachable && rPeri >= R - GRAZING_EPS_KM) {
      periAltitude = rPeri - R
      periPoint = { x: eHatX * rPeri, y: eHatY * rPeri }
    }
    if (bound && axis !== null) {
      const rApo = axis * (1 + eccentricity)
      apoAltitude = rApo - R
      apoPoint = { x: -eHatX * rApo, y: -eHatY * rApo }
    }
  } else if (bound && axis !== null && rv > 0) {
    // Suborbital / impacting trajectory launched upward: apogee IS reached before falling back to Earth!
    const rApo = isRadial ? 2 / seg.alpha : axis * (1 + eccentricity)
    if (rApo > R) {
      apoAltitude = rApo - R
      const dirX = isRadial ? r.x / rMag : -eHatX
      const dirY = isRadial ? r.y / rMag : -eHatY
      apoPoint = { x: dirX * rApo, y: dirY * rApo }
    }
  }

  const period = bound && !hits && axis !== null ? 2 * Math.PI * Math.sqrt((axis * axis * axis) / mu) : null

  return {
    kind,
    altitude,
    speed: vMag,
    acceleration,
    circularSpeed,
    escapeSpeed,
    eccentricity,
    periAltitude,
    apoAltitude,
    periPoint,
    apoPoint,
    period,
    specificEnergy,
    angularMomentum: h,
    isRadial,
    impactDt: seg.impactDt,
    impactPoint: seg.impactPoint,
  }
}

/**
 * Sample a segment's future trajectory using the exact same universal-variable
 * propagator used during playback.
 * - Bound non-impacting: full closed orbit (uniform in universal anomaly chi).
 * - Impacting: stops cleanly on Earth's surface (r = R) with zero subterranean points.
 * - Unbound / gravity-off escape: clips cleanly to `clipRadiusKm` with continuation direction.
 */
export function sampleSegmentPath(
  seg: PropagationSegment,
  options?: { numPoints?: number; clipRadiusKm?: number }
): SampledPath {
  const numPoints = options?.numPoints ?? 220
  const clipRadiusKm = options?.clipRadiusKm ?? Math.max(22 * R, seg.r0Mag * 2.5)

  // Gravity OFF: straight line
  if (!seg.gravityOn) {
    if (seg.v0Mag < 1e-12) {
      return {
        points: [{ ...seg.r0 }],
        closed: false,
        clipped: false,
        continuationDir: null,
        impactPoint: seg.impactPoint,
      }
    }

    if (seg.impactDt !== null && seg.impactPoint) {
      const pts: Vec2[] = []
      const steps = Math.max(12, Math.min(64, numPoints))
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps
        const t = seg.t0 + frac * seg.impactDt
        pts.push(propagateSegment(seg, t).r)
      }
      return {
        points: pts,
        closed: false,
        clipped: false,
        continuationDir: null,
        impactPoint: seg.impactPoint,
      }
    }

    // Ray-circle exit at clipRadiusKm
    const r0Sq = seg.r0.x * seg.r0.x + seg.r0.y * seg.r0.y
    const rv = seg.r0.x * seg.v0.x + seg.r0.y * seg.v0.y
    const vSq = seg.v0Mag * seg.v0Mag
    const c = r0Sq - clipRadiusKm * clipRadiusKm
    const disc = Math.max(0, 4 * rv * rv - 4 * vSq * c)
    const dtExit = Math.max(10, (-2 * rv + Math.sqrt(disc)) / (2 * vSq))

    const pts: Vec2[] = []
    const steps = 48
    for (let i = 0; i <= steps; i++) {
      const t = seg.t0 + (i / steps) * dtExit
      pts.push(propagateSegment(seg, t).r)
    }
    return {
      points: pts,
      closed: false,
      clipped: true,
      continuationDir: { x: seg.v0.x / seg.v0Mag, y: seg.v0.y / seg.v0Mag },
      impactPoint: null,
    }
  }

  // Gravity ON, impacting: sample in universal anomaly from 0 to chiImpact
  if (seg.impactDt !== null && seg.impactPoint) {
    const chiEnd = solveUniversalChi(seg, seg.impactDt)
    const pts: Vec2[] = []
    const steps = Math.max(48, Math.floor(numPoints * 0.75))
    for (let i = 0; i <= steps; i++) {
      const chi = (i / steps) * chiEnd
      const st = stateFromChi(seg, chi)
      if (i === steps) {
        pts.push({ ...seg.impactPoint })
      } else {
        // Clamp against tiny numerical dip below R
        const mag = Math.hypot(st.r.x, st.r.y)
        if (mag < R) {
          pts.push({ x: (st.r.x / mag) * R, y: (st.r.y / mag) * R })
        } else {
          pts.push(st.r)
        }
      }
    }
    return {
      points: pts,
      closed: false,
      clipped: false,
      continuationDir: null,
      impactPoint: seg.impactPoint,
    }
  }

  // Gravity ON, bound non-impacting: full closed orbit sampled uniformly in chi (eccentric anomaly)
  if (seg.alpha > ALPHA_TRIG_THRESHOLD && seg.period !== null) {
    const chiPeriod = (2 * Math.PI) / Math.sqrt(seg.alpha)
    // If very large eccentric ellipse exceeds clipRadiusKm, still close full ellipse so fit works!
    const pts: Vec2[] = []
    for (let i = 0; i <= numPoints; i++) {
      const chi = (i / numPoints) * chiPeriod
      const st = stateFromChi(seg, chi)
      pts.push(st.r)
    }
    // Close exactly on start point
    pts[pts.length - 1] = { ...pts[0] }
    return {
      points: pts,
      closed: true,
      clipped: false,
      continuationDir: null,
      impactPoint: null,
    }
  }

  // Gravity ON, unbound (parabolic, hyperbolic, or near-escape): clip smoothly at clipRadiusKm
  const sqrtMu = Math.sqrt(seg.mu)
  let lo = 0
  let hi = 1
  for (let i = 0; i < 80; i++) {
    const ev = evalUniversalRadiusAndTime(hi, seg.r0Mag, seg.sigma0, seg.alpha, sqrtMu)
    if (ev.r >= clipRadiusKm && ev.dr > 0) break
    lo = hi
    hi *= 2
  }
  // Bisect for exact crossing of clipRadiusKm on the outbound leg
  let chiClip = hi
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi)
    const ev = evalUniversalRadiusAndTime(mid, seg.r0Mag, seg.sigma0, seg.alpha, sqrtMu)
    if (ev.r >= clipRadiusKm && ev.dr > 0) {
      hi = mid
      chiClip = mid
    } else {
      lo = mid
    }
  }

  const pts: Vec2[] = []
  const steps = Math.max(96, Math.floor(numPoints * 0.8))
  for (let i = 0; i <= steps; i++) {
    const chi = (i / steps) * chiClip
    pts.push(stateFromChi(seg, chi).r)
  }
  const endState = stateFromChi(seg, chiClip)
  const vEnd = Math.hypot(endState.v.x, endState.v.y)
  const continuationDir =
    vEnd > 1e-12 ? { x: endState.v.x / vEnd, y: endState.v.y / vEnd } : null

  return {
    points: pts,
    closed: false,
    clipped: true,
    continuationDir,
    impactPoint: null,
  }
}

/**
 * Plain-English one-sentence explanation for telemetry and first-minute guidance.
 */
export function describeOutcome(analysis: StateAnalysis, gravityOn: boolean): {
  label: string
  sentence: string
  tone: 'path' | 'speed' | 'gravity' | 'impact' | 'neutral'
} {
  if (!gravityOn) {
    if (analysis.kind === 'gravity-off-impact') {
      return {
        label: 'Straight-line impact',
        sentence: 'Without gravity, the satellite coasts straight toward Earth.',
        tone: 'impact',
      }
    }
    return {
      label: 'Gravity off · Inertial coast',
      sentence: 'Without gravity, inertia carries the satellite along a straight tangent line.',
      tone: 'gravity',
    }
  }

  switch (analysis.kind) {
    case 'impact':
      return {
        label: 'Suborbital impact',
        sentence: 'This path reaches Earth. Try a little more speed.',
        tone: 'impact',
      }
    case 'circular':
      return {
        label: 'Circular orbit',
        sentence: 'Forward speed matches Earth’s curvature, keeping altitude constant.',
        tone: 'speed',
      }
    case 'elliptical':
      return {
        label: 'Elliptical orbit',
        sentence: 'Gravity bends the path into a closed loop that speeds up near perigee.',
        tone: 'path',
      }
    case 'parabolic':
      return {
        label: 'Escape threshold',
        sentence: 'Exact parabolic escape speed — the path opens forever with zero excess speed.',
        tone: 'gravity',
      }
    case 'hyperbolic':
      return {
        label: 'Hyperbolic escape',
        sentence: 'Speed exceeds Earth’s pull, opening the trajectory into deep space.',
        tone: 'gravity',
      }
    default:
      return {
        label: 'In flight',
        sentence: 'Gravity curves the satellite’s path around Earth.',
        tone: 'neutral',
      }
  }
}
