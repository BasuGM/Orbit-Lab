'use client'

import { Pause, Play, RotateCcw, SkipBack, StepForward } from 'lucide-react'
import { formatSimClock } from '@/lib/format'
import { TIME_WARPS, useSimStore, type TimeWarp } from '@/lib/store/useSimStore'

export function PlaybackBar({ compact = false }: { compact?: boolean }) {
  const playing = useSimStore((s) => s.playing)
  const timeWarp = useSimStore((s) => s.timeWarp)
  const telemetry = useSimStore((s) => s.telemetry)

  const reset = useSimStore((s) => s.reset)
  const rewindPrevious = useSimStore((s) => s.rewindPrevious)
  const togglePlay = useSimStore((s) => s.togglePlay)
  const stepOnce = useSimStore((s) => s.stepOnce)
  const setTimeWarp = useSimStore((s) => s.setTimeWarp)

  return (
    <div
      className={compact ? undefined : 'playback-bar'}
      role="toolbar"
      aria-label="Simulation playback"
      style={
        compact
          ? {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              width: '100%',
            }
          : undefined
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button
          type="button"
          className="btn-icon"
          onClick={reset}
          aria-label="Reset launch"
          title="Reset launch (R)"
        >
          <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="btn-icon"
          onClick={rewindPrevious}
          disabled={!telemetry.canRewind}
          aria-label="Previous recorded sample"
          title="Rewind to previous recorded sample"
        >
          <SkipBack size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="btn-icon"
          onClick={togglePlay}
          aria-label={playing ? 'Pause simulation' : 'Play simulation'}
          aria-pressed={playing}
          title={playing ? 'Pause (Space)' : 'Play (Space)'}
          style={
            playing
              ? { background: '#ffffff', color: '#18191a', borderColor: '#ffffff' }
              : undefined
          }
        >
          {playing ? (
            <Pause size={15} strokeWidth={2.1} aria-hidden="true" />
          ) : (
            <Play size={15} strokeWidth={2.1} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          className="btn-icon"
          onClick={stepOnce}
          disabled={telemetry.impacted}
          aria-label="Step forward"
          title="Step forward"
        >
          <StepForward size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {!compact && <span className="playback-divider" aria-hidden="true" />}

      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <select
          className="warp-select tabular"
          aria-label="Simulation speed multiplier"
          value={timeWarp}
          onChange={(e) => setTimeWarp(Number(e.target.value) as TimeWarp)}
        >
          {TIME_WARPS.map((w) => (
            <option key={w} value={w}>
              {w.toLocaleString('en-US')}×
            </option>
          ))}
        </select>

        <span className="playback-time tabular" aria-label="Elapsed simulation time">
          {formatSimClock(telemetry.simTime)}
        </span>
      </div>
    </div>
  )
}
