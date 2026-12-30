// Wall-clock play time, persisted outside the run save graph: the total is
// cumulative across every run in this browser, and the run value survives
// Continue/reload so the end screen can report the whole run, not just the
// final sitting. Values are milliseconds. Corrupt or blocked storage reads
// as zero and writes are best-effort; the caller's in-memory counters stay
// authoritative for the session.

export const TOTAL_PLAY_TIME_KEY = 'rogue0.totalPlayTimeMs.v1'
export const RUN_PLAY_TIME_KEY = 'rogue0.runPlayTimeMs.v1'
export const RUN_STATS_KEY = 'rogue0.runStats.v1'

// Only finished or replaced runs go into the persisted time aggregates.
// The menu adds the saved run once, without committing a partial duration.
// Lifetime play time predates these records and has no historical run count.
export type RunStats = {
  runCount: number
  totalMs: number
  longestMs: number
  deepestFloor: number
}

export function includeRun(stats: RunStats, runMs: number, floor: number): RunStats {
  return {
    runCount: stats.runCount + 1,
    totalMs: stats.totalMs + runMs,
    longestMs: Math.max(stats.longestMs, runMs),
    deepestFloor: Math.max(stats.deepestFloor, floor),
  }
}

export type PlayTimeStorage = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

function defaultStorage(): PlayTimeStorage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

export function readRunStats(storage: PlayTimeStorage | undefined = defaultStorage()): RunStats {
  try {
    const stats = JSON.parse(storage?.getItem(RUN_STATS_KEY) ?? 'null') as RunStats | null
    if (stats && [stats.runCount, stats.totalMs, stats.longestMs, stats.deepestFloor]
      .every(value => Number.isSafeInteger(value) && value >= 0) &&
      stats.longestMs <= stats.totalMs && stats.deepestFloor <= 25) return stats
  } catch {
    // Missing, blocked or corrupt storage starts with no records.
  }
  return { runCount: 0, totalMs: 0, longestMs: 0, deepestFloor: 0 }
}

export function writeRunStats(stats: RunStats, storage: PlayTimeStorage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(RUN_STATS_KEY, JSON.stringify(stats))
  } catch {
    // Keep the in-memory records when storage is blocked.
  }
}

function readPlayTimeMs(key: string, storage: PlayTimeStorage | undefined): number {
  try {
    const parsed = Number(storage?.getItem(key))
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0
  } catch {
    return 0
  }
}

export function readTotalPlayTimeMs(storage: PlayTimeStorage | undefined = defaultStorage()): number {
  return readPlayTimeMs(TOTAL_PLAY_TIME_KEY, storage)
}

export function readRunPlayTimeMs(storage: PlayTimeStorage | undefined = defaultStorage()): number {
  return readPlayTimeMs(RUN_PLAY_TIME_KEY, storage)
}

function writePlayTimeMs(key: string, ms: number, storage: PlayTimeStorage | undefined): void {
  try {
    storage?.setItem(key, String(Math.max(0, Math.floor(ms))))
  } catch {
    // Storage may be blocked; the in-memory counters still apply this session.
  }
}

export function writePlayTimes(
  totalMs: number,
  runMs: number,
  storage: PlayTimeStorage | undefined = defaultStorage(),
): void {
  writePlayTimeMs(TOTAL_PLAY_TIME_KEY, totalMs, storage)
  writePlayTimeMs(RUN_PLAY_TIME_KEY, runMs, storage)
}

export function resetRunPlayTimeMs(storage: PlayTimeStorage | undefined = defaultStorage()): void {
  writePlayTimeMs(RUN_PLAY_TIME_KEY, 0, storage)
}

// With only one tracked run the average would just repeat the longest time.
export function formatAverageRunTime({ runCount, totalMs }: RunStats): string {
  return runCount < 2 ? '—' : formatPlayTime(totalMs / runCount)
}

// Compact human-readable duration: "45s", "12m 5s", "1h 2m", "1d 3h".
// Smaller units drop off once the two largest units pin the duration down.
export function formatPlayTime(ms: number): string {
  const totalSeconds = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m ${seconds}s`
  return `${seconds}s`
}
