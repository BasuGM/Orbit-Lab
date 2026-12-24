'use client'

import Link from 'next/link'
import { Suspense, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { TopNav } from '@/components/layout/TopNav'
import { SimulatorShell } from '@/components/simulator/SimulatorShell'
import { CommandPalette } from '@/components/modals/CommandPalette'
import { HelpModal } from '@/components/modals/HelpModal'
import {
  EXPERIMENT_ORDER,
  EXPERIMENTS,
  isExperimentId,
  type ExperimentId,
} from '@/lib/experiments/definitions'
import {
  ExperimentPreviewSvg,
  ExperimentsAccentMark,
} from '@/components/experiments/ExperimentCardSvgs'
import { GuidedExperimentPanel } from '@/components/experiments/GuidedExperimentPanel'
import { useSimStore } from '@/lib/store/useSimStore'

function ExperimentsGallery() {
  const completed = useSimStore((s) => s.completedExperiments)
  const storageNotice = useSimStore((s) => s.storageNotice)
  const hydrateFromStorage = useSimStore((s) => s.hydrateFromStorage)

  useEffect(() => {
    hydrateFromStorage()
  }, [hydrateFromStorage])

  // Cmd/Ctrl+K and ? shortcuts on editorial pages too
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const s = useSimStore.getState()
        s.setPaletteOpen(!s.paletteOpen)
      } else if (e.key === '?' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        useSimStore.getState().setHelpOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="page-shell">
      <TopNav />
      <main className="editorial-container">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}>
          <ExperimentsAccentMark />
          <div style={{ flex: 1, minWidth: 240 }}>
            <h1 className="page-title">Learn by launching.</h1>
            <p style={{ margin: 0, maxWidth: 580, color: 'var(--body)', fontSize: 16 }}>
              Five focused experiments inside the live orbital simulator. Test your intuition,
              compare real trajectories, and keep track of what you discover.
            </p>
          </div>
          <div
            className="tabular"
            style={{
              padding: '6px 12px',
              background: 'var(--surface)',
              border: '1px solid var(--edge)',
              borderRadius: 8,
              fontSize: 13,
              color: 'var(--mute)',
              alignSelf: 'flex-start',
            }}
          >
            {completed.length} / {EXPERIMENT_ORDER.length} completed
          </div>
        </div>

        {storageNotice && (
          <p
            role="status"
            style={{
              marginTop: 16,
              padding: '8px 12px',
              borderRadius: 8,
              background: 'var(--surface)',
              border: '1px solid var(--edge)',
              fontSize: 13,
              color: 'var(--mute)',
            }}
          >
            Local browser storage is unavailable in this session. Experiment progress is kept in
            memory until you close the tab.
          </p>
        )}

        <div className="experiments-grid">
          {EXPERIMENT_ORDER.map((expId: ExperimentId) => {
            const exp = EXPERIMENTS[expId]
            const done = completed.includes(expId)
            return (
              <Link
                key={expId}
                href={`/experiments/?id=${expId}`}
                className="experiment-card"
              >
                <ExperimentPreviewSvg id={expId} />

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500, color: 'var(--ink)' }}>
                    {exp.title}
                  </h2>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {done && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'var(--speed-soft)',
                          color: 'var(--speed)',
                          fontSize: 11.5,
                          fontWeight: 500,
                        }}
                      >
                        <CheckCircle2 size={12} /> Done
                      </span>
                    )}
                    <span className="keycap">{exp.duration}</span>
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--mute)', flex: 1 }}>
                  {exp.summary}
                </p>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13.5,
                    fontWeight: 500,
                    color: 'var(--on-dark)',
                  }}
                >
                  {done ? 'Run again' : 'Start experiment'}
                  <ArrowRight size={14} strokeWidth={1.75} />
                </div>
              </Link>
            )
          })}
        </div>
      </main>
      <CommandPalette />
      <HelpModal />
    </div>
  )
}

function ExperimentsRouter() {
  const searchParams = useSearchParams()
  const rawId = searchParams.get('id')

  if (isExperimentId(rawId)) {
    const dragLock =
      rawId === 'circle' || rawId === 'escape'
        ? 'velocity-only'
        : rawId === 'compare' || rawId === 'gravity'
          ? 'locked'
          : 'none'
    const lockAngleZero = rawId === 'circle' || rawId === 'escape' || rawId === 'fall'

    return (
      <SimulatorShell
        leftPanelOverride={<GuidedExperimentPanel id={rawId} />}
        leftTabLabel="Experiment"
        experimentDragLock={dragLock}
        experimentLockAngleZero={lockAngleZero}
        suppressOnboarding
      />
    )
  }

  return <ExperimentsGallery />
}

export default function ExperimentsPage() {
  return (
    <Suspense
      fallback={
        <div className="page-shell">
          <TopNav />
          <main className="editorial-container" style={{ color: 'var(--mute)' }}>
            Loading experiments…
          </main>
        </div>
      }
    >
      <ExperimentsRouter />
    </Suspense>
  )
}
