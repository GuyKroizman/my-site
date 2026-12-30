// Procedural and sampled sound effects using the Web Audio API,
// plus a music engine that plays real instrument samples sequenced in code.

// The .ts extension is required by the node test loader; the repo already
// uses it for imports from other audio-consuming modules.
import { loadInstruments, playNote, stopAllInstruments } from './musicInstruments.ts';
import { musicProvider, resetMusicComposer, setMusicState } from './musicComposer.ts';
import type { MusicNoteEvent } from './musicComposer.ts';
import type { MusicState } from './musicState.ts';
import { CUE_RATE, renderLayers, soundCues, type SoundCue } from './soundCues.ts';
import type { EquipSoundKind } from './inventory.ts';

export type { MusicNoteEvent } from './musicComposer.ts';
export type { EquipSoundKind } from './inventory.ts';

let ctx: AudioContext | null = null;
let muted = false;
// Applied at scheduling time so adjusting the next preview doesn't change a
// previous sound's tail. Music has its own bus. The game defaults to unity.
let sfxVolume = 1;
export function setSfxVolume(value: number): void {
  sfxVolume = Math.max(0, Math.min(1.5, value));
}
// True only while setAudioSuspended(true) has suspended ctx because the page
// was hidden. Distinct from a browser/autoplay suspension: getCtx() must not
// undo it, and only setAudioSuspended(false) resumes it.
let suspendedForHiddenPage = false;
let hiddenSuspendPromise: Promise<void> | undefined;

export function setMuted(m: boolean): void {
  muted = m;
}

export function getMuted(): boolean {
  return muted;
}

export function toggleMuted(): boolean {
  muted = !muted;
  return muted;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended' && !suspendedForHiddenPage) {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function unlockAudio(): void {
  getCtx();
}

/**
 * Suspend/resume the shared AudioContext while the page is hidden.
 *
 * Phaser pauses its game loop on a tab switch, but this WebAudio engine (and
 * its interval scheduler) is independent of that loop, and browsers keep a
 * running context audible in a background tab. Suspending freezes
 * `currentTime`, so already-scheduled notes neither play nor pile up (the
 * scheduler simply re-offers the same lookahead window), and the instrument
 * samples and music bus stay loaded — resuming is instant, unlike
 * stopMusic(), which throws the samples away and would need a full reload.
 * No-ops when there is no context yet, repeated, or unbalanced, so a stray
 * "visible" event never overrides a browser autoplay suspension.
 */
export function setAudioSuspended(suspended: boolean): void {
  if (suspended) {
    if (!ctx || suspendedForHiddenPage) return;
    suspendedForHiddenPage = true;
    const pending = ctx.suspend().catch(() => {
      if (hiddenSuspendPromise === pending) {
        suspendedForHiddenPage = false;
        hiddenSuspendPromise = undefined;
      }
    });
    hiddenSuspendPromise = pending;
    return;
  }
  if (!suspendedForHiddenPage) return;
  suspendedForHiddenPage = false;
  // Chain after a still-pending suspend, or a fast hidden→visible switch
  // could check the state while it is still 'running' and never resume.
  const pending = hiddenSuspendPromise;
  hiddenSuspendPromise = undefined;
  void Promise.resolve(pending)
    .then(() => {
      if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
        return ctx.resume();
      }
      return undefined;
    })
    .catch(() => {});
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'square',
  volume = 0.1,
  delay = 0,
  slideTo?: number
): void {
  const c = getCtx();
  if (!c || muted || !sfxVolume) return;

  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + duration);
  }

  gain.gain.setValueAtTime(volume * sfxVolume, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.03);
}

function noise(duration: number, volume = 0.1, delay = 0): void {
  const c = getCtx();
  if (!c || muted || !sfxVolume) return;

  const t0 = c.currentTime + delay;
  const length = Math.max(1, Math.floor(c.sampleRate * duration));
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const src = c.createBufferSource();
  src.buffer = buffer;
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume * sfxVolume, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

  src.connect(gain);
  gain.connect(c.destination);
  src.start(t0);
}

export const sfx = {
  hit(): void {
    tone(200, 0.08, 'square', 0.07, 0, 80);
    noise(0.06, 0.09);
  },
  surpriseHit(): void {
    tone(880, 0.07, 'square', 0.06, 0, 220);
    tone(220, 0.12, 'sawtooth', 0.09, 0.04, 60);
    noise(0.1, 0.1, 0.03);
  },
  hurt(): void {
    tone(150, 0.16, 'sawtooth', 0.11, 0, 65);
    noise(0.1, 0.08);
  },
  // Armour turned the blow: a short metallic clink with no pain under it.
  deflect(): void {
    tone(1046, 0.04, 'square', 0.05, 0, 1568);
    tone(1568, 0.05, 'square', 0.035, 0.02);
    noise(0.03, 0.04);
  },
  death(): void {
    tone(320, 0.28, 'square', 0.1, 0, 55);
    noise(0.18, 0.08);
  },
  playerDeath(): void {
    tone(220, 0.35, 'sawtooth', 0.12, 0, 45);
    tone(140, 0.45, 'square', 0.08, 0.08, 30);
    noise(0.3, 0.12);
  },
  revive(): void {
    tone(392, 0.1, 'sine', 0.08);
    tone(523, 0.12, 'sine', 0.08, 0.08);
    tone(659, 0.16, 'sine', 0.09, 0.16);
    tone(784, 0.22, 'triangle', 0.07, 0.24);
  },
  pickup(): void {
    tone(880, 0.06, 'square', 0.07);
    tone(1318, 0.08, 'square', 0.06, 0.06);
  },
  potion(): void {
    tone(380, 0.14, 'sine', 0.12, 0, 720);
  },
  step(): void {
    noise(0.04, 0.035);
  },
  stairs(): void {
    tone(620, 0.3, 'square', 0.09, 0, 130);
  },
  victory(): void {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.09, i * 0.12));
  },
  gameover(): void {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.2, 'square', 0.09, i * 0.16));
  },
  // Equipping sounds by kind (see EquipSoundKind in inventory.ts): steel for
  // a sword, a heavy clank for armor, a magical chime for a ring or artifact.
  // A cursed item overrides the kind sound with the binding sting below.
  equip(kind: EquipSoundKind = 'weapon', cursed = false): void {
    if (cursed) {
      // A dissonant downward sting as the curse binds, not the normal sound.
      tone(220, 0.3, 'sawtooth', 0.065, 0, 55);
      tone(311, 0.24, 'square', 0.045, 0, 78);
      tone(110, 0.18, 'sine', 0.08, 0.12, 55);
      return;
    }
    switch (kind) {
      case 'armor':
        // A low thud with a descending metallic clank as the plates settle.
        tone(160, 0.1, 'square', 0.07, 0, 80);
        noise(0.06, 0.05);
        tone(659, 0.05, 'square', 0.04, 0.03, 440);
        tone(988, 0.06, 'triangle', 0.03, 0.09);
        break;
      case 'magic':
        // Bell-like sine chimes climbing over a soft rising shimmer.
        tone(880, 0.16, 'triangle', 0.035, 0, 1760);
        tone(1318, 0.12, 'sine', 0.05, 0.02);
        tone(1760, 0.14, 'sine', 0.045, 0.09);
        tone(2349, 0.2, 'sine', 0.04, 0.16);
        break;
      case 'weapon':
      default:
        // Steel drawn: a noise swish under a rising metallic shing.
        noise(0.12, 0.055);
        tone(1175, 0.1, 'triangle', 0.05, 0.02, 2093);
        tone(2637, 0.07, 'square', 0.028, 0.1);
        tone(1760, 0.05, 'square', 0.02, 0.15);
        break;
    }
  },
  // Two wands burn together: a crackle, the two wands sliding into each other
  // on opposite pitch glides, then a bright chime as the merged wand appears.
  // The chime lands after the ~280ms slide, matching the merge animation.
  wandFusion(): void {
    noise(0.26, 0.09);
    tone(240, 0.3, 'sawtooth', 0.045, 0, 140);
    tone(392, 0.26, 'square', 0.05, 0, 523);
    tone(523, 0.26, 'square', 0.05, 0, 349);
    tone(784, 0.09, 'square', 0.065, 0.28);
    tone(1046, 0.12, 'square', 0.055, 0.3);
    tone(1318, 0.16, 'sine', 0.045, 0.33);
  },
  levelUp(): void {
    [440, 554, 659, 880].forEach((f, i) => tone(f, 0.12, 'square', 0.09, i * 0.09));
  },
  // --- Wand Factory gate, distiller, stairs accident and Dwij (plan §8) ---
  gateRise(height = 0): void {
    const step = Math.max(0, Math.min(5, Math.floor(height)));
    const pitch = 1 + step * 0.07;
    tone(110 * pitch, 0.18, 'square', 0.09, 0, 55 * pitch);
    noise(0.12, 0.08);
    tone(392 * pitch, 0.05, 'square', 0.04, 0.05);
    tone(294 * pitch, 0.05, 'square', 0.035, 0.11);
  },
  gateSink(): void {
    tone(85, 0.14, 'sawtooth', 0.055, 0, 45);
    noise(0.08, 0.045);
  },
  gateLock(): void {
    tone(90, 0.25, 'square', 0.1, 0, 40);
    noise(0.2, 0.12);
    [0.08, 0.17, 0.26].forEach((delay) => tone(660, 0.05, 'square', 0.05, delay));
    tone(523, 0.2, 'sine', 0.055, 0.24, 784);
  },
  gateThud(): void {
    tone(140, 0.09, 'square', 0.07, 0, 70);
    noise(0.05, 0.055);
  },
  gatePing(): void {
    tone(1568, 0.08, 'square', 0.045);
    tone(2093, 0.05, 'square', 0.035, 0.03);
    noise(0.03, 0.025);
  },
  distillerDrip(): void {
    tone(880, 0.09, 'sine', 0.04, 0, 320);
  },
  flaskReady(): void {
    tone(1568, 0.05, 'sine', 0.055);
    tone(2093, 0.08, 'sine', 0.045, 0.05);
    noise(0.03, 0.025);
  },
  steamSigh(): void {
    noise(0.5, 0.04);
    tone(240, 0.4, 'sawtooth', 0.022, 0, 80);
  },
  stairsCrash(): void {
    tone(1200, 0.12, 'square', 0.065, 0, 300);
    noise(0.35, 0.15);
    tone(900, 0.18, 'square', 0.055, 0.08, 200);
    noise(0.25, 0.09, 0.12);
    tone(180, 0.3, 'sawtooth', 0.065, 0.05, 60);
  },
  stoneGrind(): void {
    tone(55, 0.5, 'sawtooth', 0.065, 0, 38);
    noise(0.45, 0.045, 0.05);
  },
  stoneBump(): void {
    tone(110, 0.08, 'square', 0.055, 0, 60);
    noise(0.04, 0.035);
  },
  glyphSizzle(): void {
    noise(0.16, 0.065);
    tone(2400, 0.12, 'square', 0.022, 0, 1600);
  },
  dialogPop(): void {
    tone(700, 0.05, 'sine', 0.045);
  },
  dialogTick(): void {
    tone(1200, 0.03, 'sine', 0.028);
  },
  wakeStone(): void {
    noise(0.2, 0.11);
    tone(300, 0.25, 'sawtooth', 0.065, 0, 70);
    [784, 1046, 1318].forEach((freq, i) => tone(freq, 0.12, 'sine', 0.05, 0.1 + i * 0.07));
  },
  departUp(): void {
    tone(392, 0.12, 'sine', 0.055, 0, 523);
    tone(659, 0.18, 'sine', 0.045, 0.1, 880);
  },
  // Spending a talent point is a small, bright sparkle climbing a scale,
  // deliberately lighter than the level-up fanfare it is often heard beside.
  talent(): void {
    tone(523, 0.08, 'square', 0.05, 0, 784);
    tone(784, 0.1, 'triangle', 0.08, 0.06);
    tone(1175, 0.16, 'sine', 0.07, 0.12);
    tone(1568, 0.2, 'sine', 0.045, 0.18);
  },
};

// ---------------------------------------------------------------------------
// Sample-based SFX (real audio files, preloaded so they play instantly)
// ---------------------------------------------------------------------------

// Decoded clips keyed by the same string an entity carries (e.g.
// "skeleton-death"). Separate from the procedural `sfx` above so a monster can
// opt into a recorded sound while everything else stays synthetic.
const sfxBuffers = new Map<string, AudioBuffer>();
const sfxBufferLoads = new Map<string, Promise<void>>();

function loadOneSfxBuffer(key: string, url: string, c: AudioContext): Promise<void> {
  if (sfxBuffers.has(key)) return Promise.resolve();
  const inflight = sfxBufferLoads.get(key);
  if (inflight) return inflight;
  const task = fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to fetch SFX "${key}" (${response.status}).`);
      return response.arrayBuffer();
    })
    .then((data) => c.decodeAudioData(data))
    .then((buffer) => {
      sfxBuffers.set(key, buffer);
    })
    .finally(() => sfxBufferLoads.delete(key));
  sfxBufferLoads.set(key, task);
  return task;
}

/**
 * Preload and decode a set of clips into memory. `entries` maps a clip key to
 * its URL (a Vite content-hashed asset). Resolves once every clip is ready to
 * play; a failure rejects so the caller can surface it, while already-decoded
 * clips stay available.
 */
export function loadSfxBuffers(entries: Record<string, string>): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('SFX loading requires a browser.'));
  }
  const c = getCtx();
  if (!c) return Promise.reject(new Error('Audio is not available in this browser.'));
  const tasks = Object.entries(entries).map(([key, url]) => loadOneSfxBuffer(key, url, c));
  return Promise.all(tasks).then(() => undefined);
}

/**
 * Play a preloaded clip. Returns true when playback was started, false when
 * it could not be (no context, muted, or the clip is not loaded yet) so the
 * caller can fall back to a procedural sound instead of staying silent.
 */
// Recorded clips are normalized to full scale, so the default gain is kept
// below 1. The skeleton death clip was tuned down to 0.64 (80% of the
// original 0.8) after playtesting it as too loud next to the procedural SFX.
export function playSfxBuffer(key: string, volume = 0.64, delay = 0, rate = 1): boolean {
  const c = getCtx();
  if (!c || muted) return false;
  const buffer = sfxBuffers.get(key);
  if (!buffer) return false;
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = c.createGain();
  // The flask's sharp opening pop needs less gain than the skeleton's rattle.
  const clipVolume = key === 'flask-burst' ? volume * 0.65 : volume;
  gain.gain.setValueAtTime(clipVolume * sfxVolume, c.currentTime + delay);
  source.connect(gain);
  gain.connect(c.destination);
  source.start(c.currentTime + delay);
  return true;
}

// Rotate through subtle tuning variations without consuming gameplay randomness.
export const cueRates = [1, .956, 1.035, .982, 1.057] as const;
const nextVariation = new Map<SoundCue, number>();
export function playCue(id: SoundCue, options: { variation?: number; procedural?: boolean } = {}): void {
  if (muted) return;
  const c = getCtx();
  if (!c) return;
  // A late fetch can replace the fallback even after the first play.
  const key = !options.procedural && sfxBuffers.has(id) ? id : `cue:${id}`;
  if (!sfxBuffers.has(key)) {
    const cue = soundCues[id];
    const data = renderLayers(cue.layers, cue.peak);
    const buffer = c.createBuffer(1, data.length, CUE_RATE);
    buffer.copyToChannel(data, 0);
    sfxBuffers.set(key, buffer);
  }
  // Keep the interface predictable even when the user taps rapidly.
  const index = options.variation ?? (id === 'uiClick' ? 0 : nextVariation.get(id) ?? 0);
  nextVariation.set(id, (index + 1) % cueRates.length);
  playSfxBuffer(key, id === 'grassStep' ? 0.35 : 1, 0, cueRates[index]);
}

// ---------------------------------------------------------------------------
// Music engine
// ---------------------------------------------------------------------------

type MusicBus = {
  input: GainNode;
  master: GainNode;
  reverb: ConvolverNode;
  wet: GainNode;
};

const MUSIC_LOOKAHEAD = 0.12; // seconds
const MUSIC_TICK_MS = 25;

let musicBus: MusicBus | undefined;
let musicVolume = 0.55;
let musicMuted = false;
let musicDucked = false;
let musicStart: Promise<void> | undefined;
let schedulerTimer: number | undefined;
let noteProvider: ((from: number, to: number) => MusicNoteEvent[]) | undefined;

// A decaying noise impulse response gives the samples a concert-hall tail.
// This is room reverb, not instrument synthesis.
function makeImpulse(c: AudioContext): AudioBuffer {
  const length = Math.floor(c.sampleRate * 1.6);
  const buffer = c.createBuffer(2, length, c.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3);
    }
  }
  return buffer;
}

function createMusicBus(c: AudioContext): MusicBus {
  const input = c.createGain();
  const master = c.createGain();
  const reverb = c.createConvolver();
  const wet = c.createGain();
  reverb.buffer = makeImpulse(c);
  wet.gain.value = 0.22;
  input.connect(master); // dry signal
  input.connect(reverb);
  reverb.connect(wet);
  wet.connect(master);
  master.connect(c.destination);
  return { input, master, reverb, wet };
}

function applyMusicGain(): void {
  if (!musicBus || !ctx) return;
  const target = musicMuted ? 0 : musicVolume * (musicDucked ? 0.5 : 1);
  musicBus.master.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
}

function schedulerTick(): void {
  if (!ctx || !noteProvider) return;
  const from = ctx.currentTime;
  for (const event of noteProvider(from, from + MUSIC_LOOKAHEAD)) {
    playNote(event.instrument, event.note, event.time, {
      duration: event.duration,
      gain: event.gain,
    });
  }
}

function startScheduler(): void {
  if (schedulerTimer !== undefined) return;
  schedulerTick();
  schedulerTimer = window.setInterval(schedulerTick, MUSIC_TICK_MS);
}

function stopScheduler(): void {
  if (schedulerTimer !== undefined) {
    window.clearInterval(schedulerTimer);
    schedulerTimer = undefined;
  }
}

/** Override the note provider (used by dev spikes and tests). */
export function setMusicNoteProvider(
  provider: ((from: number, to: number) => MusicNoteEvent[]) | undefined
): void {
  noteProvider = provider;
}

/** Feed the current game state to the composer and keep the scheduler supplied. */
export function updateMusic(state: MusicState): void {
  setMusicState(state);
  if (!noteProvider) noteProvider = musicProvider;
}

/** Lazy-start music. A load failure calls `onError` and resolves — never silent. */
export function startMusic(onError?: (message: string) => void): Promise<void> {
  if (musicStart) return musicStart;
  const c = getCtx();
  if (!c) {
    onError?.('Audio is not available in this browser.');
    return Promise.resolve();
  }
  musicStart = (async () => {
    try {
      musicBus = createMusicBus(c);
      applyMusicGain();
      await loadInstruments(c, musicBus.input);
      startScheduler();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      stopMusic();
      onError?.(`Music could not be loaded: ${message}`);
    }
  })();
  return musicStart;
}

/** Stop every note and tear down the bus. Safe to call more than once. */
export function stopMusic(): void {
  stopScheduler();
  noteProvider = undefined;
  resetMusicComposer();
  stopAllInstruments();
  if (musicBus && ctx) {
    musicBus.master.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.input.disconnect();
    musicBus.reverb.disconnect();
    musicBus.wet.disconnect();
    musicBus.master.disconnect();
  }
  musicBus = undefined;
  musicStart = undefined;
  musicDucked = false;
  // A new run starts through getCtx(), which resumes a suspended context;
  // don't leave a stale hidden-page suspension armed to fire on it.
  suspendedForHiddenPage = false;
  hiddenSuspendPromise = undefined;
}

/** Lower the music (not the SFX) while a modal is open. */
export function setMusicDucked(ducked: boolean): void {
  if (musicDucked === ducked) return;
  musicDucked = ducked;
  applyMusicGain();
}

export function setMusicMuted(m: boolean): void {
  musicMuted = m;
  applyMusicGain();
}

export function setMusicVolume(volume: number): void {
  musicVolume = Math.max(0, Math.min(1, volume));
  applyMusicGain();
}
