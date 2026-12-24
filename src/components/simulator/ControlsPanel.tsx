'use client'

import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Link2, Pause, Play, Trash2 } from 'lucide-react'
import { presets, speeds } from '@/lib/physics/orbit'
import { LIMITS } from '@/lib/physics/propagator'
import { serializeShareQuery } from '@/lib/physics/query'
import { BASE_PATH } from '@/lib/basePath'
import { useSimStore, type OverlaysState, type PresetKey } from '@/lib/store/useSimStore'

interface NumericSliderRowProps {
  id: string
  label: string
  value: number
  min: number
  max: number
  step: number
  unit: string
  decimals: number
  rangeHint: string
  disabled?: boolean
  onChange: (v: number) => void
}

function NumericSliderRow({
  id,
  label,
  value,
  min,
  max,
  step,
  unit,
  decimals,
  rangeHint,
  disabled = false,
  onChange,
}: NumericSliderRowProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)

  const displayVal = draft !== null ? draft : value.toFixed(decimals)

  const commit = (raw: string) => {
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setDraft(null)
    onChange(parsed)
  }

  return (
    <div className="field-group">
      <div className="field-row">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <label htmlFor={`${id}-num`} className="field-label">
            {label}
          </label>
          <span className="field-range-hint tabular">{rangeHint}</span>
        </div>
        <div className={`num-input-wrap${invalid ? ' is-error' : ''}`}>
          <input
            id={`${id}-num`}
            type="number"
            className="num-input tabular"
            value={displayVal}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            aria-invalid={invalid}
            onFocus={(e) => {
              setDraft(value.toFixed(decimals))
              e.currentTarget.select()
            }}
            onChange={(e) => {
              const raw = e.target.value
              setDraft(raw)
              const n = Number(raw)
              if (Number.isFinite(n) && n >= min && n <= max) {
                setInvalid(false)
                onChange(n)
              } else {
                setInvalid(true)
              }
            }}
            onBlur={() => {
              if (draft !== null) {
                commit(draft)
              }
              setDraft(null)
              setInvalid(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draft !== null) {
                commit(draft)
                e.currentTarget.blur()
              } else if (e.key === 'Escape') {
                setDraft(null)
                setInvalid(false)
                e.currentTarget.blur()
              }
            }}
          />
          <span className="num-unit">{unit}</span>
        </div>
      </div>

      <input
        id={`${id}-slider`}
        type="range"
        className="slider"
        aria-label={`${label} slider`}
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, value))}
        disabled={disabled}
        onChange={(e) => {
          setDraft(null)
          setInvalid(false)
          onChange(Number(e.target.value))
        }}
      />
    </div>
  )
}

interface SwitchRowProps {
  id: string
  label: string
  checked: boolean
  dotColor?: string
  onToggle: () => void
}

function SwitchRow({ id, label, checked, dotColor, onToggle }: SwitchRowProps) {
  return (
    <div className="toggle-row" onClick={onToggle}>
      <span id={id} className="toggle-label">
        {dotColor && (
          <span
            aria-hidden="true"
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: dotColor,
              flexShrink: 0,
            }}
          />
        )}
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        className="switch"
        onClick={(e) => {
          e.stopPropagation()
          onToggle()
        }}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  )
}

export function ControlsPanel({ embedded = false }: { embedded?: boolean }) {
  const launchConfig = useSimStore((s) => s.launchConfig)
  const activePreset = useSimStore((s) => s.activePreset)
  const playing = useSimStore((s) => s.playing)
  const hasLaunched = useSimStore((s) => s.hasLaunched)
  const keepPriorPaths = useSimStore((s) => s.keepPriorPaths)
  const ghostCount = useSimStore((s) => s.ghostCount)
  const overlays = useSimStore((s) => s.overlays)
  const telemetry = useSimStore((s) => s.telemetry)

  const applyLaunchConfig = useSimStore((s) => s.applyLaunchConfig)
  const selectPreset = useSimStore((s) => s.selectPreset)
  const setCircularShortcut = useSimStore((s) => s.setCircularShortcut)
  const setEscapeShortcut = useSimStore((s) => s.setEscapeShortcut)
  const launch = useSimStore((s) => s.launch)
  const togglePlay = useSimStore((s) => s.togglePlay)
  const toggleGravityMidFlight = useSimStore((s) => s.toggleGravityMidFlight)
  const setKeepPriorPaths = useSimStore((s) => s.setKeepPriorPaths)
  const clearHistory = useSimStore((s) => s.clearHistory)
  const toggleOverlay = useSimStore((s) => s.toggleOverlay)
  const showToast = useSimStore((s) => s.showToast)

  // Collapsed by default to keep the initial simulator minimal
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [overlaysOpen, setOverlaysOpen] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)

  const reqSpeeds = speeds(launchConfig.altitude, launchConfig.mass)
  const circExceedsLimit = reqSpeeds.circular > LIMITS.velocityMax
  const escExceedsLimit = reqSpeeds.escape > LIMITS.velocityMax

  const handleCopyShareLink = async () => {
    const query = serializeShareQuery(launchConfig)
    const url = `${window.location.origin}${BASE_PATH}/${query}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      showToast('Share link copied to clipboard.')
      setTimeout(() => setCopiedLink(false), 1800)
    } catch {
      window.history.replaceState(null, '', `${BASE_PATH}/${query}`)
      showToast('Updated URL with current launch setup.')
    }
  }

  const overlayItems: { key: keyof OverlaysState; label: string; dotColor?: string }[] = [
    { key: 'predictedPath', label: 'Predicted path', dotColor: '#57c1ff' },
    { key: 'trail', label: 'Flight trail', dotColor: '#c8ebff' },
    { key: 'velocity', label: 'Velocity arrow', dotColor: '#59d499' },
    { key: 'gravity', label: 'Gravity vector', dotColor: '#ffc533' },
    { key: 'apsides', label: 'Apsides (P / A)' },
    { key: 'radiusLine', label: 'Radius line' },
    { key: 'stars', label: 'Starfield' },
  ]

  const content = (
    <div className="field-stack">
      {!embedded && (
        <div className="panel-header" style={{ marginBottom: 4 }}>
          <h2 className="panel-title">Launch</h2>
          <span className="field-range-hint">
            {telemetry.gravityOn ? 'Gravity on' : 'Gravity off'}
          </span>
        </div>
      )}

      {/* Orbit preset selector */}
      <div className="field-group">
        <label htmlFor="preset-select" className="field-label">
          Preset
        </label>
        <select
          id="preset-select"
          className="select-field"
          value={activePreset}
          onChange={(e) => {
            const val = e.target.value as PresetKey
            if (val !== 'Custom') {
              selectPreset(val)
            }
          }}
        >
          {Object.entries(presets).map(([name, alt]) => (
            <option key={name} value={name}>
              {name} ({alt.toLocaleString('en-US')} km)
            </option>
          ))}
          {activePreset === 'Custom' && <option value="Custom">Custom setup</option>}
        </select>
      </div>

      {/* Altitude */}
      <NumericSliderRow
        id="altitude"
        label="Altitude"
        value={launchConfig.altitude}
        min={LIMITS.altitudeMin}
        max={LIMITS.altitudeMax}
        step={10}
        unit="km"
        decimals={0}
        rangeHint="200 – 50,000 km"
        onChange={(altitude) => applyLaunchConfig({ altitude })}
      />

      {/* Launch Speed + Circular / Escape shortcuts */}
      <NumericSliderRow
        id="velocity"
        label="Speed"
        value={launchConfig.velocity}
        min={LIMITS.velocityMin}
        max={LIMITS.velocityMax}
        step={0.01}
        unit="km/s"
        decimals={3}
        rangeHint="0 – 15 km/s"
        onChange={(velocity) => applyLaunchConfig({ velocity })}
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button
          type="button"
          className="btn-surface"
          disabled={circExceedsLimit}
          onClick={setCircularShortcut}
          title={
            circExceedsLimit
              ? `Circular speed (${reqSpeeds.circular.toFixed(2)} km/s) exceeds 15 km/s slider limit`
              : `Set exact circular speed (${reqSpeeds.circular.toFixed(3)} km/s)`
          }
        >
          Circular
        </button>
        <button
          type="button"
          className="btn-surface"
          disabled={escExceedsLimit}
          onClick={setEscapeShortcut}
          title={
            escExceedsLimit
              ? `Escape speed (${reqSpeeds.escape.toFixed(2)} km/s) exceeds 15 km/s slider limit`
              : `Set exact escape speed (${reqSpeeds.escape.toFixed(3)} km/s)`
          }
        >
          Escape
        </button>
      </div>

      {(circExceedsLimit || escExceedsLimit) && (
        <p
          role="note"
          style={{
            margin: 0,
            fontSize: 12,
            lineHeight: 1.4,
            color: 'var(--mute)',
          }}
        >
          {circExceedsLimit
            ? `Circular (${reqSpeeds.circular.toFixed(2)} km/s) and escape (${reqSpeeds.escape.toFixed(2)} km/s) speeds exceed the 15 km/s limit at ${launchConfig.mass.toFixed(1)} M⊕.`
            : `Escape speed (${reqSpeeds.escape.toFixed(2)} km/s) exceeds the 15 km/s limit at this altitude and mass.`}
        </p>
      )}

      {/* Launch Angle */}
      <NumericSliderRow
        id="angle"
        label="Launch angle"
        value={launchConfig.angle}
        min={LIMITS.angleMin}
        max={LIMITS.angleMax}
        step={0.5}
        unit="deg"
        decimals={1}
        rangeHint="−90° to +90°"
        onChange={(angle) => applyLaunchConfig({ angle })}
      />

      {/* Primary Action Pill */}
      <button
        type="button"
        className="btn-primary"
        style={{ width: '100%', marginTop: 2 }}
        onClick={() => (hasLaunched && !telemetry.impacted ? togglePlay() : launch())}
      >
        {playing ? (
          <>
            <Pause size={15} strokeWidth={2.2} aria-hidden="true" />
            Pause flight
          </>
        ) : hasLaunched && !telemetry.impacted ? (
          <>
            <Play size={15} strokeWidth={2.2} aria-hidden="true" />
            Resume flight
          </>
        ) : (
          <>
            <Play size={15} strokeWidth={2.2} aria-hidden="true" />
            Launch satellite
          </>
        )}
      </button>

      {/* Collapsed Advanced Settings */}
      <div className="disclosure">
        <button
          type="button"
          className="disclosure-trigger"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((o) => !o)}
        >
          <span>Advanced</span>
          {advancedOpen ? (
            <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ChevronRight size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        {advancedOpen && (
          <div className="disclosure-body">
            <NumericSliderRow
              id="azimuth"
              label="Start azimuth"
              value={launchConfig.azimuth}
              min={0}
              max={359}
              step={1}
              unit="deg"
              decimals={0}
              rangeHint="0° – 359° orbital plane"
              onChange={(azimuth) => applyLaunchConfig({ azimuth })}
            />

            <NumericSliderRow
              id="mass"
              label="Earth mass"
              value={launchConfig.mass}
              min={LIMITS.massMin}
              max={LIMITS.massMax}
              step={0.1}
              unit="M⊕"
              decimals={1}
              rangeHint="0.5 – 5.0 M⊕"
              onChange={(mass) => applyLaunchConfig({ mass })}
            />

            <SwitchRow
              id="sw-gravity"
              label="Gravity"
              checked={telemetry.gravityOn}
              dotColor="#ffc533"
              onToggle={() => toggleGravityMidFlight(false)}
            />

            <SwitchRow
              id="sw-history"
              label="Keep prior paths (max 3)"
              checked={keepPriorPaths}
              onToggle={() => setKeepPriorPaths(!keepPriorPaths)}
            />

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-surface"
                style={{ flex: 1 }}
                disabled={ghostCount === 0}
                onClick={clearHistory}
              >
                <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                Clear history{ghostCount > 0 ? ` (${ghostCount})` : ''}
              </button>
              <button
                type="button"
                className="btn-surface"
                onClick={handleCopyShareLink}
                title="Copy shareable setup URL"
              >
                {copiedLink ? (
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Link2 size={13} strokeWidth={1.75} aria-hidden="true" />
                )}
                Share
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collapsed Overlays */}
      <div className="disclosure">
        <button
          type="button"
          className="disclosure-trigger"
          aria-expanded={overlaysOpen}
          onClick={() => setOverlaysOpen((o) => !o)}
        >
          <span>Overlays</span>
          {overlaysOpen ? (
            <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ChevronRight size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        {overlaysOpen && (
          <div className="disclosure-body">
            {overlayItems.map((item) => (
              <SwitchRow
                key={item.key}
                id={`ov-${item.key}`}
                label={item.label}
                checked={overlays[item.key]}
                dotColor={item.dotColor}
                onToggle={() => toggleOverlay(item.key)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )

  if (embedded) return content

  return (
    <aside className="panel panel-left" aria-label="Launch controls">
      {content}
    </aside>
  )
}
