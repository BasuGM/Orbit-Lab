import type { ExperimentId } from '@/lib/experiments/definitions'

/**
 * Restrained Raycast red diagonal-stripe orbital graphic reserved exclusively
 * for the Experiments gallery header (per OrbitLab-Overview & DESIGN-raycast).
 */
export function ExperimentsAccentMark() {
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="expRedGrad" x1="6" y1="6" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff5757" />
          <stop offset="100%" stopColor="#a1131a" />
        </linearGradient>
        <clipPath id="expTileClip">
          <rect width="56" height="56" rx="10" />
        </clipPath>
      </defs>
      <g clipPath="url(#expTileClip)">
        <rect width="56" height="56" rx="10" fill="#121212" />
        <path d="M-8 18 L24 -14 L34 -14 L-8 28 Z" fill="url(#expRedGrad)" opacity="0.22" />
        <path d="M6 56 L56 6 L56 16 L16 56 Z" fill="url(#expRedGrad)" opacity="0.32" />
        <path d="M24 56 L56 24 L56 32 L32 56 Z" fill="url(#expRedGrad)" opacity="0.18" />
        <circle cx="28" cy="28" r="8" fill="#18191a" stroke="#f4f4f6" strokeWidth="1.5" />
        <ellipse
          cx="28"
          cy="28"
          rx="20"
          ry="10.5"
          transform="rotate(-24 28 28)"
          stroke="url(#expRedGrad)"
          strokeWidth="1.8"
        />
        <circle cx="44" cy="20.5" r="3" fill="#ff5757" />
      </g>
      <rect x="0.5" y="0.5" width="55" height="55" rx="9.5" stroke="#242728" />
    </svg>
  )
}

/**
 * Lightweight static SVG previews for the 5 experiment cards (zero WebGL contexts).
 */
export function ExperimentPreviewSvg({ id }: { id: ExperimentId }) {
  return (
    <svg
      viewBox="0 0 280 116"
      width="100%"
      height="116"
      fill="none"
      role="img"
      aria-hidden="true"
      style={{
        display: 'block',
        background: '#07080a',
        border: '1px solid var(--edge)',
        borderRadius: 8,
      }}
    >
      {id === 'fall' && (
        <>
          <circle cx="140" cy="64" r="24" fill="#101824" stroke="#315a85" strokeWidth="1.2" />
          <path d="M 140 32 Q 160 32 162 56" stroke="#ff6161" strokeWidth="1.3" strokeDasharray="3 3" />
          <path d="M 140 32 Q 176 34 164 78" stroke="#ff6161" strokeWidth="1.4" strokeDasharray="4 3" opacity="0.85" />
          <path d="M 140 32 C 194 34 188 106 130 88" stroke="#ff8e8e" strokeWidth="1.4" strokeDasharray="5 3" />
          <circle cx="140" cy="64" r="32" stroke="#57c1ff" strokeWidth="1.6" />
          <circle cx="140" cy="32" r="3.5" fill="#ffffff" />
          <line x1="140" y1="32" x2="165" y2="32" stroke="#59d499" strokeWidth="1.6" />
        </>
      )}

      {id === 'circle' && (
        <>
          <circle cx="140" cy="58" r="20" fill="#101824" stroke="#315a85" strokeWidth="1.2" />
          <ellipse cx="156" cy="58" rx="48" ry="34" stroke="#434345" strokeWidth="1.1" strokeDasharray="4 4" />
          <circle cx="140" cy="58" r="34" stroke="#59d499" strokeWidth="1.7" />
          <circle cx="169" cy="41" r="3.5" fill="#ffffff" />
          <text x="16" y="102" fill="#9c9c9d" fontSize="11" fontFamily="var(--font-inter), Inter, sans-serif">
            e &lt; 0.005
          </text>
        </>
      )}

      {id === 'escape' && (
        <>
          <circle cx="96" cy="58" r="18" fill="#101824" stroke="#315a85" strokeWidth="1.2" />
          <ellipse cx="126" cy="58" rx="56" ry="32" stroke="#57c1ff" strokeWidth="1.3" opacity="0.65" />
          <path d="M 70 58 Q 70 16 250 18" stroke="#ffc533" strokeWidth="1.6" strokeDasharray="5 3" />
          <path d="M 70 58 Q 78 24 256 8" stroke="#59d499" strokeWidth="1.6" />
          <circle cx="70" cy="58" r="3.5" fill="#ffffff" />
        </>
      )}

      {id === 'compare' && (
        <>
          <circle cx="140" cy="58" r="14" fill="#101824" stroke="#315a85" strokeWidth="1.2" />
          <circle cx="140" cy="58" r="24" stroke="#57c1ff" strokeWidth="1.5" />
          <circle cx="140" cy="58" r="46" stroke="#ffc533" strokeWidth="1.5" opacity="0.82" />
          <circle cx="164" cy="58" r="3.2" fill="#ffffff" />
          <circle cx="174" cy="27" r="3.2" fill="#ffc533" />
          <text x="14" y="102" fill="#57c1ff" fontSize="10.5" fontFamily="var(--font-inter), Inter, sans-serif">
            400 km
          </text>
          <text x="210" y="102" fill="#ffc533" fontSize="10.5" fontFamily="var(--font-inter), Inter, sans-serif">
            20,200 km
          </text>
        </>
      )}

      {id === 'gravity' && (
        <>
          <circle cx="104" cy="64" r="20" fill="#101824" stroke="#315a85" strokeWidth="1.2" />
          <circle cx="104" cy="64" r="34" stroke="#57c1ff" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.65" />
          <line x1="128" y1="40" x2="232" y2="18" stroke="#ffc533" strokeWidth="1.8" />
          <circle cx="128" cy="40" r="3.5" fill="#ffffff" />
          <circle cx="220" cy="20.5" r="3.2" fill="#ffc533" />
        </>
      )}
    </svg>
  )
}
