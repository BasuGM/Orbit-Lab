'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { HelpCircle, Maximize2, Minimize2, Search } from 'lucide-react'
import { useSimStore } from '@/lib/store/useSimStore'

export function TopNav() {
  const pathname = usePathname()
  const setPaletteOpen = useSimStore((s) => s.setPaletteOpen)
  const setHelpOpen = useSimStore((s) => s.setHelpOpen)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isMac, setIsMac] = useState(true)

  useEffect(() => {
    setIsMac(navigator.platform.toUpperCase().includes('MAC'))
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      // Fullscreen may be blocked in headless or restricted contexts
    }
  }

  const isSim = pathname === '/' || pathname === ''
  const isExp = pathname.startsWith('/experiments')
  const isLearn = pathname.startsWith('/learn')

  return (
    <header className="top-nav">
      <Link href="/" className="nav-brand" aria-label="OrbitLab Home">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4.2" fill="#f4f4f6" />
          <ellipse
            cx="12"
            cy="12"
            rx="10"
            ry="5.2"
            transform="rotate(-26 12 12)"
            stroke="#57c1ff"
            strokeWidth="1.5"
          />
          <circle cx="19.6" cy="8.3" r="2.1" fill="#59d499" />
        </svg>
        <span>OrbitLab</span>
      </Link>

      <nav className="nav-links" aria-label="Primary">
        <Link href="/" className="nav-link" aria-current={isSim ? 'page' : undefined}>
          Simulator
        </Link>
        <Link
          href="/experiments/"
          className="nav-link"
          aria-current={isExp ? 'page' : undefined}
        >
          Experiments
        </Link>
        <Link href="/learn/" className="nav-link" aria-current={isLearn ? 'page' : undefined}>
          Learn
        </Link>
      </nav>

      <div className="nav-actions">
        <button
          type="button"
          className="btn-surface nav-cmd-btn"
          onClick={() => setPaletteOpen(true)}
          aria-label="Open command palette"
          title="Command palette (Cmd/Ctrl+K)"
        >
          <Search size={14} strokeWidth={1.75} aria-hidden="true" />
          <span className="nav-cmd-text">Search</span>
          <kbd className="keycap nav-cmd-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>

        <button
          type="button"
          className="btn-icon"
          onClick={() => setHelpOpen(true)}
          aria-label="Keyboard shortcuts and help"
          title="Shortcuts & help (?)"
        >
          <HelpCircle size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="btn-icon nav-fs-btn"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          aria-pressed={isFullscreen}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? (
            <Minimize2 size={16} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Maximize2 size={16} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>

      <style jsx>{`
        .nav-cmd-btn {
          padding: 0 10px;
          gap: 8px;
        }
        @media (max-width: 699px) {
          .nav-cmd-text,
          .nav-cmd-kbd,
          .nav-fs-btn {
            display: none;
          }
          .nav-cmd-btn {
            padding: 0;
            gap: 0;
          }
        }
      `}</style>
    </header>
  )
}
