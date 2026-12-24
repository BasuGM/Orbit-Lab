'use client'

import { useMemo } from 'react'
import katex from 'katex'

interface MathFormulaProps {
  tex: string
  accessibleText: string
  displayMode?: boolean
}

export function MathFormula({
  tex,
  accessibleText,
  displayMode = false,
}: MathFormulaProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode,
        throwOnError: false,
        strict: 'ignore',
      })
    } catch {
      return tex
    }
  }, [tex, displayMode])

  return (
    <span
      role="math"
      aria-label={accessibleText}
      style={{
        display: displayMode ? 'block' : 'inline-block',
        color: 'var(--ink)',
      }}
    >
      <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
      <span className="sr-only">{accessibleText}</span>
    </span>
  )
}
