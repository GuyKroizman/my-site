import { Link } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Game } from 'phaser'
import * as Phaser from 'phaser'
import { createRogue0Config } from '../games/rogue0/config'
import { UI } from '../games/rogue0/ui'
import { cancelAutoWalk } from '../games/rogue0/heroNavigation'
import { isMapGesture } from '../games/rogue0/tapGuard'
import {
  createGameContext,
  type EndResult,
  type GameContext,
} from '../games/rogue0/context'
import {
  playCue,
  setAudioSuspended,
  setMusicMuted,
  setMusicVolume,
  startMusic,
  stopMusic,
  toggleMuted,
  unlockAudio,
} from '../games/rogue0/audio'
import { readRunSave, clearRunSave, PREVIOUS_SAVE_KEY, type RunSave } from '../games/rogue0/saveStorage'
import {
  formatAverageRunTime,
  formatPlayTime,
  includeRun,
  readRunPlayTimeMs,
  readRunStats,
  readTotalPlayTimeMs,
  resetRunPlayTimeMs,
  writePlayTimes,
  writeRunStats,
} from '../games/rogue0/playTime'
import { DEFAULT_HERO_CLASS } from '../games/rogue0/classes'
import { isLocalViteDev } from '../utils/runtime'
import { isTouchFirstDevice } from '../games/rogue0/uiLabels'
import ScenarioSetupPanel from '../components/rogue0/ScenarioSetupPanel'
import NightScene from '../components/rogue0/NightScene'
import gameOverArt from '../games/rogue0/assets/scenes/game-over.png'
import { readScenarioDraft, writeScenarioDraft, type Scenario } from '../games/rogue0/scenario'

// Native clicks cover keyboard and touch as well as mouse activation. Capture
// before menu handlers stop propagation, but never respond to the game canvas.
function soundButtonClick({ target }: { target: EventTarget }) {
  if (target instanceof Element && target.closest('button:enabled:not([data-sfx-toggle]), a.rogue0-btn')) {
    playCue('uiClick')
  }
}

// Module scope on purpose: the dev-only scenario panel is gated on this, and a
// per-render value would make every effect that reads it a fresh dependency.
const DEV_TOOLS = isLocalViteDev()

const MUSIC_MUTED_KEY = 'rogue0_musicMuted'
const MUSIC_VOLUME_KEY = 'rogue0_musicVolume'
const DEFAULT_MUSIC_VOLUME = 0.55

function readMusicPrefs(): { muted: boolean; volume: number } {
  try {
    const muted = localStorage.getItem(MUSIC_MUTED_KEY) === 'true'
    const raw = localStorage.getItem(MUSIC_VOLUME_KEY)
    const parsed = raw === null ? DEFAULT_MUSIC_VOLUME : Number(raw)
    return {
      muted,
      volume: Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : DEFAULT_MUSIC_VOLUME,
    }
  } catch {
    return { muted: false, volume: DEFAULT_MUSIC_VOLUME }
  }
}

function writeMusicPrefs(muted: boolean, volume: number): void {
  try {
    localStorage.setItem(MUSIC_MUTED_KEY, String(muted))
    localStorage.setItem(MUSIC_VOLUME_KEY, String(volume))
  } catch {
    // Storage may be blocked; the settings still apply for this session.
  }
}

const HELP_PAGES = [
  {
    title: 'Basics',
    body: `• Move with the Arrow keys or HJKL. Diagonals: Home (↖), Page Up (↗), End (↙), Page Down (↘) — or u (↖), i (↗), n (↙), m (↘). Click/tap a destination to walk the shortest available route.\n• Walk into an enemy to attack it (melee).\n• Space waits one turn.\n• Press b to open your backpack.\n• Press the magnifying-glass button or x, then tap/click a tile to inspect it. Tap the button again instead to search nearby (or press s).`,
    touchBody: `• Tap a destination to walk the shortest available route.\n• Walk into an enemy to attack it (melee).\n• Tap the wait button to rest one turn.\n• Tap the backpack button to open your backpack.\n• Tap the magnifying-glass button, then tap a tile to inspect it. Tap the button again instead to search nearby.`,
  },
  {
    title: 'Combat',
    body: `• Melee: walk into an enemy.\n• Ranged: equip a bow or wand, then click/tap an enemy.\n• Damage types: physical, fire, ice, shock, poison, magic.\n• Armor reduces physical damage; resistances reduce typed damage.\n• Surprise attacks (unseen) always hit and can cause bleeding.\n• Status effects: burning, poisoned, bleeding, frozen, stunned, weakened, crippled.\n• Wand of Blast pushes enemies up to 5 tiles, plus 1 tile per upgrade level; adjacent shots recoil you by the same distance. Wall impacts stun for 3 actions. Grounded enemies pushed into chasms die, leaving loot on the floor below.\n• Regeneration and status effects follow elapsed game time; frozen skips one action, then you can act once before being frozen again.\n• Movement and attacks have separate speeds. Haste speeds up walking only.\n• Heavy weapons take longer to swing, giving enemies more time to act.\n• Time pauses while you choose an action; inspection and opening the backpack are free.`,
  },
  {
    title: 'The Evil Affliction',
    body: `• You carry a mysterious evil affliction for the whole run. Suppression — how well your special antidote is holding it in check — falls by 0.25 per world-time unit (1 point every 4 normal moves). The affliction itself is never cured.\n• Normal (30–100 Suppression): regain 1 HP every 3 world-time units, up to maximum health.\n• Active (above 0, below 30): natural healing stops, but the affliction does not damage you yet. Passive talent/class healing still works while suppression remains.\n• Critical (0 Suppression): lose 1 HP per world-time unit until you drink an antidote. Passive healing does not work while Critical; potions and magical healing still do.\n• Warrior Second Wind: no healing. +1 damage per rank per 5 hero levels while the affliction is Active, double while Critical.\n• Drink Antidotes to restore Suppression. Reach 30 Suppression to resume natural healing. Healing happens over time, not on entering a floor.`,
  },
  {
    title: 'Items & Equipment',
    body: `• Slots: weapon, armor, two rings, artifact — plus a 20-slot backpack. The backpack's Sort button groups items by type, then by their displayed name; sorting is free and never reveals an unidentified item.\n• Unidentified items show as ?potion, ?scroll, etc. Use them to learn what they are (or use a Scroll of Identify).\n• The game menu's Potions & scrolls page lists every potion and scroll in the dungeon: identified kinds by their real name, the rest only by their unknown appearance name.\n• Cursed items cannot be unequipped until a Scroll of Remove Curse lifts one chosen item's curse. Choose blind: a Scroll spent on an uncursed item is wasted.\n• Scrolls of Upgrade raise an item's level.\n• Wands have limited charges and slowly recharge (1 charge per 40 turns) while carried — a Scroll of Recharging refills them at once and keeps them recharging fast for 100 turns.\n• Rings grant passive bonuses.
• Gold is spent at the store on floor 6. Sell unused backpack items there; sold items are gone for good.`,
  },
  {
    title: 'Talents',
    body: `• Every class has a talent tree with three branches. Each branch has three tiers; put a rank in a parent to unlock the next tier.\n• You gain one talent point per level from level 2. Open the character panel and press Talents, or press T, to spend them. The game is paused while the tree is open.\n• Each talent has two ranks. Your innate class passive is unchanged — the Warrior's Blood Fury still gives +2 damage while below half health.`,
    touchBody: `• Every class has a talent tree with three branches. Each branch has three tiers; put a rank in a parent to unlock the next tier.\n• You gain one talent point per level from level 2. Open the character panel and tap Talents to spend them. The game is paused while the tree is open.\n• Each talent has two ranks. Your innate class passive is unchanged — the Warrior's Blood Fury still gives +2 damage while below half health.`,
  },
  {
    title: 'Terrain',
    body: `• Doors open when you walk into them (monsters open them too).\n• Traps are hidden until you step on them.\n• Revealed traps are easy to avoid: auto-walk routes around them, but tapping one or walking into it on purpose still triggers it.\n• Grass burns; water douses fire; stepping into a chasm asks for confirmation, then drops you a floor and deals damage (fatal on the last floor).\n• Stepping on a trap reveals and triggers it.`,
  },
  {
    title: 'Progress',
    body: `• Use > (or .) to descend and < (or ,) to ascend. On mobile, tap the stairs while standing on them.\n• Visited floors keep their map, exploration, terrain changes, monsters and loot during your run. Inactive floors pause.\n• On floor 0, walk into the scientist to get your dagger. Escape at the bottom floor.\n• Monsters drop gold and grant XP.\n• Floor 6 holds a store portal: move into the strange door to open it, then move into it again to shop. Time is paused inside.\n• Leveling up raises max HP and attack.\n• Dying ends the run — plan antidotes, health, and positioning.`,
    touchBody: `• Tap the stairs while standing on them to descend; tap the upward stairs to ascend.\n• Visited floors keep their map, exploration, terrain changes, monsters and loot during your run. Inactive floors pause.\n• On floor 0, tap the scientist to get your dagger. Escape at the bottom floor.\n• Monsters drop gold and grant XP.\n• Floor 6 holds a store portal: move into the strange door to open it, then move into it again to shop. Time is paused inside.\n• Leveling up raises max HP and attack.\n• Dying ends the run — plan antidotes, health, and positioning.`,
  },
] as const

function HelpModal({
  page,
  onClose,
  onPrev,
  onNext,
}: {
  page: number
  onClose: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const p = HELP_PAGES[page]
  const body = isTouchFirstDevice() && 'touchBody' in p ? p.touchBody : p.body
  return (
    <div className="rogue0-help-overlay" onClick={onClose}>
      <div className="rogue0-help-modal" onClick={(e) => e.stopPropagation()}>
        <div className="rogue0-help-head">
          <span className="rogue0-help-title">{p.title}</span>
          <button className="rogue0-help-close" onClick={onClose} aria-label="Close help">
            ✕
          </button>
        </div>
        <div className="rogue0-help-body">{body}</div>
        <div className="rogue0-help-nav">
          <button className="rogue0-help-btn" onClick={onPrev} disabled={page === 0}>
            ← Prev
          </button>
          <span className="rogue0-help-pages">
            {page + 1} / {HELP_PAGES.length}
          </span>
          <button
            className="rogue0-help-btn"
            onClick={onNext}
            disabled={page === HELP_PAGES.length - 1}
          >
            Next →
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Rogue0() {
  const phaserRef = useRef<Game | null>(null)
  const contextRef = useRef<GameContext | null>(null)
  const [heroClass, setHeroClass] = useState<string | null>(null)
  const [scenarioOpen, setScenarioOpen] = useState(false)
  const [saveInfo, setSaveInfo] = useState(readRunSave)
  const [choosingNew, setChoosingNew] = useState(false)
  const [saveStatus, setSaveStatus] = useState('Progress is saved automatically on this browser.')
  const pendingSave = useRef<RunSave | undefined>(undefined)
  const pendingHeroNumber = useRef(1)
  // Phase 17 dev tooling: an authored start state for the next scene boot.
  const pendingScenario = useRef<Scenario | undefined>(undefined)
  const [result, setResult] = useState<EndResult | null>(null)
  // True while the frozen death view is on screen (hero dead, Phaser scene
  // still alive for review). The end screen only replaces it on dismissal.
  const [runOver, setRunOver] = useState(false)
  const [inspectMode, setInspectMode] = useState(false)
  const inspectModeRef = useRef(inspectMode)
  useEffect(() => {
    inspectModeRef.current = inspectMode
  }, [inspectMode])
  const [muted, setMuted] = useState(false)
  const [musicMuted, setMusicMutedState] = useState(() => readMusicPrefs().muted)
  const [musicVolume, setMusicVolumeState] = useState(() => readMusicPrefs().volume)
  const [musicError, setMusicError] = useState<string | null>(null)
  const [fatalError, setFatalError] = useState<string | null>(null)
  const [reportCopied, setReportCopied] = useState(false)
  const fatalReported = useRef(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [helpPage, setHelpPage] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [cutsceneActive, setCutsceneActive] = useState(false)
  const [storeOpen, setStoreOpen] = useState(false)
  const [talentTreeOpen, setTalentTreeOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  // Play-time counters: refs stay authoritative in-session (even if storage
  // is blocked); state only mirrors the total for the menu screen. The
  // current segment is the stretch since the last flush while a run is on
  // screen and the tab is visible — hidden-tab time does not count.
  const totalPlayTimeRef = useRef(readTotalPlayTimeMs())
  const [totalPlayTimeMs, setTotalPlayTimeMs] = useState(totalPlayTimeRef.current)
  const [runStats, setRunStats] = useState(readRunStats)
  useEffect(() => { writeRunStats(runStats) }, [runStats])
  const statsWithSave = () => saveInfo.save
    ? includeRun(runStats, readRunPlayTimeMs(), saveInfo.save.floor)
    : runStats
  const runPlayTimeRef = useRef(0)
  const playSegmentStartRef = useRef<number | null>(null)
  const flushPlayTime = useCallback((): number => {
    const startedAt = playSegmentStartRef.current
    if (startedAt === null) return runPlayTimeRef.current
    const now = performance.now()
    playSegmentStartRef.current = now
    const deltaMs = Math.max(0, Math.floor(now - startedAt))
    runPlayTimeRef.current += deltaMs
    totalPlayTimeRef.current += deltaMs
    writePlayTimes(totalPlayTimeRef.current, runPlayTimeRef.current)
    setTotalPlayTimeMs(totalPlayTimeRef.current)
    return runPlayTimeRef.current
  }, [])

  // Capture phase, so it runs before Phaser's canvas handlers. Canvas taps
  // are left to Phaser (map taps and HUD objects decide stop vs. walk
  // there); a tap on the DOM game menu, which never reaches the canvas,
  // simply stops the hero. Pan/pinch releases are camera gestures, not
  // clicks, and are left alone.
  const cancelAutoWalkOnPointerUp = (event: ReactPointerEvent) => {
    if (event.target instanceof HTMLElement && event.target.tagName === 'CANVAS') return
    const context = contextRef.current
    if (context && !isMapGesture(context)) cancelAutoWalk(context.player)
  }

  // A music load failure is fatal to the run: show the message on the start
  // screen instead of quietly playing nothing.
  const handleMusicError = useCallback((message: string) => {
    stopMusic()
    setMusicError(message)
    setMenuOpen(false)
    setHeroClass(null)
  }, [])

  const beginMusic = useCallback(() => {
    setMusicError(null)
    void startMusic(handleMusicError)
  }, [handleMusicError])

  useEffect(() => {
    setMusicMuted(musicMuted)
    setMusicVolume(musicVolume)
    writeMusicPrefs(musicMuted, musicVolume)
  }, [musicMuted, musicVolume])

  // Phaser pauses its game loop when the tab is hidden, but Rogue0's WebAudio
  // music engine is independent of that loop and would keep playing (audibly,
  // on mobile) in a background tab. Suspend the context while hidden instead
  // of stopping the music: returning to the tab resumes the same notes
  // without reloading the instrument samples. Deliberately keyed to
  // visibilitychange rather than window blur/focus, which fire spuriously
  // (DevTools, browser chrome) and are unreliable on mobile browsers.
  useEffect(() => {
    const onVisibilityChange = () => {
      setAudioSuspended(document.visibilityState === 'hidden')
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  // Count wall-clock time only while a run is actually on screen (not on the
  // menu or end screens) and the tab is visible. Flush every few seconds and
  // on hide/pagehide so closing the tab mid-run loses almost nothing; a
  // continued run resumes its stored run time, a new run starts from the
  // zero written by startGame. Keyed on `result` too, so time
  // spent reading the end screen is not counted as play time.
  const inGame = !!heroClass && !result && !runOver
  useEffect(() => {
    if (!inGame) return
    runPlayTimeRef.current = readRunPlayTimeMs()
    playSegmentStartRef.current = document.visibilityState === 'visible' ? performance.now() : null
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPlayTime()
        playSegmentStartRef.current = null
      } else if (playSegmentStartRef.current === null) {
        playSegmentStartRef.current = performance.now()
      }
    }
    const onPageHide = () => {
      flushPlayTime()
      playSegmentStartRef.current = null
    }
    const interval = window.setInterval(flushPlayTime, 5000)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', onPageHide)
      flushPlayTime()
      playSegmentStartRef.current = null
    }
  }, [inGame, flushPlayTime])

  useEffect(() => {
    if (!menuOpen) return

    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // Keep menu navigation from also triggering the game's keyboard controls.
      event.stopPropagation()
      if (event.key === 'Escape') {
        event.preventDefault()
        setMenuOpen(false)
        // Drop focus: a focused button would re-open the menu on the next Space,
        // which the game also uses to wait a turn.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [menuOpen])

  useEffect(() => {
    if (!heroClass) return

    const context = createGameContext()
    context.heroClass = heroClass
    context.heroNumber = pendingHeroNumber.current
    context.savedRun = pendingSave.current
    // Local dev only: the scenario panel is the sole writer of this field.
    context.scenario = DEV_TOOLS ? pendingScenario.current : undefined
    context.onSaveStatus = setSaveStatus
    context.onCutsceneChange = (active) => {
      if (active) setMenuOpen(false)
      setCutsceneActive(active)
    }
    context.onMusicError = handleMusicError
    context.onLoadError = () => {
      pendingSave.current = undefined
      setSaveInfo({ error: 'This saved run could not be loaded. Start a new game to replace it.' })
      setRunOver(false)
      setHeroClass(null)
    }
    context.onDepthReached = (floor) => {
      setRunStats(stats => floor > stats.deepestFloor ? { ...stats, deepestFloor: floor } : stats)
    }
    // The scene deletes the save at death, before the player dismisses the
    // review screen. Record it now, even if they close the tab from there.
    let finalTimeMs: number | undefined
    const finishRun = () => {
      if (finalTimeMs !== undefined) return finalTimeMs
      const ms = flushPlayTime()
      finalTimeMs = ms
      playSegmentStartRef.current = null
      const floor = context.floor
      setRunStats(stats => includeRun(stats, ms, floor))
      resetRunPlayTimeMs()
      runPlayTimeRef.current = 0
      return ms
    }
    // Death view: the Phaser scene stays alive (frozen corpse, review modals,
    // banner Continue). Stop the music/clock and hide the DOM menu; the
    // usual onEnd below still ends the run when the player dismisses it.
    context.onGameOverChange = (over) => {
      if (!over) return
      finishRun()
      stopMusic()
      setMenuOpen(false)
      setRunOver(true)
    }
    context.inspectMode = inspectModeRef.current
    context.onEnd = (r) => {
      const playTimeMs = finishRun()
      stopMusic()
      phaserRef.current?.destroy(true)
      phaserRef.current = null
      setHelpOpen(false)
      setMenuOpen(false)
      setRunOver(false)
      setSaveInfo(readRunSave())
      setResult({ ...r, playTimeMs })
    }
    context.onInspectModeChange = (mode) => setInspectMode(mode)
    // The store is its own scene/UI; hide the dungeon DOM menu over it.
    context.onStoreOpenChange = (open) => setStoreOpen(open)
    // The talent tree is a fullscreen Phaser scene; hide the DOM menu over it.
    context.onTalentTreeOpenChange = (open) => setTalentTreeOpen(open)
    contextRef.current = context

    let cancelled = false
    // Canvas text must be measured after the web fonts load, not with the
    // fallback font (setText with an unchanged string does not repaint it).
    const start = async () => {
      await Promise.all([
        document.fonts.load('10px "Press Start 2P"'),
        document.fonts.load('16px "VT323"'),
      ]).catch(() => undefined)
      if (cancelled) return
      const config = createRogue0Config(context)
      const game = new Phaser.Game({
        ...config,
        scale: {
          mode: Phaser.Scale.RESIZE,
        },
      })
      phaserRef.current = game
      game.scene.add('ui-scene', new UI(context), true)
    }
    void start()

    return () => {
      cancelled = true
      context.onCutsceneChange = undefined
      setCutsceneActive(false)
      context.saveNow?.()
      stopMusic()
      phaserRef.current?.destroy(true)
      phaserRef.current = null
      contextRef.current = null
    }
  }, [heroClass, handleMusicError, flushPlayTime])

  // Fail loud instead of freezing silently. Any uncaught error or rejected
  // promise while the game is running is surfaced in a visible overlay, the
  // game loop is stopped, and the raw save is copied to a separate recovery
  // key first so the evidence survives the next autosave.
  useEffect(() => {
    if (!heroClass) return
    fatalReported.current = false
    setFatalError(null)
    setReportCopied(false)
    const report = (message: string, stack?: string) => {
      if (fatalReported.current) return
      fatalReported.current = true
      try {
        const raw = localStorage.getItem('rogue0.run.v2')
        const previous = localStorage.getItem(PREVIOUS_SAVE_KEY)
        if (raw || previous) {
          const payload: Record<string, string> = {
            at: new Date().toISOString(), message, stack: stack ?? '',
          }
          if (raw) payload.save = raw
          if (previous) payload.previous = previous
          localStorage.setItem('rogue0.crash-save.v1', JSON.stringify(payload))
        }
      } catch {
        // Storage may be blocked; the overlay still surfaces the error.
      }
      console.error('Rogue0 error', message, stack ?? '')
      phaserRef.current?.loop.stop()
      setFatalError(message)
    }
    const onError = (event: ErrorEvent) => report(event.message, event.error?.stack)
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      report(reason instanceof Error ? reason.message : String(reason),
        reason instanceof Error ? reason.stack : undefined)
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [heroClass])

  const startGame = (scenario?: Scenario) => {
    unlockAudio()
    beginMusic()
    pendingSave.current = undefined
    pendingScenario.current = scenario
    if (scenario) writeScenarioDraft(scenario)
    const previousRuns = statsWithSave()
    pendingHeroNumber.current = previousRuns.runCount + 1
    setRunStats(previousRuns)
    if (!clearRunSave()) setSaveStatus('Browser storage is blocked; this run may not be saved.')
    resetRunPlayTimeMs()
    setSaveInfo({})
    setChoosingNew(false)
    setInspectMode(false)
    setRunOver(false)
    setScenarioOpen(false)
    setHeroClass(scenario?.hero?.class ?? DEFAULT_HERO_CLASS)
  }

  const continueGame = () => {
    pendingScenario.current = undefined
    const current = readRunSave()
    setSaveInfo(current)
    if (!current.save) return
    unlockAudio()
    beginMusic()
    pendingSave.current = current.save
    setInspectMode(false)
    setRunOver(false)
    setHeroClass(current.save.heroClass)
  }

  const toggleMute = () => {
    const off = toggleMuted()
    setMuted(off)
    if (!off) playCue('uiClick')
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.()
      return
    }
    const el = document.documentElement
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => undefined)
    }
  }

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  // Copy the crash evidence (or, failing that, the live save) so a player can
  // hand it over without touching DevTools.
  const copyCrashReport = () => {
    let raw: string
    try {
      raw = localStorage.getItem('rogue0.crash-save.v1') ?? localStorage.getItem('rogue0.run.v2') ?? ''
    } catch {
      raw = ''
    }
    if (!navigator.clipboard) {
      setReportCopied(false)
      return
    }
    navigator.clipboard.writeText(raw).then(
      () => setReportCopied(true),
      () => setReportCopied(false)
    )
  }

  // Leaving the dungeon (game menu → ← back) returns to Rogue0's own start
  // screen, not the site home. Flush the run first so the start screen already
  // lists this run as Continue-able.
  const backToGameMenu = () => {
    contextRef.current?.saveNow?.()
    setMenuOpen(false)
    setRunOver(false)
    setSaveInfo(readRunSave())
    setInspectMode(false)
    setHeroClass(null)
  }

  const openHelp = () => {
    cancelAutoWalk(contextRef.current?.player)
    if (contextRef.current) contextRef.current.helpOpen = true
    setHelpPage(0)
    setHelpOpen(true)
  }

  const helpModal = helpOpen ? (
    <HelpModal
      page={helpPage}
      onClose={() => {
        if (contextRef.current) contextRef.current.helpOpen = false
        setHelpOpen(false)
      }}
      onPrev={() => setHelpPage((p) => Math.max(0, p - 1))}
      onNext={() => setHelpPage((p) => Math.min(HELP_PAGES.length - 1, p + 1))}
    />
  ) : null

  if (result) {
    return (
      <div className={`rogue0-shell${result.victory ? '' : ' rogue0-death-shell'}`} onClickCapture={soundButtonClick}>
        {!result.victory && (
          <img className="rogue0-death-art" src={gameOverArt}
            alt="An undead dog looks directly at you as it drags the fallen hero by the shoulder through the dungeon." />
        )}
        <div className="rogue0-panel">
          <h1 className={`rogue0-title ${result.victory ? 'rogue0-win' : 'rogue0-lose'}`}>
            {result.victory ? 'You escaped!' : 'You died'}
          </h1>
          <p className="rogue0-subtitle">
            {result.victory
              ? 'The dungeon is behind you. Legendary.'
              : 'The dungeon claims another adventurer.'}
          </p>
          <div className="rogue0-stats">
            <span className="rogue0-stat">
              <span className="rogue0-stat-label">Floor</span>
              <span className="rogue0-stat-value">{result.floor}</span>
            </span>
            <span className="rogue0-stat">
              <span className="rogue0-stat-label">Kills</span>
              <span className="rogue0-stat-value">{result.kills}</span>
            </span>
            <span className="rogue0-stat">
              <span className="rogue0-stat-label">Play time</span>
              <span className="rogue0-stat-value">{formatPlayTime(result.playTimeMs ?? readRunPlayTimeMs())}</span>
            </span>
          </div>
          <div className="rogue0-actions">
            <button
              className="rogue0-btn"
              onClick={() => {
                setResult(null)
                setHeroClass(null)
              }}
            >
              Play again
            </button>
            <Link to="/" className="rogue0-btn">
              Home
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!heroClass) {
    if (scenarioOpen && DEV_TOOLS) {
      return (
        <div className="rogue0-shell" onClickCapture={soundButtonClick}>
          <ScenarioSetupPanel
            initial={readScenarioDraft()}
            maxFloor={25}
            onStart={startGame}
            onCancel={() => setScenarioOpen(false)}
          />
        </div>
      )
    }
    const stats = statsWithSave()
    return (
      <div className="rogue0-shell rogue0-intro-shell" onClickCapture={soundButtonClick}>
        <NightScene />
        <div className="rogue0-panel rogue0-intro">
          <h1 className="rogue0-title">Rogue0</h1>
          <p className="rogue0-subtitle">{saveInfo.save && !choosingNew ? 'Your adventure awaits' : 'New Game'}</p>
          {saveInfo.error && <p className="rogue0-foot" role="alert">{saveInfo.error}</p>}
          {musicError && <p className="rogue0-foot" role="alert">{musicError}</p>}
          {saveInfo.save && !choosingNew && (
            <div className="rogue0-actions">
              <button className="rogue0-btn rogue0-btn-primary" onClick={continueGame}>
                <span className="rogue0-btn-name">Continue</span>
                <span className="rogue0-btn-desc">Floor {saveInfo.save.floor}</span>
              </button>
              <button className="rogue0-btn" onClick={() => setChoosingNew(true)}>New Game</button>
            </div>
          )}
          {saveInfo.save && choosingNew && (
            <p className="rogue0-foot">Starting a new game replaces your saved run.{' '}
              <button className="rogue0-link-btn" onClick={() => setChoosingNew(false)}>Cancel</button>
            </p>
          )}
          <button className="rogue0-link-btn" onClick={openHelp}>Help</button>
          {DEV_TOOLS && (
            <button className="rogue0-link-btn" onClick={() => setScenarioOpen(true)}>
              Scenario (dev)
            </button>
          )}

          {(!saveInfo.save || choosingNew) && (
            <div className="rogue0-actions">
              <button className="rogue0-btn rogue0-btn-primary" onClick={() => startGame()}>
                <span className="rogue0-btn-name">Start</span>
                <span className="rogue0-btn-desc">enter the dungeon</span>
              </button>
            </div>
          )}

          <dl className="rogue0-run-stats">
            <dt>Total played time</dt><dd>{formatPlayTime(totalPlayTimeMs)}</dd>
            <dt>Runs tracked</dt><dd>{stats.runCount}</dd>
            <dt>Longest run time</dt><dd>{stats.runCount ? formatPlayTime(stats.longestMs) : '—'}</dd>
            <dt>Average run time</dt><dd>{formatAverageRunTime(stats)}</dd>
            <dt>Deepest level reached</dt><dd>{stats.runCount || stats.deepestFloor ? `Floor ${stats.deepestFloor}` : '—'}</dd>
          </dl>

          <p className="rogue0-foot">
            <Link to="/">← back to home</Link>
          </p>
        </div>
        {helpModal}
      </div>
    )
  }

  return (
    <div className="rogue0-game" onClickCapture={soundButtonClick}>
      <div className="rogue0-game-stage" onPointerUpCapture={cancelAutoWalkOnPointerUp}>
        <div id="phaser"></div>
        {!cutsceneActive && /could not be saved|storage.*blocked/i.test(saveStatus) && (
          <p className="rogue0-save-warning" role="alert">{saveStatus}</p>
        )}
        {fatalError && (
          <div className="rogue0-fatal-overlay" role="alert">
            <div className="rogue0-fatal-card">
              <h2>Something went wrong</h2>
              <p>{fatalError}</p>
              <p className="rogue0-fatal-note">Your run was copied to a recovery slot so it isn&apos;t lost.</p>
              <div className="rogue0-fatal-actions">
                <button className="rogue0-btn" onClick={copyCrashReport}>
                  {reportCopied ? 'Report copied ✓' : 'Copy error report'}
                </button>
                <button
                  className="rogue0-btn rogue0-btn-primary"
                  onClick={() => window.location.reload()}
                >
                  Reload
                </button>
              </div>
            </div>
          </div>
        )}
        {!cutsceneActive && !storeOpen && !talentTreeOpen && !runOver && <div
          className="rogue0-game-menu"
          ref={menuRef}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
          }}
        >
          <button
            ref={menuButtonRef}
            className="rogue0-game-btn rogue0-menu-toggle"
            aria-label="Game menu"
            aria-expanded={menuOpen}
            aria-controls="rogue0-game-controls"
            onKeyDown={(event) => {
              // Space belongs to the game (wait a turn). Enter still opens the
              // menu for keyboard users.
              if (event.key === ' ') event.preventDefault()
            }}
            onClick={(event) => {
              const next = !menuOpen
              setMenuOpen(next)
              // Only a deliberate keyboard activation keeps focus on the toggle;
              // after a pointer click Space must go back to waiting a turn.
              if (!next && event.detail > 0) event.currentTarget.blur()
            }}
          >
            <span className="rogue0-menu-icon" aria-hidden="true"><span /><span /><span /></span>
          </button>
          {menuOpen && (
            <div
              id="rogue0-game-controls"
              className="rogue0-game-actions"
              onClick={(event) => {
                setMenuOpen(false)
                // Restore focus only for keyboard users; otherwise Space would
                // re-open the menu instead of waiting a turn.
                if (event.detail === 0) menuButtonRef.current?.focus()
              }}
            >
              <button className="rogue0-game-btn" onClick={openHelp}>Help</button>
              <button
                className="rogue0-game-btn"
                onClick={() => contextRef.current?.onOpenKnowledge?.()}
              >
                Potions &amp; scrolls
              </button>
              <button
                className="rogue0-game-btn"
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? 'Exit FS' : 'Fullscreen'}
              </button>
              <button
                className={`rogue0-game-btn ${muted ? 'off' : ''}`}
                data-sfx-toggle
                onClick={toggleMute}
                aria-pressed={muted}
              >
                {muted ? 'Sound: OFF' : 'Sound: ON'}
              </button>
              {/* Keep slider/button clicks from closing the menu they live in. */}
              <div
                className="rogue0-music-controls"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  className={`rogue0-game-btn ${musicMuted ? 'off' : ''}`}
                  onClick={() => setMusicMutedState((m) => !m)}
                  aria-pressed={musicMuted}
                >
                  {musicMuted ? 'Music: OFF' : 'Music: ON'}
                </button>
                <label className="rogue0-music-volume">
                  <span>Vol</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={musicVolume}
                    onChange={(event) => setMusicVolumeState(Number(event.target.value))}
                    aria-label="Music volume"
                  />
                </label>
              </div>
              <button className="rogue0-game-btn" onClick={backToGameMenu}>
                ← back
              </button>
            </div>
          )}
        </div>}
      </div>

      {helpModal}
    </div>
  )
}
