# OrbitLab
## The art of staying in orbit

Why does a satellite keep falling without hitting Earth? Let visitors answer by moving a single arrow. A slow launch draws a short arc into Earth. Increase speed and the arc closes around the planet. Keep pulling and the far side opens into space.

### First minute

Open / directly on a paused, ready-to-launch 400 km circular orbit. Put the satellite near two o’clock, its green velocity handle pointing along the tangent. Show “Drag the arrow to change your orbit” once. Give immediate feedback as the user drags. For 6 km/s, mark the surface crossing and say “This path reaches Earth. Try a little more speed.” Offer Set circular speed. Launch at 100× so one orbit takes about 55 real seconds. After one lap, offer “What happens if gravity disappears?” Dismissible guidance should never block free play.

## Simulator · /

Use a full-viewport canvas behind a 64 px navigation bar and two compact floating panels. Centre the camera in the unobstructed area. Keep Earth at roughly half the viewport height on the initial desktop view, adjusting for the actual space. Fit distant trajectories by zooming out. Keep the satellite legible via a screen-space marker. Indicate exaggerated marker size in help.

| Region | Controls and behaviour |
| --- | --- |
| Header | Original orbit mark, OrbitLab, Simulator, Experiments, Learn, command palette, shortcuts and fullscreen |
| Left · 288 px | Preset, paired sliders and numeric inputs, circular and escape shortcuts, collapsed advanced settings and overlays, white Launch satellite pill |
| Centre | Textured Earth, soft blue limb, lit and dark hemispheres, restrained cloud layer and sparse stars. Show predicted path, drag handle and satellite above the globe where visible. Occlude the far side. |
| Right · 248 px | Outcome, one sentence explaining why, current altitude, speed, acceleration, period, escape speed, eccentricity and laps. Two expandable sparklines for altitude and speed. |
| Bottom centre | Reset, previous recorded sample, play/pause, step, speed and elapsed simulation time |
| Lower right | Zoom, fit, top-down, follow, cinematic mode. Esc restores UI. Double-click resets camera. |

### Editing and playback

- Range limits are 200–50,000 km altitude, 0–15 km/s speed, −90° to +90° from the local horizontal, and 0.5–5 Earth masses. Keep Earth radius fixed. Positive angles point outward. Make constraints visible. Disable speed shortcuts above the slider limit and explain why.
- Use the five approximate altitudes in orbit.ts. Selecting a preset restores Earth mass, gravity, horizontal direction and full-precision circular speed. These are illustrative orbits. The GEO example approximates a prograde equatorial orbit.
- Treat edits as a new paused launch preview. Keep up to three prior paths on request, with Clear history. Drag the paused satellite to position it in the orbital plane. Project pointer rays onto that plane and lock camera rotation while dragging. Offer equivalent keyboard inputs, including start azimuth.
- Show predicted path by default. Allow toggling trail, gravity, velocity, apsides, radius line and stars. Use dashed ghost paths, labels and distinct arrowheads so colour is optional.
- Support 1×, 10×, 100×, 500×, 1,000× and 10,000×. Reset restores the current launch. Rewind uses bounded recorded history. Branching from history discards subsequent samples. Pause when hidden and discard the wall-clock gap.
- Cmd/Ctrl K searches presets, camera, overlays and experiments. Space toggles playback outside editable controls. Restore focus on dismiss. Share initial conditions via validated query parameters, e.g. /?altitude=400&velocity=6&angle=0&mass=1&gravity=1&azimuth=60. Reject malformed values gracefully. Share the setup only.

## Experiments · /experiments

“Learn by launching.” A two-column gallery of five compact cards with lightweight SVG previews, duration and local completion state. On phones stack cards. Open a guided version of the same simulator with ?id=fall etc. Replace configuration with one task and relevant controls. End with an observation, equation, Try in simulator and Next. Persist completed IDs locally with a storage-unavailable fallback.

| ID | Task | Completion and insight |
| --- | --- | --- |
| fall · 2 min | Launch horizontally at 400 km at 2, 4, 6 and exact circular speed. Overlay previous attempts. | Compare all four paths. The surface curves away beneath a falling satellite. |
| circle · 3 min | Randomize altitude between 300 and 2,000 km. Hide shortcuts. Adjust speed at zero angle. | Launch a non-impacting orbit with eccentricity below 0.005. Reveal the exact speed and formula. |
| escape · 2 min | At 400 km increase tangential speed. Snap to the exact escape threshold on request. | Visit a closed ellipse, the threshold and an open hyperbola. A bound orbit has a return time. |
| compare · 3 min | Run circular satellites at 400 and 20,200 km on one clock. Adjust the outer altitude. | After one inner lap compare angular progress and periods. Higher orbits take longer. |
| gravity · 1 min | Predict inward, outward, tangent or stopped. Switch gravity off during circular flight. | Show the tangent beside the original arc and explain the outcome regardless of the guess. |

## Learn · /learn

“Falling, forever.” Alternate short explanations with live SVG or Canvas illustrations in a centred reading column up to 1,120 px wide. Stack explanation first on mobile. Provide an accessible equation description and an Explore in simulator link carrying each example’s values.

1. Gravity — double centre distance and see acceleration fall to one quarter. g = μ/r².
2. Inertia — freeze a moment, then compare the curved path with p(t) = p₀ + vt.
3. Circular speed — slide altitude and update v = √(μ/r).
4. Ellipses — move eccentricity from 0 to 0.8 with fixed perigee. Keep Earth at a focus. rₚ = a(1−e).
5. Period — compare two orbit clocks. T = 2π√(a³/μ).
6. Escape — overlay the threshold vₑ = √(2μ/r) on a speed scale. At the same radius it is √2 times circular speed.

## Visual direction

Follow DESIGN-raycast.md for surfaces and type. Use orbit.css as a starting point. Reserve saturated accents for scientific marks. Keep controls neutral, with one white primary action per active context. Use the red gradient only as a small orbital illustration on Experiments. Maintain 1 px edges, 8–10 px corners and tonal elevation without shadows. Use self-hosted Inter with ss03 and tabular figures. Type sizes in px are 13 labels, 14 readings, 15 body, 16 panel titles, 32 section headings, 48 page titles and up to 64 for Learn. Body line height 1.6, headings 1.1–1.3.

At 1100 px and above allow both panels with 24 px outer margins. At 700–1099 px use one switchable panel. Below 700 px use a bottom sheet with Controls, Telemetry and View, plus accessible expand and collapse buttons. Preserve playback and reframe the orbit above the sheet. Respect safe areas, short landscape screens and 44 px touch targets. Use 8 px label gaps, 12 px row spacing, 16 px panel padding and 24 px grouping. Editorial section gaps are 96/64/48 px.

## Implementation boundary

Static Next.js App Router, TypeScript, React Three Fiber, Drei, Zustand and KaTeX. Use one client-only 3D scene, a planar physics model and lightweight lesson illustrations. No accounts, backend, runtime data APIs, drag forces, other planets or fuel simulation. Bundle permitted assets locally with attribution. The kit supplies calculations and styling foundations. Source Earth textures and fonts during implementation. See Engineering-QA.md for integration and release checks.
