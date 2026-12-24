'use client'

import { Suspense, useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { SimulatorShell } from '@/components/simulator/SimulatorShell'
import { parseShareQuery } from '@/lib/physics/query'
import { getSimController, useSimStore } from '@/lib/store/useSimStore'

function SimulatorQueryHydrator() {
  const searchParams = useSearchParams()
  const appliedRef = useRef<string | null>(null)
  const applyLaunchConfig = useSimStore((s) => s.applyLaunchConfig)
  const issueCameraCommand = useSimStore((s) => s.issueCameraCommand)
  const showToast = useSimStore((s) => s.showToast)

  useEffect(() => {
    const qs = searchParams.toString()
    if (appliedRef.current === qs) return
    appliedRef.current = qs

    // Ensure no leftover companion satellite when returning from the compare experiment
    getSimController().setCompanionAltitude(null)
    getSimController().setMaxGhostPaths(3)

    const parsed = parseShareQuery(new URLSearchParams(qs))
    if (parsed.hasParams) {
      applyLaunchConfig(parsed.config, { preset: 'Custom', pause: true })
      issueCameraCommand('fit')
      if (parsed.warnings.length > 0) {
        showToast(parsed.warnings[0], 'warning')
      }
    }
  }, [searchParams, applyLaunchConfig, issueCameraCommand, showToast])

  return null
}

export default function SimulatorPage() {
  return (
    <>
      <Suspense fallback={null}>
        <SimulatorQueryHydrator />
      </Suspense>
      <SimulatorShell />
    </>
  )
}
