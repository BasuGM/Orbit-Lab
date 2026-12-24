# Engineering and acceptance checks

Run node --test orbit.test.mjs from the extracted folder with Node 24. Keep the test import relative to orbit.ts when moving the files. The tests exercise launch calculations only.

## Contract

- speeds(altitude, mass) returns circular and escape speed in km/s. analyze(altitude, velocity, angle, mass) assumes gravity is on. It returns a future outcome, osculating apsis altitudes in km, acceleration in m/s² and period in seconds. Use raw precision internally. A negative theoretical periAltitude is not a physical underground trajectory. Hide unreachable apsides. Show a dash for null values. Do not use eccentricity alone to classify radial flight.
- Work in km and seconds. For zero azimuth start at (R+h,0) with velocity (v sin θ,v cos θ). Rotate both vectors by start azimuth. Scale positions by 1/R only for rendering. Keep camera, globe rotation and physics independent.
- Implement propagation separately. Prefer universal-variable Kepler propagation from the launch state with a bracketed solver and stable near-zero Stumpff functions. Split long intervals at events. For bound orbits locate the first future surface crossing on the descending arc before wrapping time. For radial falls handle impact before the centre singularity. Never depend on endpoints alone to detect impacts. Stop at the surface. Use the same solver for preview and playback. Clip open paths to a finite view and mark continuation.
- Gravity off preserves current position and velocity. Use straight-line motion with ray/sphere collision detection. Hide orbital elements. Restoring gravity starts a new propagation segment from that instant. Recompute elements directly from state vectors, including below the launch altitude range.
- Keep time and vectors outside React render state. Publish telemetry at 10 Hz and use ring buffers. Cap DPR at 1.5, start with 2K Earth textures, reuse geometry and dispose GPU resources. Target smooth 60 fps on an 8 GB M1 Air. Measure before claiming performance. Provide a 2D fallback if WebGL fails. Avoid a WebGL context per preview.
- Use static export with client query parsing after hydration or a Suspense boundary. Verify direct route reloads. Keep progress and preferences versioned. Support keyboard-only operation and announce state changes without reading every telemetry tick.

## Before shipping

- [ ] Compare 400 km circular flight after 100 periods to its initial radius and speed. Aim for relative error below 1e−6. Compare equal simulation times at 1× and 10,000×.
- [ ] Test grazing contact, radial fall, inward unbound impact, outward escape, zero speed and gravity toggled mid-flight. No NaNs, phantom laps or subterranean trails.
- [ ] Confirm drag and number edits agree, shortcuts preserve precision, share links round-trip, rewind branches and reset clears elapsed time.
- [ ] Complete all five experiments, reload progress, exercise all six lesson links and test denied local storage.
- [ ] Inspect screenshots at 1440×900, 1280×800, 1024×768, 390×844, 360×740 and 844×390. Check long readings, 200% zoom, open drawers, focus order, clipped menus, chart labels and camera fit.
- [ ] Verify reduced motion disables decorative animations and camera flights while keeping user-controlled physics available. Pause by default. Check keyboard, touch and screen-reader status.
- [ ] Run lint, type checks, physics tests, browser smoke tests and production build. Report measured results, asset licences and anything unverified.
