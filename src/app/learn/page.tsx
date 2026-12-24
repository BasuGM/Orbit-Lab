'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { ArrowRight } from 'lucide-react'
import { TopNav } from '@/components/layout/TopNav'
import { CommandPalette } from '@/components/modals/CommandPalette'
import { HelpModal } from '@/components/modals/HelpModal'
import {
  LessonCircularSpeed,
  LessonEllipses,
  LessonEscape,
  LessonGravity,
  LessonInertia,
  LessonPeriod,
} from '@/components/learn/LessonIllustrations'
import { useSimStore } from '@/lib/store/useSimStore'

export default function LearnPage() {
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
        <header style={{ maxWidth: 680 }}>
          <h1 className="learn-title">Falling, forever.</h1>
          <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: 'var(--body)' }}>
            Why does a satellite stay aloft without engines? Six compact, interactive models show
            how gravity, inertia, speed, and geometry turn free-fall into orbit.
          </p>
        </header>

        <LessonGravity />
        <LessonInertia />
        <LessonCircularSpeed />
        <LessonEllipses />
        <LessonPeriod />
        <LessonEscape />

        <footer
          style={{
            marginTop: 64,
            paddingTop: 32,
            borderTop: '1px solid var(--edge)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 500, color: 'var(--ink)' }}>
              Ready to test your intuition?
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--mute)' }}>
              Launch directly in the 3D simulator or try all five guided experiments.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link href="/experiments/" className="btn-surface" style={{ minHeight: 44, padding: '8px 16px' }}>
              Experiments
            </Link>
            <Link href="/" className="btn-primary">
              Open simulator <ArrowRight size={15} />
            </Link>
          </div>
        </footer>
      </main>
      <CommandPalette />
      <HelpModal />
    </div>
  )
}
