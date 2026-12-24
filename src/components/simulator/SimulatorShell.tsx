'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp, Eye, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { TopNav } from '@/components/layout/TopNav'
import { ControlsPanel } from '@/components/simulator/ControlsPanel'
import { TelemetryPanel } from '@/components/simulator/TelemetryPanel'
import { PlaybackBar } from '@/components/simulator/PlaybackBar'
import { CameraToolbar } from '@/components/simulator/CameraToolbar'
import { CommandPalette } from '@/components/modals/CommandPalette'
import { HelpModal } from '@/components/modals/HelpModal'
import { useSimStore } from '@/lib/store/useSimStore'

const SimulatorCanvas = dynamic(
  () => import('@/components/scene/SimulatorCanvas').then((m) => m.SimulatorCanvas),
  {
    ssr: false,
    loading: () => (
      <div
        className="sim-canvas-layer"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--mute)',
          fontSize: 13,
        }}
      >
        Loading orbital simulator…
      </div>
    ),
  }
)

interface SimulatorShellProps {
  /** Optional replacement for the left Controls panel (used by guided Experiments) */
  leftPanelOverride?: ReactNode
  leftTabLabel?: string
  experimentDragLock?: 'none' | 'velocity-only' | 'locked'
  experimentLockAngleZero?: boolean
  suppressOnboarding?: boolean
}

type ViewportClass = 'desktop' | 'tablet' | 'mobile' | 'short-landscape'

function classifyViewport(w: number, h: number): ViewportClass {
  if (h <= 480) return 'short-landscape'
  if (w >= 1100) return 'desktop'
  if (w >= 700) return 'tablet'
  return 'mobile'
}

export function SimulatorShell({
  leftPanelOverride,
  leftTabLabel = 'Controls',
  experimentDragLock = 'none',
  experimentLockAngleZero = false,
  suppressOnboarding = false,
}: SimulatorShellProps) {
  const [vp, setVp] = useState<ViewportClass>('desktop')

  const cinematic = useSimStore((s) => s.cinematic)
  const seenDragHint = useSimStore((s) => s.seenDragHint)
  const lapPromptVisible = useSimStore((s) => s.lapPromptVisible)
  const impactHintDismissed = useSimStore((s) => s.impactHintDismissed)
  const telemetry = useSimStore((s) => s.telemetry)
  const hasLaunched = useSimStore((s) => s.hasLaunched)
  const statusAnnouncement = useSimStore((s) => s.statusAnnouncement)
  const toast = useSimStore((s) => s.toast)

  const tabletTab = useSimStore((s) => s.tabletTab)
  const tabletPanelOpen = useSimStore((s) => s.tabletPanelOpen)
  const mobileTab = useSimStore((s) => s.mobileTab)
  const mobileSheetExpanded = useSimStore((s) => s.mobileSheetExpanded)

  const hydrateFromStorage = useSimStore((s) => s.hydrateFromStorage)
  const setCinematic = useSimStore((s) => s.setCinematic)
  const dismissDragHint = useSimStore((s) => s.dismissDragHint)
  const dismissLapPrompt = useSimStore((s) => s.dismissLapPrompt)
  const dismissImpactHint = useSimStore((s) => s.dismissImpactHint)
  const setCircularShortcut = useSimStore((s) => s.setCircularShortcut)
  const toggleGravityMidFlight = useSimStore((s) => s.toggleGravityMidFlight)
  const clearToast = useSimStore((s) => s.clearToast)
  const setTabletTab = useSimStore((s) => s.setTabletTab)
  const setTabletPanelOpen = useSimStore((s) => s.setTabletPanelOpen)
  const setMobileTab = useSimStore((s) => s.setMobileTab)
  const setMobileSheetExpanded = useSimStore((s) => s.setMobileSheetExpanded)

  useEffect(() => {
    hydrateFromStorage()
    const update = () => {
      const nextVp = classifyViewport(window.innerWidth, window.innerHeight)
      setVp(nextVp)
      if (nextVp === 'short-landscape') {
        setTabletPanelOpen(false)
      }
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [hydrateFromStorage, setTabletPanelOpen])

  // Auto-dismiss transient toasts
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(clearToast, 3400)
    return () => clearTimeout(t)
  }, [toast, clearToast])

  // Global keyboard shortcuts (outside editable controls)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useSimStore.getState()

      // Cmd/Ctrl+K works anywhere
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        store.setPaletteOpen(!store.paletteOpen)
        return
      }

      if (e.key === 'Escape') {
        if (store.paletteOpen) {
          store.setPaletteOpen(false)
          return
        }
        if (store.helpOpen) {
          store.setHelpOpen(false)
          return
        }
        if (store.cinematic) {
          store.setCinematic(false)
          return
        }
      }

      // Do not intercept typing in inputs/selects/textareas
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return
      }
      if (store.paletteOpen || store.helpOpen) return

      if (e.code === 'Space') {
        e.preventDefault()
        store.togglePlay()
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault()
        store.setHelpOpen(true)
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        store.reset()
      } else if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        store.issueCameraCommand('fit')
      } else if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        store.issueCameraCommand('top-down')
      } else if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        store.setCinematic(!store.cinematic)
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        store.issueCameraCommand('zoom-in')
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        store.issueCameraCommand('zoom-out')
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Determine which single contextual coachmark (if any) to display
  const mobileSheetBlocking = vp === 'mobile' && mobileSheetExpanded
  const showDragHint =
    !suppressOnboarding && !cinematic && !mobileSheetBlocking && !seenDragHint && !hasLaunched
  const showImpactHint =
    !suppressOnboarding &&
    !cinematic &&
    !mobileSheetBlocking &&
    !showDragHint &&
    !impactHintDismissed &&
    telemetry.kind === 'impact' &&
    !hasLaunched
  const showLapPrompt =
    !suppressOnboarding && !cinematic && !mobileSheetBlocking && lapPromptVisible && telemetry.gravityOn

  const coachmarkStyle =
    vp === 'tablet' && tabletPanelOpen
      ? { left: 'calc(50% + 150px)' }
      : undefined

  return (
    <div className="sim-viewport">
      {!cinematic && <TopNav />}

      <SimulatorCanvas
        experimentDragLock={experimentDragLock}
        experimentLockAngleZero={experimentLockAngleZero}
      />

      {/* Screen-reader live region for discrete simulation announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      {/* Transient toast (share link copied, malformed query warnings) */}
      {toast && !cinematic && (
        <div
          className="coachmark"
          role="status"
          style={{
            top: 'calc(var(--nav) + 12px)',
            borderColor: toast.tone === 'warning' ? 'var(--gravity)' : 'var(--edge-strong)',
          }}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 26, padding: '2px 6px' }}
            onClick={clearToast}
            aria-label="Dismiss notification"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* First-minute non-blocking dismissible guidance */}
      {!toast && showDragHint && (
        <div className="coachmark" role="note" style={coachmarkStyle}>
          <span
            aria-hidden="true"
            style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--speed)', flexShrink: 0 }}
          />
          <span>Drag the arrow to change your orbit</span>
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 26, padding: '2px 6px' }}
            onClick={dismissDragHint}
            aria-label="Dismiss hint"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {!toast && showImpactHint && (
        <div className="coachmark" role="note" style={coachmarkStyle}>
          <span
            aria-hidden="true"
            style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--impact)', flexShrink: 0 }}
          />
          <span>This path reaches Earth. Try a little more speed.</span>
          <button
            type="button"
            className="btn-surface"
            style={{ minHeight: 28, padding: '2px 10px', fontSize: 12 }}
            onClick={setCircularShortcut}
          >
            Set circular speed
          </button>
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 26, padding: '2px 6px' }}
            onClick={dismissImpactHint}
            aria-label="Dismiss hint"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {!toast && showLapPrompt && (
        <div className="coachmark" role="note" style={coachmarkStyle}>
          <span
            aria-hidden="true"
            style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--gravity)', flexShrink: 0 }}
          />
          <span>One full orbit complete. What happens if gravity disappears?</span>
          <button
            type="button"
            className="btn-surface"
            style={{ minHeight: 28, padding: '2px 10px', fontSize: 12 }}
            onClick={() => {
              dismissLapPrompt()
              toggleGravityMidFlight(true)
            }}
          >
            Switch gravity off
          </button>
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 26, padding: '2px 6px' }}
            onClick={dismissLapPrompt}
            aria-label="Dismiss prompt"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Cinematic mode restore button */}
      {cinematic && (
        <div className="cinematic-exit">
          <button
            type="button"
            className="btn-surface"
            onClick={() => setCinematic(false)}
          >
            <Eye size={14} strokeWidth={1.75} aria-hidden="true" />
            Show controls <kbd className="keycap">Esc</kbd>
          </button>
        </div>
      )}

      {/* Responsive UI layouts */}
      {!cinematic && (
        <div className="sim-overlay-layer">
          {vp === 'desktop' && (
            <>
              {leftPanelOverride ? (
                <aside className="panel panel-left" aria-label={leftTabLabel}>
                  {leftPanelOverride}
                </aside>
              ) : (
                <ControlsPanel />
              )}
              <TelemetryPanel />
              <PlaybackBar />
              <CameraToolbar />
            </>
          )}

          {(vp === 'tablet' || vp === 'short-landscape') && (
            <>
              <div className="tablet-panel-wrap">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setTabletPanelOpen(!tabletPanelOpen)}
                    aria-label={tabletPanelOpen ? 'Collapse panel' : 'Expand panel'}
                    aria-expanded={tabletPanelOpen}
                  >
                    {tabletPanelOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                  </button>

                  {tabletPanelOpen && (
                    <div
                      className="segmented-tabs"
                      role="tablist"
                      aria-label="Simulator panels"
                      style={{ flex: 1 }}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={tabletTab === 'controls'}
                        className="segmented-tab"
                        onClick={() => setTabletTab('controls')}
                      >
                        {leftTabLabel}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={tabletTab === 'telemetry'}
                        className="segmented-tab"
                        onClick={() => setTabletTab('telemetry')}
                      >
                        Telemetry
                      </button>
                    </div>
                  )}
                </div>

                {tabletPanelOpen && (
                  <div className="panel">
                    {tabletTab === 'controls'
                      ? (leftPanelOverride ?? <ControlsPanel embedded />)
                      : <TelemetryPanel embedded />}
                  </div>
                )}
              </div>

              <PlaybackBar />
              <CameraToolbar />
            </>
          )}

          {vp === 'mobile' && (
            <section
              className="mobile-sheet"
              aria-label="Simulator controls and telemetry"
            >
              {/* Persistent compact playback row */}
              <PlaybackBar compact />

              {/* Tabs + explicit accessible Expand / Collapse button */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div
                  className="segmented-tabs"
                  role="tablist"
                  aria-label="Mobile simulator tabs"
                  style={{ flex: 1 }}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === 'controls'}
                    className="segmented-tab"
                    onClick={() => {
                      setMobileTab('controls')
                      setMobileSheetExpanded(true)
                    }}
                  >
                    {leftTabLabel}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === 'telemetry'}
                    className="segmented-tab"
                    onClick={() => {
                      setMobileTab('telemetry')
                      setMobileSheetExpanded(true)
                    }}
                  >
                    Telemetry
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mobileTab === 'view'}
                    className="segmented-tab"
                    onClick={() => {
                      setMobileTab('view')
                      setMobileSheetExpanded(true)
                    }}
                  >
                    View
                  </button>
                </div>

                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setMobileSheetExpanded(!mobileSheetExpanded)}
                  aria-label={mobileSheetExpanded ? 'Collapse sheet' : 'Expand sheet'}
                  aria-expanded={mobileSheetExpanded}
                >
                  {mobileSheetExpanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
                </button>
              </div>

              {mobileSheetExpanded && (
                <div className="mobile-sheet-body">
                  {mobileTab === 'controls' && (leftPanelOverride ?? <ControlsPanel embedded />)}
                  {mobileTab === 'telemetry' && <TelemetryPanel embedded />}
                  {mobileTab === 'view' && <CameraToolbar embedded />}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <CommandPalette />
      <HelpModal />
    </div>
  )
}
