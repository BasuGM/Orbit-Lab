export interface StoredProgressV1 {
  version: 1
  completedExperiments: string[]
}

export interface StoredPrefsV1 {
  version: 1
  seenDragHint: boolean
  seenLapPrompt: boolean
  showStars: boolean
}

const PROGRESS_KEY = 'orbitlab:v1:progress'
const PREFS_KEY = 'orbitlab:v1:prefs'

// In-memory fallback when localStorage is unavailable or throws SecurityError
const memoryFallback = new Map<string, string>()
let storageUnavailable = false

function safeGet(key: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(key)
  } catch {
    storageUnavailable = true
    return memoryFallback.get(key) ?? null
  }
}

function safeSet(key: string, value: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, value)
  } catch {
    storageUnavailable = true
    memoryFallback.set(key, value)
  }
}

export function isStorageUnavailable(): boolean {
  return storageUnavailable
}

export function loadProgress(): StoredProgressV1 {
  const fallback: StoredProgressV1 = { version: 1, completedExperiments: [] }
  const raw = safeGet(PROGRESS_KEY)
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw) as Partial<StoredProgressV1>
    if (parsed.version === 1 && Array.isArray(parsed.completedExperiments)) {
      return {
        version: 1,
        completedExperiments: parsed.completedExperiments.filter(
          (id): id is string => typeof id === 'string'
        ),
      }
    }
  } catch {
    // Malformed stored JSON falls back cleanly
  }
  return fallback
}

export function saveProgress(completedExperiments: string[]): void {
  const payload: StoredProgressV1 = {
    version: 1,
    completedExperiments: Array.from(new Set(completedExperiments)),
  }
  safeSet(PROGRESS_KEY, JSON.stringify(payload))
}

export function loadPrefs(): StoredPrefsV1 {
  const fallback: StoredPrefsV1 = {
    version: 1,
    seenDragHint: false,
    seenLapPrompt: false,
    showStars: true,
  }
  const raw = safeGet(PREFS_KEY)
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPrefsV1>
    if (parsed.version === 1) {
      return {
        version: 1,
        seenDragHint: Boolean(parsed.seenDragHint),
        seenLapPrompt: Boolean(parsed.seenLapPrompt),
        showStars: parsed.showStars !== undefined ? Boolean(parsed.showStars) : true,
      }
    }
  } catch {
    // Ignore malformed preferences
  }
  return fallback
}

export function savePrefs(prefs: Omit<StoredPrefsV1, 'version'>): void {
  const payload: StoredPrefsV1 = {
    version: 1,
    ...prefs,
  }
  safeSet(PREFS_KEY, JSON.stringify(payload))
}
