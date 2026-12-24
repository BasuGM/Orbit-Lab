import { DEFAULT_LAUNCH_CONFIG, LIMITS, normalizeAzimuth, type LaunchConfig } from './propagator.ts'

export interface ParsedQueryResult {
  config: LaunchConfig
  hasParams: boolean
  warnings: string[]
}

function parseFiniteInRange(
  raw: string | null,
  name: string,
  min: number,
  max: number,
  fallback: number,
  warnings: string[]
): number {
  if (raw === null || raw === '') return fallback
  const n = Number(raw)
  if (!Number.isFinite(n) || n < min || n > max) {
    warnings.push(`Ignored invalid ${name} (${raw}); expected ${min}–${max}.`)
    return fallback
  }
  return n
}

/**
 * Parse and strictly validate share URL query parameters.
 * Rejects malformed or out-of-range values gracefully without throwing.
 */
export function parseShareQuery(searchParams: URLSearchParams): ParsedQueryResult {
  const keys = ['altitude', 'velocity', 'angle', 'mass', 'gravity', 'azimuth']
  const hasParams = keys.some((k) => searchParams.has(k))
  const warnings: string[] = []

  if (!hasParams) {
    return {
      config: { ...DEFAULT_LAUNCH_CONFIG },
      hasParams: false,
      warnings,
    }
  }

  const altitude = parseFiniteInRange(
    searchParams.get('altitude'),
    'altitude',
    LIMITS.altitudeMin,
    LIMITS.altitudeMax,
    DEFAULT_LAUNCH_CONFIG.altitude,
    warnings
  )
  const velocity = parseFiniteInRange(
    searchParams.get('velocity'),
    'velocity',
    LIMITS.velocityMin,
    LIMITS.velocityMax,
    DEFAULT_LAUNCH_CONFIG.velocity,
    warnings
  )
  const angle = parseFiniteInRange(
    searchParams.get('angle'),
    'angle',
    LIMITS.angleMin,
    LIMITS.angleMax,
    DEFAULT_LAUNCH_CONFIG.angle,
    warnings
  )
  const mass = parseFiniteInRange(
    searchParams.get('mass'),
    'mass',
    LIMITS.massMin,
    LIMITS.massMax,
    DEFAULT_LAUNCH_CONFIG.mass,
    warnings
  )

  let gravityOn = DEFAULT_LAUNCH_CONFIG.gravityOn
  const rawGravity = searchParams.get('gravity')
  if (rawGravity !== null && rawGravity !== '') {
    if (rawGravity === '1' || rawGravity === 'true') {
      gravityOn = true
    } else if (rawGravity === '0' || rawGravity === 'false') {
      gravityOn = false
    } else {
      warnings.push(`Ignored invalid gravity (${rawGravity}); expected 0 or 1.`)
    }
  }

  let azimuth = DEFAULT_LAUNCH_CONFIG.azimuth
  const rawAzimuth = searchParams.get('azimuth')
  if (rawAzimuth !== null && rawAzimuth !== '') {
    const n = Number(rawAzimuth)
    if (!Number.isFinite(n) || n < -360 || n > 360) {
      warnings.push(`Ignored invalid azimuth (${rawAzimuth}); expected -360–360.`)
    } else {
      azimuth = normalizeAzimuth(n)
    }
  }

  return {
    config: { altitude, velocity, angle, mass, gravityOn, azimuth },
    hasParams: true,
    warnings,
  }
}

/**
 * Serialize initial launch conditions only (no elapsed time or runtime state).
 */
export function serializeShareQuery(config: LaunchConfig): string {
  const params = new URLSearchParams()
  params.set('altitude', String(Number(config.altitude.toFixed(2))))
  params.set('velocity', String(Number(config.velocity.toFixed(6))))
  params.set('angle', String(Number(config.angle.toFixed(2))))
  params.set('mass', String(Number(config.mass.toFixed(3))))
  params.set('gravity', config.gravityOn ? '1' : '0')
  params.set('azimuth', String(Number(normalizeAzimuth(config.azimuth).toFixed(2))))
  return `?${params.toString()}`
}
