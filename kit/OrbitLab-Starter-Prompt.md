# Build OrbitLab

Extract OrbitLab-Kit.zip if needed. Read OrbitLab-Overview.md for scope and behaviour, DESIGN-raycast.md for the visual system and Engineering-QA.md for physics and acceptance checks. Inspect orbit.css, orbit.ts and orbit.test.mjs. Integrate these helpers, preserve their tests and add coverage for propagation and interactions. Run node --test orbit.test.mjs with Node 24 to establish the baseline.

Build the complete static Next.js and TypeScript application. Start with the interactive Earth at /, then reuse that simulator for all five experiments and link the six interactive lessons to it. Implement the missing time propagation, surface events, history and camera behaviour. Use physically consistent paths and live values. Keep the first load light enough for an 8 GB M1 MacBook Air. Bundle licensed assets locally with credits. Proceed through implementation and verification.

## Visual polish is a release requirement

Make the first screen feel carefully composed even when paused. Earth, the thin orbit and one draggable velocity arrow should explain the interaction before anyone reads the controls. Keep the globe clear of panels at every breakpoint. Give the planet a delicate atmospheric rim, convincing lighting and a restrained starfield. Avoid decorative dashboard clutter.

- Audit spacing and padding individually. Align panel headings, fields, sliders, units, icons and toolbar centres to a consistent grid. Use 8 px label gaps, 16 px panel padding and 24 px desktop margins. Preserve negative space around Earth.
- Self-host Inter, enable ss03, tune weight, tracking and line height, and use tabular numbers. Watch the telemetry while it changes. Digits and units must stay aligned.
- Match Raycast’s near-black surfaces, 1 px borders, tight radii and white primary pill. Reserve colour for meaningful diagram elements. Include hover, focus, pressed, disabled, loading and error states.
- Make direct manipulation immediate. Use 150 ms hover, 180 ms toggles, 200 ms palette, 240 ms panels and 800–1,000 ms camera transitions. Interrupt transitions on input. Respect reduced motion. Never ease physics values to conceal errors.
- Inspect rendered desktop, laptop, tablet and mobile views using Engineering-QA.md. Capture screenshots, fix misalignment, crowding, clipping, awkward wrapping and overlap, then inspect again. Verify keyboard, touch and short landscape layouts.

Finish with a working production build, test results, run instructions and an honest list of any unverified items. Distinguish actual performance measurements from targets.
