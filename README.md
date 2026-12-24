# OrbitLab

![Node.js 22](https://img.shields.io/badge/Node.js-22-43853D?logo=nodedotjs&logoColor=white)
![Next.js 15](https://img.shields.io/badge/Next.js-15-111827?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.175-000000?logo=threedotjs&logoColor=white)
![React Three Fiber](https://img.shields.io/badge/React_Three_Fiber-9-111827?logo=react&logoColor=white)
![Zustand 5](https://img.shields.io/badge/Zustand-5-443E38)
![KaTeX](https://img.shields.io/badge/KaTeX-0.16-329999)
[![Next.js CI](https://github.com/BasuGM/Orbit-Lab/actions/workflows/nextjs.yml/badge.svg)](https://github.com/BasuGM/Orbit-Lab/actions/workflows/nextjs.yml)

**Falling, forever.** OrbitLab is an interactive 3D orbital mechanics simulator, guided experiments suite, and live physics primer built for exploring how gravity, speed, and geometry turn free-fall into orbit.

**[Launch OrbitLab Live →](https://basugm.github.io/Orbit-Lab/)**

- **Manipulate orbits directly.** Drag the green velocity handle right in 3D space—or tune altitude, speed, launch angle, Earth mass, and gravity—to watch suborbital arcs, ellipses, circular orbits, and hyperbolic escapes update instantaneously.
- **Run five guided experiments.** Test your intuition inside the same live simulator: Newton's cannonball arcs, blind circular-orbit tuning, crossing the escape-velocity threshold, dual-satellite Kepler period comparison, and switching gravity off mid-orbit.
- **Learn with live equations.** Explore six compact interactive SVG and KaTeX lessons covering inverse-square gravity, inertia, orbital velocity, Kepler's laws, and escape speed, each linked directly into a preconfigured simulation.

![OrbitLab interactive 3D Earth simulator showing an ISS circular orbit at 400 km altitude with a draggable velocity arrow and live telemetry](docs/images/hero.jpg)

**Simulator.** Earth with custom day/night terminator lighting, drifting clouds, and an atmospheric limb sits clear of the controls, while a single draggable velocity arrow and live tabular telemetry explain the orbit at a glance.

## Quick start

Use Node.js 22 or later. All fonts, 2K Earth textures, and math assets are bundled locally for zero external runtime requests.

```sh
npm ci
npm run dev
```

Open [OrbitLab in development](http://127.0.0.1:3000). Build and preview the static production export with:

```sh
npm run build
npm run serve
```

Open [the static preview](http://127.0.0.1:8080/). The build exports a static site to `out/` with trailing-slash routes suitable for any static host or GitHub Pages.

## Screens

![Elliptical transfer orbit at 9.200 km/s showing a 400 km perigee, 10,944 km apogee, and 3.65 hour orbital period](docs/images/ellipse.jpg)

**Elliptical Transfer Orbit.** Increasing tangential launch speed above circular velocity stretches the far side of the orbit into an ellipse with live eccentricity, perigee, apogee, and orbital period readouts.

![Suborbital impact trajectory at 6.000 km/s showing the exact surface impact marker on Earth and a one-click recovery shortcut](docs/images/impact.jpg)

**Suborbital Impact Detection.** Below circular speed, the universal-variable solver detects the exact point where the trajectory intersects Earth's surface ($r = R_\oplus$), renders a surface impact marker, and offers a one-click circular speed recovery.

![Guided Experiments gallery showing five interactive orbital challenges with live progress tracking](docs/images/experiments.jpg)

**Guided Experiments Gallery.** Five focused, self-contained challenges with original vector previews and persisted completion tracking in `localStorage` (with automatic in-memory fallback when storage is unavailable).

![Compare Orbit Periods experiment running a 400 km inner orbit and a 20,200 km outer orbit simultaneously on one synchronized clock](docs/images/compare.jpg)

**Compare Orbit Periods.** Two satellites fly simultaneously on a shared simulation clock so you can compare angular sweep and period scaling directly alongside Kepler's third law ($T = 2\pi\sqrt{a^3/\mu}$).

![Interactive Learn page displaying Lesson 01 on inverse-square gravity with an interactive distance slider and KaTeX equation](docs/images/learn.jpg)

**Interactive Lessons.** Six visual essays pair responsive interactive SVG diagrams and KaTeX formulas with direct **Explore in simulator** deep links that open the exact scenario in the 3D workspace.

## Architecture

OrbitLab separates high-precision orbital propagation from React rendering so physics runs smoothly at 60 fps without React re-render overhead.

```mermaid
flowchart LR
  subgraph Routes["Next.js App Router (Static Export)"]
    R1["/ — 3D Simulator"]
    R2["/experiments — Guided Suite"]
    R3["/learn — Interactive Lessons"]
  end

  subgraph Core["Imperative Physics Core (Float64)"]
    P1["orbit.ts\nAnalytic Conics & Presets"]
    P2["propagator.ts\nUniversal-Variable Solver"]
    P3["SimulationController\nState, Ring Buffers & Rewind"]
  end

  subgraph Bridge["State & Persistence"]
    S1["useSimStore (Zustand)\n10 Hz Telemetry Snapshot"]
    S2["query.ts & storage.ts\nURL Params & localStorage"]
  end

  subgraph Render["Rendering & Fallback Layer"]
    G1["Three.js / R3F Scene\nEarthGlobe GLSL + OrbitDiagram"]
    G2["CameraRig\nView-Offset Framing & Transitions"]
    G3["Adaptive Quality\nhigh → balanced → lite"]
    G4["EarthCanvas2D\nWebGL Failure Fallback"]
  end

  Routes --> S1
  S2 <--> S1
  S1 <--> P3
  P1 --> P2 --> P3
  P3 -- "useFrame (60 Hz mutable read)" --> G1
  P3 -- "10 Hz throttled publish" --> S1
  G1 --- G2
  G1 --- G3
  G1 -. "WebGL unavailable / lost" .-> G4
```

### Universal-Variable Propagation Flow

Every simulation step advances the spacecraft using a universal-variable Kepler solver (`src/lib/physics/propagator.ts`) rather than fixed-step Euler integration, conserving specific orbital energy ($\varepsilon$) and angular momentum ($\mathbf{h}$) across elliptical, near-parabolic, hyperbolic, radial, and grazing trajectories.

```mermaid
flowchart TD
  A["step(dt) at current state (r0, v0)"] --> B{"Gravity enabled?"}
  B -- "No" --> C["Linear motion: r(t) = r0 + v0·t\nExact ray-sphere impact check"]
  B -- "Yes" --> D["Evaluate Stumpff C(z), S(z)\n5-term Taylor series near z = 0"]
  D --> E["Solve universal anomaly χ\nSafeguarded Laguerre-Conway + bisection"]
  E --> F{"Trajectory crosses\nEarth surface (r ≤ R)?"}
  F -- "Yes" --> G["Solve exact impact time t_impact\nClamp spacecraft to surface event"]
  F -- "No" --> H["Compute (r, v) via Lagrange f, g, ḟ, ġ\nUpdate lap counter & segment history"]
  C --> I["Append ring-buffer trail & 600-sample rewind frame"]
  G --> I
  H --> I
  I --> J["Publish telemetry snapshot to UI at 10 Hz"]
```

## Technology Stack

| Area | Technologies |
| --- | --- |
| Application framework | Next.js 15 (App Router, static `output: 'export'`), React 19, Node.js 22+ |
| Language & styling | TypeScript 5 (strict), custom Raycast-inspired dark CSS tokens, self-hosted Inter Variable (`ss03` + `tnum`) |
| 3D rendering & fallback | Three.js, React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`), custom GLSL Earth & atmosphere shaders, 2D Canvas fallback |
| Physics & math | Universal-variable Kepler propagator (`Float64`), KaTeX for equation rendering |
| State & persistence | Zustand 5, validated URL share query parameters, versioned `localStorage` with in-memory fallback |
| Icons & diagrams | Lucide React icons, interactive custom SVGs |
| Testing & delivery | Node native test runner (`node --test`), ESLint, Playwright Chromium E2E suite, GitHub Actions, GitHub Pages |

## Physics Model & Numerical Stability

- **Central two-body gravity:** Earth radius $R_\oplus = 6{,}371\text{ km}$ and standard gravitational parameter $\mu_\oplus = 398{,}600.4418\text{ km}^3/\text{s}^2$, with user-adjustable planetary mass ($0.25\text{–}5\,M_\oplus$) and instant gravity on/off switching.
- **Singularity-free regimes:** Smoothly handles circular ($e = 0$), eccentric elliptical ($0 < e < 1$), exact parabolic ($e = 1$), hyperbolic ($e > 1$), purely radial ($h = 0$), and grazing surface trajectories without NaN drift or easing artifacts.
- **True-to-physics telemetry:** Displayed altitude, speed, acceleration, period, escape speed, eccentricity, and apsides are never artificially eased to mask numerical error.
- **Adaptive visual quality:** Frame times are monitored continuously and step down graphical overhead (`high → balanced → lite` DPR, cloud layer, and sphere subdivisions) on constrained GPUs without altering simulation accuracy.

## Verification

Run the full verification pipeline locally:

```sh
npm run lint
npm run typecheck
npm run test:baseline
npm test
npm run build
npm run test:e2e
```

- `npm run test:baseline` preserves and runs the 9 baseline orbital helper tests (`kit/orbit.test.mjs`).
- `npm test` runs all 22 unit and integration tests covering orbital parameters, universal-variable propagation, energy/angular-momentum conservation, surface impacts, grazing/radial/near-escape edge cases, rewind/branching history, and share URL parsing.
- `npm run test:e2e` serves only `out/` on loopback, blocks external requests, and verifies desktop, laptop, tablet, mobile, short-landscape, reduced-motion, 200% zoom, all 5 guided experiments (including reload persistence), denied `localStorage` fallback, and all 6 Learn deep links in headless Chromium.

## Assets & Licensing

All fonts, 2K planetary maps, math stylesheets, and icons are bundled locally with zero external runtime network calls. See [CREDITS.md](CREDITS.md) for complete source URLs and licenses:

- **Inter Variable (`ss03`, `tnum`):** Rasmus Andersson — SIL Open Font License 1.1.
- **2K Earth Day, Night & Cloud Maps:** Solar System Scope (NASA Visible Earth / Black Marble) — CC BY 4.0.
- **2K Earth Ocean Specular Mask:** Three.js examples / NASA Visible Earth — MIT / Public Domain.
- **KaTeX & Lucide Icons:** MIT / ISC Licenses.

## GitHub Actions and Pages

[Next.js CI](.github/workflows/nextjs.yml) runs lint, type checks, baseline and physics unit tests, static export builds, and headless Chromium E2E tests on pushes and pull requests to `main`. It validates both origin-root (`''`) and Pages project-path (`/Orbit-Lab`) exports.

[Deploy OrbitLab to Pages](.github/workflows/pages.yml) builds `out/` with GitHub Pages' configured base path (`NEXT_PUBLIC_BASE_PATH`) and deploys it via the `github-pages` environment on pushes to `main` (or manual `workflow_dispatch`).

To preview the GitHub Pages project-path export locally:

```sh
NEXT_PUBLIC_BASE_PATH=/Orbit-Lab npm run build
NEXT_PUBLIC_BASE_PATH=/Orbit-Lab npm run serve
```

Open [the project-path preview](http://127.0.0.1:8080/Orbit-Lab/). Omit `NEXT_PUBLIC_BASE_PATH` for an origin-root export, or set `ORBITLAB_PORT` to use a custom local port.
