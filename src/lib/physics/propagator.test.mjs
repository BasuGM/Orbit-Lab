import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, MU, presets, R, speeds } from './orbit.ts'
import {
  analyzeState,
  createSegment,
  DEFAULT_LAUNCH_CONFIG,
  launchStateVector,
  propagateSegment,
  sampleSegmentPath,
  stateVectorToLaunchParams,
} from './propagator.ts'
import { parseShareQuery, serializeShareQuery } from './query.ts'
import { SimulationController } from './simulation.ts'

test('400 km circular orbit: 100-period drift < 1e-6 and exact energy/momentum conservation', () => {
  const { circular } = speeds(400, 1)
  const info = analyze(400, circular, 0, 1)
  assert.ok(info.period !== null)

  const init = launchStateVector({
    ...DEFAULT_LAUNCH_CONFIG,
    altitude: 400,
    velocity: circular,
    angle: 0,
    mass: 1,
    azimuth: 30,
  })
  const seg = createSegment(init.r, init.v, 1, true, 0)
  const r0 = Math.hypot(init.r.x, init.r.y)
  const v0 = Math.hypot(init.v.x, init.v.y)
  const e0 = 0.5 * v0 * v0 - MU / r0
  const h0 = init.r.x * init.v.y - init.r.y * init.v.x

  const st100 = propagateSegment(seg, info.period * 100)
  const r100 = Math.hypot(st100.r.x, st100.r.y)
  const v100 = Math.hypot(st100.v.x, st100.v.y)
  const e100 = 0.5 * v100 * v100 - MU / r100
  const h100 = st100.r.x * st100.v.y - st100.r.y * st100.v.x

  assert.equal(st100.impacted, false)
  assert.ok(Math.abs(r100 - r0) / r0 < 1e-6, `radius rel err ${Math.abs(r100 - r0) / r0}`)
  assert.ok(Math.abs(v100 - v0) / v0 < 1e-6, `speed rel err ${Math.abs(v100 - v0) / v0}`)
  assert.ok(Math.abs(e100 - e0) / Math.abs(e0) < 1e-9, `energy drift ${Math.abs(e100 - e0) / Math.abs(e0)}`)
  assert.ok(Math.abs(h100 - h0) / Math.abs(h0) < 1e-9, `momentum drift ${Math.abs(h100 - h0) / Math.abs(h0)}`)
})

test('elliptical orbit conserves specific energy and angular momentum across all phases', () => {
  const init = launchStateVector({
    ...DEFAULT_LAUNCH_CONFIG,
    altitude: 400,
    velocity: 9.2,
    angle: 15,
    mass: 1,
    azimuth: 45,
  })
  const seg = createSegment(init.r, init.v, 1, true, 0)
  assert.ok(seg.period !== null)

  for (const frac of [0.1, 0.25, 0.5, 0.73, 0.99, 3.4, 17.8]) {
    const st = propagateSegment(seg, seg.period * frac)
    const r = Math.hypot(st.r.x, st.r.y)
    const v = Math.hypot(st.v.x, st.v.y)
    const e = 0.5 * v * v - MU / r
    const h = st.r.x * st.v.y - st.r.y * st.v.x
    assert.ok(Number.isFinite(r) && Number.isFinite(v))
    assert.ok(Math.abs(e - seg.energy) / Math.abs(seg.energy) < 1e-9)
    assert.ok(Math.abs(h - seg.h) / Math.abs(seg.h) < 1e-9)
  }
})

test('1x and 10,000x produce identical positions and speeds at equal simulation time', () => {
  const cfg = { ...DEFAULT_LAUNCH_CONFIG, altitude: 550, velocity: 8.4, angle: 8, azimuth: 20 }
  const simSlow = new SimulationController(cfg)
  const simFast = new SimulationController(cfg)

  const totalSimTime = 4000 // seconds
  // 1x: 4000 steps of 1s
  for (let i = 0; i < 4000; i++) simSlow.step(1)
  // 10,000x: 4 steps of 1000s
  for (let i = 0; i < 4; i++) simFast.step(1000)

  assert.equal(simSlow.simTime, totalSimTime)
  assert.equal(simFast.simTime, totalSimTime)
  assert.ok(Math.hypot(simSlow.currentR.x - simFast.currentR.x, simSlow.currentR.y - simFast.currentR.y) < 1e-6)
  assert.ok(Math.hypot(simSlow.currentV.x - simFast.currentV.x, simSlow.currentV.y - simFast.currentV.y) < 1e-9)
  assert.equal(simSlow.laps, simFast.laps)
})

test('grazing contact (exact r_p = R) detects impact cleanly with zero subterranean points', () => {
  // For apogee at r_a = R + 400 and perigee at r_p = R:
  // a = (r_a + R) / 2, v_a = sqrt(MU * (2/r_a - 1/a))
  const rA = R + 400
  const a = (rA + R) / 2
  const vGrazing = Math.sqrt(MU * (2 / rA - 1 / a))
  const init = launchStateVector({
    ...DEFAULT_LAUNCH_CONFIG,
    altitude: 400,
    velocity: vGrazing,
    angle: 0,
    azimuth: 0,
  })
  const seg = createSegment(init.r, init.v, 1, true, 0)
  assert.ok(seg.impactDt !== null && seg.impactDt > 0)
  const path = sampleSegmentPath(seg)
  assert.ok(path.impactPoint !== null)
  for (const pt of path.points) {
    assert.ok(Math.hypot(pt.x, pt.y) >= R - 1e-5, 'no subterranean point on grazing path')
  }
  // Stepping far past impact stays clamped on surface with 0 laps
  const sim = new SimulationController({
    ...DEFAULT_LAUNCH_CONFIG,
    altitude: 400,
    velocity: vGrazing,
    angle: 0,
  })
  sim.step(1e6)
  assert.equal(sim.impacted, true)
  assert.equal(sim.laps, 0)
  assert.ok(Math.abs(Math.hypot(sim.currentR.x, sim.currentR.y) - R) < 1e-4)
})

test('zero speed and strictly radial falls stop at surface before center singularity', () => {
  for (const cfg of [
    { ...DEFAULT_LAUNCH_CONFIG, altitude: 400, velocity: 0, angle: 0 },
    { ...DEFAULT_LAUNCH_CONFIG, altitude: 1000, velocity: 3, angle: -90 },
    { ...DEFAULT_LAUNCH_CONFIG, altitude: 400, velocity: 4, angle: 90 }, // rises then falls back!
    { ...DEFAULT_LAUNCH_CONFIG, altitude: 400, velocity: 12, angle: -90 }, // inward unbound radial impact
  ]) {
    const sim = new SimulationController(cfg)
    const seg = sim.segments[0]
    assert.ok(seg.impactDt !== null && seg.impactDt > 0, `expected impact for v=${cfg.velocity}, ang=${cfg.angle}`)
    const path = sampleSegmentPath(seg)
    assert.ok(path.points.length >= 2)
    for (const pt of path.points) {
      assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y))
      assert.ok(Math.hypot(pt.x, pt.y) >= R - 1e-5)
    }
    sim.step(seg.impactDt * 2 + 5000)
    assert.equal(sim.impacted, true)
    assert.equal(sim.laps, 0)
    assert.ok(Math.abs(Math.hypot(sim.currentR.x, sim.currentR.y) - R) < 1e-4)
    assert.ok(Number.isFinite(sim.currentV.x) && Number.isFinite(sim.currentV.y))
  }
})

test('near-radial trajectories (angle = -89.99 deg and +89.99 deg) stay finite and accurate', () => {
  for (const angle of [-89.99, 89.99]) {
    const init = launchStateVector({
      ...DEFAULT_LAUNCH_CONFIG,
      altitude: 800,
      velocity: 5,
      angle,
    })
    const seg = createSegment(init.r, init.v, 1, true, 0)
    assert.ok(seg.impactDt !== null && Number.isFinite(seg.impactDt))
    const mid = propagateSegment(seg, seg.impactDt * 0.5)
    assert.ok(Number.isFinite(mid.r.x) && Number.isFinite(mid.r.y))
    assert.ok(Math.hypot(mid.r.x, mid.r.y) > R)
  }
})

test('near-escape stability across parabolic boundary (v_esc - 1e-5, v_esc, v_esc + 1e-5)', () => {
  const { escape } = speeds(400, 1)
  for (const dv of [-1e-5, -1e-10, 0, 1e-10, 1e-5, 1.5]) {
    const v = escape + dv
    const init = launchStateVector({
      ...DEFAULT_LAUNCH_CONFIG,
      altitude: 400,
      velocity: v,
      angle: 0,
    })
    const seg = createSegment(init.r, init.v, 1, true, 0)
    const st = propagateSegment(seg, 3600)
    const r = Math.hypot(st.r.x, st.r.y)
    const spd = Math.hypot(st.v.x, st.v.y)
    assert.ok(Number.isFinite(r) && r > R + 400)
    assert.ok(Number.isFinite(spd) && spd > 0)
    const e = 0.5 * spd * spd - MU / r
    assert.ok(Math.abs(e - seg.energy) < 1e-7, `near-escape energy err ${Math.abs(e - seg.energy)}`)
    const path = sampleSegmentPath(seg)
    assert.ok(path.points.length > 20)
  }
})

test('outward escape and inward unbound impact behave correctly', () => {
  // Outward escape: never impacts
  const outInit = launchStateVector({ ...DEFAULT_LAUNCH_CONFIG, altitude: 400, velocity: 12, angle: 45 })
  const outSeg = createSegment(outInit.r, outInit.v, 1, true, 0)
  assert.equal(outSeg.impactDt, null)
  const outPath = sampleSegmentPath(outSeg)
  assert.equal(outPath.clipped, true)
  assert.ok(outPath.continuationDir !== null)

  // Inward unbound impact: hits surface before periapsis
  const inInit = launchStateVector({ ...DEFAULT_LAUNCH_CONFIG, altitude: 2000, velocity: 12, angle: -45 })
  const inSeg = createSegment(inInit.r, inInit.v, 1, true, 0)
  assert.ok(inSeg.impactDt !== null && inSeg.impactDt > 0)
  assert.ok(inSeg.impactPoint !== null)
})

test('gravity toggled off and restored mid-flight preserves state and recomputes elements (even below 200 km)', () => {
  // Start suborbital at 250 km, let it fall below 200 km, toggle gravity off, coast, restore gravity
  const sim = new SimulationController({
    ...DEFAULT_LAUNCH_CONFIG,
    altitude: 250,
    velocity: 7.4,
    angle: -5,
    gravityOn: true,
  })
  sim.step(95)
  const altMid = Math.hypot(sim.currentR.x, sim.currentR.y) - R
  assert.ok(altMid < 200 && altMid > 0, `expected altitude < 200 km, got ${altMid}`)

  const rBefore = { ...sim.currentR }
  const vBefore = { ...sim.currentV }
  sim.toggleGravityMidFlight(false)

  // Position and velocity preserved identically; orbital elements hidden
  assert.deepEqual(sim.currentR, rBefore)
  assert.deepEqual(sim.currentV, vBefore)
  const offSnap = sim.getTelemetrySnapshot()
  assert.equal(offSnap.gravityOn, false)
  assert.equal(offSnap.period, null)
  assert.equal(offSnap.eccentricity, null)
  assert.equal(offSnap.escapeSpeed, null)
  assert.equal(offSnap.acceleration, 0)

  // Coast in straight line
  sim.step(30)
  assert.ok(Math.hypot(sim.currentV.x - vBefore.x, sim.currentV.y - vBefore.y) < 1e-12)

  // Restore gravity mid-flight: recomputes elements directly from current state vectors
  const rRestore = { ...sim.currentR }
  const vRestore = { ...sim.currentV }
  sim.toggleGravityMidFlight(true)
  assert.deepEqual(sim.currentR, rRestore)
  assert.deepEqual(sim.currentV, vRestore)
  const onSnap = sim.getTelemetrySnapshot()
  assert.equal(onSnap.gravityOn, true)
  assert.ok(onSnap.escapeSpeed !== null && onSnap.escapeSpeed > 0)
  assert.ok(onSnap.acceleration > 0)
  assert.ok(onSnap.eccentricity !== null)
})

test('rewind branches history cleanly and reset clears elapsed time', () => {
  const sim = new SimulationController({ ...DEFAULT_LAUNCH_CONFIG, altitude: 400, velocity: speeds(400).circular })
  sim.step(100)
  sim.step(100)
  sim.step(100)
  assert.equal(sim.simTime, 300)
  assert.equal(sim.canRewind(), true)

  const ok = sim.rewindPrevious()
  assert.equal(ok, true)
  assert.ok(sim.simTime < 300)
  const rewoundT = sim.simTime

  // Toggle gravity at rewound point -> branches and discards later history
  sim.toggleGravityMidFlight(false)
  sim.step(50)
  assert.equal(sim.simTime, rewoundT + 50)
  assert.equal(sim.currentGravityOn, false)

  // Reset restores launch config and clears elapsed time
  sim.resetToLaunch()
  assert.equal(sim.simTime, 0)
  assert.equal(sim.currentGravityOn, true)
  assert.equal(sim.canRewind(), false)
})

test('stateVectorToLaunchParams round-trips drag and numeric edits accurately', () => {
  const cfg = { altitude: 1250, velocity: 8.35, angle: 18.5, mass: 1, gravityOn: true, azimuth: 142 }
  const sv = launchStateVector(cfg)
  const back = stateVectorToLaunchParams(sv.r, sv.v)
  assert.ok(Math.abs(back.altitude - cfg.altitude) < 1e-9)
  assert.ok(Math.abs(back.velocity - cfg.velocity) < 1e-9)
  assert.ok(Math.abs(back.angle - cfg.angle) < 1e-9)
  assert.ok(Math.abs(back.azimuth - cfg.azimuth) < 1e-9)
})

test('share URL query parameters round-trip and reject malformed values gracefully', () => {
  const cfg = { altitude: 400, velocity: 6, angle: 0, mass: 1, gravityOn: true, azimuth: 60 }
  const qs = serializeShareQuery(cfg)
  const parsed = parseShareQuery(new URLSearchParams(qs))
  assert.equal(parsed.warnings.length, 0)
  assert.equal(parsed.config.altitude, 400)
  assert.equal(parsed.config.velocity, 6)
  assert.equal(parsed.config.azimuth, 60)

  const malformed = parseShareQuery(
    new URLSearchParams('altitude=-50&velocity=abc&angle=120&mass=99&gravity=maybe&azimuth=NaN')
  )
  assert.equal(malformed.warnings.length, 6)
  assert.equal(malformed.config.altitude, DEFAULT_LAUNCH_CONFIG.altitude)
  assert.equal(malformed.config.velocity, DEFAULT_LAUNCH_CONFIG.velocity)
})

test('analyzeState agrees with kit analyze across all presets', () => {
  for (const h of Object.values(presets)) {
    const { circular } = speeds(h, 1)
    const kit = analyze(h, circular, 0, 1)
    const sv = launchStateVector({ ...DEFAULT_LAUNCH_CONFIG, altitude: h, velocity: circular, angle: 0 })
    const st = analyzeState(sv.r, sv.v, 1, true)
    assert.equal(st.kind, kit.kind)
    assert.ok(Math.abs((st.period ?? 0) - (kit.period ?? 0)) < 1e-6)
    assert.ok(Math.abs(st.acceleration - kit.acceleration) < 1e-9)
  }
})
