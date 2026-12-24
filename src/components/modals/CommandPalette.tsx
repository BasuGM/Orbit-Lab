'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { presets } from '@/lib/physics/orbit'
import { useSimStore, type OverlaysState } from '@/lib/store/useSimStore'

interface CommandItem {
  id: string
  group: string
  label: string
  hint?: string
  keywords: string
  run: () => void
}

export function CommandPalette() {
  const router = useRouter()
  const open = useSimStore((s) => s.paletteOpen)
  const setOpen = useSimStore((s) => s.setPaletteOpen)
  const overlays = useSimStore((s) => s.overlays)
  const playing = useSimStore((s) => s.playing)
  const telemetry = useSimStore((s) => s.telemetry)

  const selectPreset = useSimStore((s) => s.selectPreset)
  const togglePlay = useSimStore((s) => s.togglePlay)
  const reset = useSimStore((s) => s.reset)
  const toggleGravityMidFlight = useSimStore((s) => s.toggleGravityMidFlight)
  const clearHistory = useSimStore((s) => s.clearHistory)
  const toggleOverlay = useSimStore((s) => s.toggleOverlay)
  const issueCameraCommand = useSimStore((s) => s.issueCameraCommand)
  const setCameraMode = useSimStore((s) => s.setCameraMode)
  const setCinematic = useSimStore((s) => s.setCinematic)
  const setHelpOpen = useSimStore((s) => s.setHelpOpen)

  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const prevFocusRef = useRef<HTMLElement | null>(null)

  const close = () => {
    setOpen(false)
    setQuery('')
    requestAnimationFrame(() => {
      prevFocusRef.current?.focus()
    })
  }

  useEffect(() => {
    if (open) {
      prevFocusRef.current = document.activeElement as HTMLElement | null
      setSelectedIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  const items = useMemo<CommandItem[]>(() => {
    const presetItems: CommandItem[] = (Object.keys(presets) as (keyof typeof presets)[]).map(
      (name) => ({
        id: `preset-${name}`,
        group: 'Orbit Presets',
        label: `${name} circular orbit`,
        hint: `${presets[name].toLocaleString('en-US')} km`,
        keywords: `preset orbit ${name.toLowerCase()} ${presets[name]}`,
        run: () => {
          selectPreset(name)
          router.push('/')
        },
      })
    )

    const overlayDefs: { key: keyof OverlaysState; label: string }[] = [
      { key: 'predictedPath', label: 'Predicted path' },
      { key: 'trail', label: 'Flight trail' },
      { key: 'velocity', label: 'Velocity arrow' },
      { key: 'gravity', label: 'Gravity vector' },
      { key: 'apsides', label: 'Apsides markers (P / A)' },
      { key: 'radiusLine', label: 'Radius line' },
      { key: 'stars', label: 'Starfield' },
    ]

    const overlayItems: CommandItem[] = overlayDefs.map((o) => ({
      id: `overlay-${o.key}`,
      group: 'Overlays',
      label: `Toggle ${o.label}`,
      hint: overlays[o.key] ? 'On' : 'Off',
      keywords: `overlay toggle ${o.label.toLowerCase()}`,
      run: () => toggleOverlay(o.key),
    }))

    const cameraItems: CommandItem[] = [
      {
        id: 'cam-fit',
        group: 'Camera',
        label: 'Fit trajectory to view',
        hint: 'F',
        keywords: 'camera fit frame zoom',
        run: () => issueCameraCommand('fit'),
      },
      {
        id: 'cam-top',
        group: 'Camera',
        label: 'Top-down orbital plane view',
        hint: 'T',
        keywords: 'camera top down planar overhead',
        run: () => issueCameraCommand('top-down'),
      },
      {
        id: 'cam-follow',
        group: 'Camera',
        label: 'Toggle follow satellite',
        keywords: 'camera follow track satellite',
        run: () =>
          setCameraMode(useSimStore.getState().cameraMode === 'follow' ? 'default' : 'follow'),
      },
      {
        id: 'cam-reset',
        group: 'Camera',
        label: 'Reset camera view',
        keywords: 'camera reset default center earth',
        run: () => issueCameraCommand('reset'),
      },
      {
        id: 'cam-cinematic',
        group: 'Camera',
        label: 'Enter cinematic mode',
        hint: 'C',
        keywords: 'camera cinematic hide ui zen',
        run: () => setCinematic(true),
      },
    ]

    const actionItems: CommandItem[] = [
      {
        id: 'act-play',
        group: 'Simulation',
        label: playing ? 'Pause simulation' : 'Launch / Play simulation',
        hint: 'Space',
        keywords: 'play pause launch start stop',
        run: () => togglePlay(),
      },
      {
        id: 'act-reset',
        group: 'Simulation',
        label: 'Reset to launch point',
        hint: 'R',
        keywords: 'reset restart launch',
        run: () => reset(),
      },
      {
        id: 'act-gravity',
        group: 'Simulation',
        label: telemetry.gravityOn ? 'Switch gravity off' : 'Restore gravity',
        keywords: 'gravity toggle inertia straight line',
        run: () => toggleGravityMidFlight(false),
      },
      {
        id: 'act-clear-hist',
        group: 'Simulation',
        label: 'Clear prior orbit paths',
        keywords: 'clear history ghost paths',
        run: () => clearHistory(),
      },
      {
        id: 'act-help',
        group: 'Help',
        label: 'Keyboard shortcuts & credits',
        hint: '?',
        keywords: 'help shortcuts credits license scale',
        run: () => setHelpOpen(true),
      },
    ]

    const expItems: CommandItem[] = [
      {
        id: 'exp-gallery',
        group: 'Experiments',
        label: 'Open Experiments gallery',
        keywords: 'experiments gallery all',
        run: () => router.push('/experiments/'),
      },
      {
        id: 'exp-fall',
        group: 'Experiments',
        label: 'Experiment: Falling around Earth',
        hint: '2 min',
        keywords: 'experiment fall newton cannon suborbital',
        run: () => router.push('/experiments/?id=fall'),
      },
      {
        id: 'exp-circle',
        group: 'Experiments',
        label: 'Experiment: Find circular speed',
        hint: '3 min',
        keywords: 'experiment circle eccentricity circular',
        run: () => router.push('/experiments/?id=circle'),
      },
      {
        id: 'exp-escape',
        group: 'Experiments',
        label: 'Experiment: Reach escape velocity',
        hint: '2 min',
        keywords: 'experiment escape parabola hyperbola',
        run: () => router.push('/experiments/?id=escape'),
      },
      {
        id: 'exp-compare',
        group: 'Experiments',
        label: 'Experiment: Compare orbit periods',
        hint: '3 min',
        keywords: 'experiment compare kepler period gps iss',
        run: () => router.push('/experiments/?id=compare'),
      },
      {
        id: 'exp-gravity',
        group: 'Experiments',
        label: 'Experiment: Switch off gravity',
        hint: '1 min',
        keywords: 'experiment gravity tangent inertia off',
        run: () => router.push('/experiments/?id=gravity'),
      },
      {
        id: 'nav-learn',
        group: 'Learn',
        label: 'Open Learn — Falling, forever',
        keywords: 'learn lessons equations gravity inertia ellipse',
        run: () => router.push('/learn/'),
      },
    ]

    return [...presetItems, ...actionItems, ...cameraItems, ...overlayItems, ...expItems]
  }, [
    overlays,
    playing,
    telemetry.gravityOn,
    selectPreset,
    router,
    toggleOverlay,
    issueCameraCommand,
    setCameraMode,
    setCinematic,
    togglePlay,
    reset,
    toggleGravityMidFlight,
    clearHistory,
    setHelpOpen,
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q) ||
        it.keywords.includes(q)
    )
  }, [items, query])

  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  if (!open) return null

  const grouped = new Map<string, { item: CommandItem; flatIndex: number }[]>()
  filtered.forEach((item, idx) => {
    const list = grouped.get(item.group) ?? []
    list.push({ item, flatIndex: idx })
    grouped.set(item.group, list)
  })

  const execute = (item: CommandItem) => {
    close()
    item.run()
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          close()
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0))
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          setSelectedIndex((i) =>
            filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
          )
        } else if (e.key === 'Enter' && filtered[selectedIndex]) {
          e.preventDefault()
          execute(filtered[selectedIndex])
        }
      }}
    >
      <div className="palette-card">
        <div className="palette-input-row">
          <Search size={16} strokeWidth={1.75} color="var(--mute)" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="palette-input"
            placeholder="Search presets, camera, overlays, experiments…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search commands"
          />
          <kbd className="keycap">Esc</kbd>
        </div>

        <div className="palette-list" role="listbox" aria-label="Commands">
          {filtered.length === 0 ? (
            <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--mute)', fontSize: 13 }}>
              No matching commands for “{query}”.
            </div>
          ) : (
            Array.from(grouped.entries()).map(([group, entries]) => (
              <div key={group}>
                <div className="palette-group-title">{group}</div>
                {entries.map(({ item, flatIndex }) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={flatIndex === selectedIndex}
                    className="palette-row"
                    onMouseEnter={() => setSelectedIndex(flatIndex)}
                    onClick={() => execute(item)}
                  >
                    <span>{item.label}</span>
                    {item.hint && <kbd className="keycap">{item.hint}</kbd>}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="palette-footer">
          <span>↑↓ Navigate · ↵ Run</span>
          <span>OrbitLab Command Palette</span>
        </div>
      </div>
    </div>
  )
}
