/**
 * Consistent tabular numeric formatting helpers.
 * Always renders an em-dash ('—') for null/non-finite readings.
 */

export function formatAltitude(km: number | null): { value: string; unit: string } {
  if (km === null || !Number.isFinite(km)) return { value: '—', unit: '' }
  if (km >= 10000) {
    return { value: Math.round(km).toLocaleString('en-US'), unit: 'km' }
  }
  if (km >= 1000) {
    return { value: km.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ','), unit: 'km' }
  }
  return { value: km.toFixed(1), unit: 'km' }
}

export function formatSpeed(kms: number | null): { value: string; unit: string } {
  if (kms === null || !Number.isFinite(kms)) return { value: '—', unit: '' }
  return { value: kms.toFixed(3), unit: 'km/s' }
}

export function formatAcceleration(ms2: number | null): { value: string; unit: string } {
  if (ms2 === null || !Number.isFinite(ms2)) return { value: '—', unit: '' }
  return { value: ms2.toFixed(2), unit: 'm/s²' }
}

export function formatPeriod(seconds: number | null): { value: string; unit: string } {
  if (seconds === null || !Number.isFinite(seconds)) return { value: '—', unit: '' }
  const mins = seconds / 60
  if (mins < 120) {
    return { value: mins.toFixed(1), unit: 'min' }
  }
  const hours = seconds / 3600
  if (hours < 48) {
    return { value: hours.toFixed(2), unit: 'h' }
  }
  const days = hours / 24
  return { value: days.toFixed(2), unit: 'd' }
}

export function formatEccentricity(e: number | null): string {
  if (e === null || !Number.isFinite(e)) return '—'
  return e.toFixed(4)
}

export function formatSimClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const days = Math.floor(s / 86400)
  const hrs = Math.floor((s % 86400) / 3600)
  const mins = Math.floor((s % 3600) / 60)
  const secs = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (days > 0) {
    return `T+${days}d ${pad(hrs)}:${pad(mins)}`
  }
  return `T+ ${pad(hrs)}:${pad(mins)}:${pad(secs)}`
}
