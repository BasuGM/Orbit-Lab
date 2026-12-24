'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  formatAcceleration,
  formatAltitude,
  formatEccentricity,
  formatPeriod,
  formatSpeed,
} from '@/lib/format'
import { useSimStore } from '@/lib/store/useSimStore'

const TONE_COLOR = {
  path: '#57c1ff',
  speed: '#59d499',
  gravity: '#ffc533',
  impact: '#ff6161',
  neutral: '#9c9c9d',
} as const

interface SparklineProps {
  label: string
  values: number[]
  unit: string
  color: string
  decimals: number
}

function Sparkline({ label, values, unit, color, decimals }: SparklineProps) {
  const width = 204
  const height = 44

  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    if (v < min) min = v
    if (v > max) max = v
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 0
    max = 1
  }
  const span = max - min
  const padMin = span < 1e-4 ? min - 0.5 : min
  const padMax = span < 1e-4 ? max + 0.5 : max

  const points =
    values.length >= 2
      ? values
          .map((v, i) => {
            const x = (i / (values.length - 1)) * width
            const y = height - 4 - ((v - padMin) / (padMax - padMin)) * (height - 8)
            return `${x.toFixed(1)},${y.toFixed(1)}`
          })
          .join(' ')
      : `0,${height / 2} ${width},${height / 2}`

  const latest = values.length > 0 ? values[values.length - 1] : null

  return (
    <div
      style={{
        padding: '8px 10px',
        background: 'var(--raised)',
        border: '1px solid var(--edge)',
        borderRadius: 8,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 4,
          fontSize: 12,
        }}
      >
        <span style={{ color: 'var(--mute)' }}>{label}</span>
        <span className="tabular" style={{ color: 'var(--ink)', fontWeight: 500 }}>
          {latest !== null ? `${latest.toFixed(decimals)} ${unit}` : '—'}
        </span>
      </div>

      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label} history sparkline`}
      >
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={points}
        />
      </svg>

      <div
        className="tabular"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 11,
          color: 'var(--ash)',
          marginTop: 2,
        }}
      >
        <span>min {min.toFixed(decimals)}</span>
        <span>max {max.toFixed(decimals)}</span>
      </div>
    </div>
  )
}

export function TelemetryPanel({ embedded = false }: { embedded?: boolean }) {
  const telemetry = useSimStore((s) => s.telemetry)
  const setCircularShortcut = useSimStore((s) => s.setCircularShortcut)
  const [chartsOpen, setChartsOpen] = useState(false)

  const alt = formatAltitude(telemetry.altitude)
  const spd = formatSpeed(telemetry.speed)
  const acc = formatAcceleration(telemetry.acceleration)
  const per = formatPeriod(telemetry.period)
  const esc = formatSpeed(telemetry.escapeSpeed)
  const ecc = formatEccentricity(telemetry.eccentricity)

  const peri = telemetry.periAltitude !== null ? formatAltitude(telemetry.periAltitude) : null
  const apo = telemetry.apoAltitude !== null ? formatAltitude(telemetry.apoAltitude) : null

  const content = (
    <div>
      {!embedded && (
        <div className="panel-header" style={{ marginBottom: 10 }}>
          <h2 className="panel-title">Telemetry</h2>
          <span className="field-range-hint tabular">
            {telemetry.impacted ? 'Impacted' : telemetry.gravityOn ? 'Live' : 'Coast'}
          </span>
        </div>
      )}

      {/* Outcome & plain-English explanation */}
      <div className="outcome-banner">
        <div className="outcome-badge">
          <span
            className="outcome-dot"
            aria-hidden="true"
            style={{ background: TONE_COLOR[telemetry.outcomeTone] }}
          />
          <span>{telemetry.outcomeLabel}</span>
        </div>
        <p className="outcome-sentence">{telemetry.outcomeSentence}</p>
        {telemetry.kind === 'impact' && !telemetry.impacted && (
          <button
            type="button"
            className="btn-surface"
            style={{ marginTop: 8, width: '100%', minHeight: 32, fontSize: 12 }}
            onClick={setCircularShortcut}
          >
            Set circular speed
          </button>
        )}
      </div>

      {/* Live tabular telemetry readouts */}
      <dl className="readout-list">
        <div className="readout">
          <dt>Altitude</dt>
          <dd className="tabular">
            <span>{alt.value}</span>
            <span className="readout-unit">{alt.unit}</span>
          </dd>
        </div>

        <div className="readout">
          <dt>Speed</dt>
          <dd className="tabular">
            <span>{spd.value}</span>
            <span className="readout-unit">{spd.unit}</span>
          </dd>
        </div>

        <div className="readout">
          <dt>Acceleration</dt>
          <dd className="tabular">
            <span>{acc.value}</span>
            <span className="readout-unit">{acc.unit}</span>
          </dd>
        </div>

        <div className="readout">
          <dt>Period</dt>
          <dd className="tabular">
            <span>{per.value}</span>
            <span className="readout-unit">{per.unit}</span>
          </dd>
        </div>

        <div className="readout">
          <dt>Escape speed</dt>
          <dd className="tabular">
            <span>{esc.value}</span>
            <span className="readout-unit">{esc.unit}</span>
          </dd>
        </div>

        <div className="readout">
          <dt>Eccentricity</dt>
          <dd className="tabular">
            <span>{ecc}</span>
            <span className="readout-unit" />
          </dd>
        </div>

        <div className="readout">
          <dt>Laps</dt>
          <dd className="tabular">
            <span>{telemetry.laps}</span>
            <span className="readout-unit" />
          </dd>
        </div>

        {peri && (
          <div className="readout">
            <dt>Perigee</dt>
            <dd className="tabular">
              <span>{peri.value}</span>
              <span className="readout-unit">{peri.unit}</span>
            </dd>
          </div>
        )}

        {apo && (
          <div className="readout">
            <dt>Apogee</dt>
            <dd className="tabular">
              <span>{apo.value}</span>
              <span className="readout-unit">{apo.unit}</span>
            </dd>
          </div>
        )}
      </dl>

      {/* Expandable Altitude & Speed sparklines (collapsed by default) */}
      <div className="disclosure" style={{ marginTop: 12 }}>
        <button
          type="button"
          className="disclosure-trigger"
          aria-expanded={chartsOpen}
          onClick={() => setChartsOpen((o) => !o)}
        >
          <span>Live sparklines</span>
          {chartsOpen ? (
            <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ChevronRight size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        {chartsOpen && (
          <div className="disclosure-body">
            <Sparkline
              label="Altitude"
              values={telemetry.altitudeSeries}
              unit="km"
              color="#57c1ff"
              decimals={0}
            />
            <Sparkline
              label="Speed"
              values={telemetry.speedSeries}
              unit="km/s"
              color="#59d499"
              decimals={2}
            />
          </div>
        )}
      </div>
    </div>
  )

  if (embedded) return content

  return (
    <aside className="panel panel-right" aria-label="Live telemetry">
      {content}
    </aside>
  )
}
