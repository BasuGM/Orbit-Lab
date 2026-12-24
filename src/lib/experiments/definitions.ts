export type ExperimentId = 'fall' | 'circle' | 'escape' | 'compare' | 'gravity'

export interface ExperimentMeta {
  id: ExperimentId
  title: string
  duration: string
  summary: string
  task: string
  observation: string
  tex: string
  accessibleTex: string
  nextId: ExperimentId | null
}

export const EXPERIMENT_ORDER: readonly ExperimentId[] = [
  'fall',
  'circle',
  'escape',
  'compare',
  'gravity',
]

export const EXPERIMENTS: Record<ExperimentId, ExperimentMeta> = {
  fall: {
    id: 'fall',
    title: 'Falling around Earth',
    duration: '2 min',
    summary:
      'Launch horizontally from 400 km at 2, 4, 6 km/s and exact circular speed, overlaying all four arcs.',
    task: 'Launch at 2, 4, 6 km/s and exact circular speed from 400 km altitude. Watch each trajectory curve farther before the surface bends away underneath.',
    observation:
      'Every launch falls toward Earth at 8.69 m/s². At 7.673 km/s, Earth’s surface curves downward at the exact same rate the satellite falls.',
    tex: 'v_c = \\sqrt{\\frac{\\mu}{r}}',
    accessibleTex: 'Circular speed v sub c equals the square root of mu divided by r.',
    nextId: 'circle',
  },
  circle: {
    id: 'circle',
    title: 'Find circular speed',
    duration: '3 min',
    summary:
      'Given a randomized altitude between 300 and 2,000 km with shortcuts hidden, tune speed until eccentricity drops below 0.005.',
    task: 'Adjust tangential speed (at 0° angle) until your launched orbit avoids impact and achieves eccentricity below 0.005.',
    observation:
      'Higher altitudes sit deeper down the inverse-square gravity well, so they need less tangential speed to stay circular.',
    tex: 'v = \\sqrt{\\frac{\\mu}{R + h}}',
    accessibleTex: 'Circular orbital speed v equals the square root of mu divided by Earth radius R plus altitude h.',
    nextId: 'escape',
  },
  escape: {
    id: 'escape',
    title: 'Reach escape velocity',
    duration: '2 min',
    summary:
      'Push tangential speed at 400 km through a closed ellipse, the exact parabolic threshold, and an open hyperbola.',
    task: 'Explore all three high-speed regimes at 400 km: a closed ellipse, the exact escape threshold (parabola), and an open hyperbola.',
    observation:
      'A bound orbit always has a finite return time. At √2 times circular speed (10.851 km/s at 400 km), orbital energy reaches zero and the path never returns.',
    tex: 'v_e = \\sqrt{\\frac{2\\mu}{r}} = \\sqrt{2}\\,v_c',
    accessibleTex: 'Escape speed v sub e equals the square root of 2 mu divided by r, which is the square root of 2 times circular speed.',
    nextId: 'compare',
  },
  compare: {
    id: 'compare',
    title: 'Compare orbit periods',
    duration: '3 min',
    summary:
      'Run two circular satellites at 400 km and 20,200 km on one synchronized clock and compare their angular progress.',
    task: 'Run both circular orbits together on a single clock. Adjust the outer altitude and complete one full inner lap to compare progress and periods.',
    observation:
      'Higher orbits travel a larger circumference at a slower speed, so orbital period grows rapidly with radius as a^(3/2).',
    tex: 'T = 2\\pi\\sqrt{\\frac{a^3}{\\mu}}',
    accessibleTex: 'Orbital period T equals 2 pi times the square root of semi-major axis a cubed divided by mu.',
    nextId: 'gravity',
  },
  gravity: {
    id: 'gravity',
    title: 'Switch off gravity',
    duration: '1 min',
    summary:
      'Predict what happens when gravity disappears during circular flight, then switch it off mid-orbit and compare against the original arc.',
    task: 'Choose your prediction first, fly in circular orbit, and switch gravity off mid-flight to see Newton’s first law in action.',
    observation:
      'Without gravity’s inward pull, there is no outward “centrifugal fling”—inertia carries the satellite straight along the tangent line.',
    tex: '\\mathbf{p}(t) = \\mathbf{p}_0 + \\mathbf{v}\\,t',
    accessibleTex: 'Position p of t equals initial position p naught plus velocity vector v times time t.',
    nextId: null,
  },
}

export function isExperimentId(v: string | null): v is ExperimentId {
  return v !== null && (EXPERIMENT_ORDER as readonly string[]).includes(v)
}
