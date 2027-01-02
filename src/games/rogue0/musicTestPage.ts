// Standalone logic for the public, unlisted `/music-test.html` page.
// Plain DOM, no React. Reuses the game's sample loader (`musicInstruments.ts`)
// for the 16 bundled instruments and adds a synthesized pipe organ that needs
// no sample files. On-screen piano keyboard (C3..C6, MIDI 48..84).
//
// Note length = how long the key is held. On press we remember the start time;
// on release we trigger the note with `duration` equal to the hold length.

import { loadInstruments, playNote, ensureInstrumentLoaded, stopAllInstruments, startNote, type MusicInstrument, type NoteHandle } from './musicInstruments.ts';
import { musicProvider, resetMusicComposer, setMusicState, type MusicNoteEvent } from './musicComposer.ts';
import type { MusicCue } from './musicState.ts';
import { WRAITH_PIXELS, WRAITH_PALETTE } from './monsters/wraithTexture.ts';
import { DEADLY_FROG_PIXELS, DEADLY_FROG_PALETTE } from './monsters/deadlyFrogTexture.ts';
import { FLY_PIXELS, FLY_PALETTE, FLY_POSITIONS } from './monsters/flySwarmTexture.ts';
import { FIRE_ELEMENTAL_PIXELS, FIRE_ELEMENTAL_PALETTE } from './monsters/fireElementalTexture.ts';
import { FIRE_POTION_THROWER_PIXELS, FIRE_POTION_THROWER_PALETTE } from './monsters/firePotionThrowerTexture.ts';
import { ICE_ELEMENTAL_PIXELS, ICE_ELEMENTAL_PALETTE } from './monsters/iceElementalTexture.ts';
import { LIGHTNING_ELEMENTAL_PIXELS, LIGHTNING_ELEMENTAL_PALETTE } from './monsters/lightningElementalTexture.ts';
import { BOSS_PIXELS, BOSS_PALETTE } from './monsters/bossTexture.ts';
import { CHEST_ROWS, CHEST_PALETTE } from './chestTextures.ts';
import goblinImg from './assets/monsters/goblin.png';
import skeletonImg from './assets/monsters/skeleton.png';
import ghoulImg from './assets/monsters/ghoul.png';
import bruteImg from './assets/monsters/brute.png';
import cultistImg from './assets/monsters/cultist.png';
import quloptshImg from './assets/monsters/quloptsh.png';

const ORGAN = '__organ_synth__';

const INSTRUMENTS: { value: string; label: string }[] = [
  { value: ORGAN, label: 'Organ (synthesized, no samples)' },
  { value: 'bassoon', label: 'Bassoon' },
  { value: 'clarinet', label: 'Clarinet' },
  { value: 'flute', label: 'Flute' },
  { value: 'french_horn', label: 'French horn' },
  { value: 'glockenspiel', label: 'Glockenspiel' },
  { value: 'marimba', label: 'Marimba' },
  { value: 'oboe', label: 'Oboe' },
  { value: 'piccolo', label: 'Piccolo' },
  { value: 'pizzicato_strings', label: 'Pizzicato strings' },
  { value: 'string_ensemble_1', label: 'String ensemble' },
  { value: 'timpani', label: 'Timpani' },
  { value: 'tremolo_strings', label: 'Tremolo strings' },
  { value: 'trombone', label: 'Trombone' },
  { value: 'trumpet', label: 'Trumpet' },
  { value: 'tuba', label: 'Tuba' },
  { value: 'xylophone', label: 'Xylophone' },
];

// Same flat-name table the sample loader decodes (C3..C6, MIDI 48..84).
const PITCHES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const MIDI_MIN = 48; // C3
const MIDI_MAX = 84; // C6
const NOTE_NAMES: string[] = [];
for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
  NOTE_NAMES.push(`${PITCHES[midi % 12]}${Math.floor(midi / 12) - 1}`);
}

// Simple drawbar-style organ: summed sine partials with a sustained envelope.
const ORGAN_PARTIALS: { ratio: number; level: number }[] = [
  { ratio: 1, level: 1.0 },
  { ratio: 2, level: 0.5 },
  { ratio: 3, level: 0.32 },
  { ratio: 4, level: 0.24 },
  { ratio: 5, level: 0.15 },
  { ratio: 6, level: 0.16 },
  { ratio: 8, level: 0.1 },
];
const ORGAN_PARTIAL_SUM = ORGAN_PARTIALS.reduce((sum, p) => sum + p.level, 0);

// Piano keyboard geometry.
const WHITE_W = 40;
const BLACK_W = 26;
const WHITE_PITCHES = new Set([0, 2, 4, 5, 7, 9, 11]); // C D E F G A B
function isWhite(midi: number): boolean {
  return WHITE_PITCHES.has(midi % 12);
}

// Page output level. The page has no reverb bus like the game's `audio.ts`,
// and `musicComposer` note gains are ~0.2-0.4, so 0.3 master was inaudibly quiet.
const MASTER_GAIN = 1.0;

// Fixed note gain (no user gain control). Notes sound while a key is held.
const KEY_GAIN = 0.75;
const held = new Set<number>(); // midi keys currently down
const activeNotes = new Map<number, NoteHandle>(); // midi -> per-note stop handle

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let samplesLoaded = false;
let selectedNote = 60; // C4

async function ensureAudio(): Promise<void> {
  if (!ctx || !master) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(ctx.destination);
  }
  await ctx.resume();
}

async function ensureSamplesLoaded(): Promise<void> {
  await ensureAudio();
  if (!samplesLoaded) {
    await loadInstruments(ctx as AudioContext, master as GainNode);
    samplesLoaded = true;
  }
}

function organNoteOn(midi: number, gain: number): NoteHandle {
  if (!ctx || !master) return { stop: () => undefined };
  const audio = ctx;
  const out = master;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const now = audio.currentTime + 0.02;
  const attack = 0.01;
  const release = 0.08;

  const noteGain = audio.createGain();
  noteGain.gain.setValueAtTime(0, now);
  noteGain.gain.linearRampToValueAtTime(gain, now + attack);
  noteGain.connect(out);

  const oscs: OscillatorNode[] = [];
  for (const { ratio, level } of ORGAN_PARTIALS) {
    const osc = audio.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    const partialGain = audio.createGain();
    partialGain.gain.value = level / ORGAN_PARTIAL_SUM;
    osc.connect(partialGain);
    partialGain.connect(noteGain);
    osc.start(now);
    oscs.push(osc);
  }

  let stopped = false;
  return {
    stop: (at?: number) => {
      if (stopped) return;
      stopped = true;
      const t = at ?? audio.currentTime;
      try {
        noteGain.gain.cancelScheduledValues(t);
        noteGain.gain.setValueAtTime(noteGain.gain.value, t);
        noteGain.gain.linearRampToValueAtTime(0, t + release);
        for (const osc of oscs) osc.stop(t + release + 0.02);
      } catch { /* already stopped */ }
    },
  };
}

function mustGet<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function setStatus(message: string): void {
  mustGet<HTMLDivElement>('status').textContent = message;
}

function noteName(midi: number): string {
  return NOTE_NAMES[midi - MIDI_MIN] ?? String(midi);
}

async function noteOn(midi: number): Promise<void> {
  const instrument = mustGet<HTMLSelectElement>('instrument').value;
  held.add(midi);
  await ensureAudio();
  try {
    let handle: NoteHandle | undefined;
    if (instrument === ORGAN) {
      handle = organNoteOn(midi, KEY_GAIN);
      setStatus(`Organ: ${noteName(midi)}, holding…`);
    } else {
      setStatus('Loading instrument…');
      await ensureSamplesLoaded();
      handle = await startNote(instrument as MusicInstrument, midi, (ctx as AudioContext).currentTime + 0.01, { gain: KEY_GAIN, loop: true });
      setStatus(`Holding ${instrument}: ${noteName(midi)}…`);
    }
    if (!handle) return;
    if (!held.has(midi)) { handle.stop(); return; } // released before load finished
    activeNotes.set(midi, handle);
  } catch (error) {
    setStatus(`ERROR: ${(error as Error)?.message ?? String(error)}`);
  }
}

function noteOff(midi: number): void {
  held.delete(midi);
  const handle = activeNotes.get(midi);
  if (handle) {
    activeNotes.delete(midi);
    handle.stop((ctx?.currentTime ?? 0) + 0.01);
  }
}

function buildKeyboard(): void {
  const keyboard = mustGet<HTMLDivElement>('keyboard');

  // Position white keys in a row; black keys absolutely over the gaps.
  const whiteIndex = new Map<number, number>(); // midi -> white-key index
  let whites = 0;
  for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
    if (isWhite(midi)) whiteIndex.set(midi, whites++);
  }
  keyboard.style.width = `${whites * WHITE_W}px`;

  for (let midi = MIDI_MIN; midi <= MIDI_MAX; midi++) {
    const key = document.createElement('button');
    key.type = 'button';
    key.dataset.midi = String(midi);
    key.setAttribute('aria-label', `${noteName(midi)} (MIDI ${midi})`);
    key.title = `${noteName(midi)} · MIDI ${midi}`;

    const label = document.createElement('span');
    label.className = 'key-label';

    if (isWhite(midi)) {
      key.className = 'key white';
      label.textContent = noteName(midi); // label white keys with note name
    } else {
      key.className = 'key black';
      // Black key sits between its lower white key and the next one.
      const idx = whiteIndex.get(midi - 1) ?? 0;
      key.style.left = `${(idx + 1) * WHITE_W - BLACK_W / 2}px`;
      key.style.width = `${BLACK_W}px`;
    }

    key.appendChild(label);

    key.addEventListener('pointerdown', (event: PointerEvent) => {
      event.preventDefault();
      if (held.has(midi)) return; // already down
      // Capture so `pointerup` is delivered to this key even if the finger
      // slides off, and so mobile browsers don't cancel the hold / fire
      // synthetic mouse events after release.
      try { key.setPointerCapture(event.pointerId); } catch { /* noop */ }
      selectedNote = midi;
      syncSelected();
      key.classList.add('active');
      void noteOn(midi);
    });

    const release = (event?: PointerEvent) => {
      if (!held.has(midi)) return; // not held
      key.classList.remove('active');
      if (event) {
        try { key.releasePointerCapture(event.pointerId); } catch { /* noop */ }
      }
      noteOff(midi);
    };
    key.addEventListener('pointerup', release);
    key.addEventListener('pointercancel', release);
    key.addEventListener('lostpointercapture', () => release());

    keyboard.appendChild(key);
  }
  syncSelected();
}

function syncSelected(): void {
  const keyboard = mustGet<HTMLDivElement>('keyboard');
  keyboard.querySelectorAll('.key').forEach((el) => {
    const k = el as HTMLElement;
    k.classList.toggle('selected', Number(k.dataset.midi) === selectedNote);
  });
}

function populateInstruments(): void {
  const instrumentSel = mustGet<HTMLSelectElement>('instrument');
  for (const { value, label } of INSTRUMENTS) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    instrumentSel.appendChild(opt);
  }
}


// Monster leitmotif player. Only cued monsters have motifs (see MUSIC.md);
// the Writhing Maw forces boss intensity. Reuses the real `musicComposer`.
const MONSTERS: { label: string; cue: MusicCue }[] = [
  { label: 'Goblin', cue: 'goblin' },
  { label: 'Skeleton', cue: 'skeleton' },
  { label: 'Ghoul', cue: 'ghoul' },
  { label: 'Brute', cue: 'brute' },
  { label: 'Cultist', cue: 'cultist' },
  { label: 'Wraith', cue: 'wraith' },
  { label: 'Quloptsh', cue: 'quloptsh' },
  { label: 'Mimic', cue: 'mimic' },
  { label: 'Deadly Frog', cue: 'deadlyFrog' },
  { label: 'Swarm of Flies', cue: 'swarmOfFlies' },
  { label: 'Fire Elemental', cue: 'fireElemental' },
  { label: 'Fire Potion Thrower', cue: 'firePotionThrower' },
  { label: 'Ice Elemental', cue: 'iceElemental' },
  { label: 'Lightning Elemental', cue: 'lightningElemental' },
  { label: 'The Writhing Maw', cue: 'boss' },
];

// ---- Per-monster art ------------------------------------------------------
// Six cued monsters ship real PNG sprites; the rest use Rogue0's generated
// 16x16 pixel art (`*_PIXELS` + `*_PALETTE`) or the disguised-chest art for
// Mimic, rendered to a small canvas. Matches in-game `textureKey` sources.
type PixelArt = {
  pixels: readonly string[];
  palette: Record<string, number>;
  width?: number;
  height?: number;
  positions?: readonly (readonly [number, number])[];
};
type MonsterArt = { image: string } | PixelArt;

const MONSTER_ART: Partial<Record<MusicCue, MonsterArt>> = {
  goblin: { image: goblinImg },
  skeleton: { image: skeletonImg },
  ghoul: { image: ghoulImg },
  brute: { image: bruteImg },
  cultist: { image: cultistImg },
  quloptsh: { image: quloptshImg },
  wraith: { pixels: WRAITH_PIXELS, palette: WRAITH_PALETTE },
  mimic: { pixels: CHEST_ROWS, palette: CHEST_PALETTE, width: 32, height: 32 }, // disguised as a chest in-game
  deadlyFrog: { pixels: DEADLY_FROG_PIXELS, palette: DEADLY_FROG_PALETTE },
  swarmOfFlies: { pixels: FLY_PIXELS, palette: FLY_PALETTE, width: 16, height: 16, positions: FLY_POSITIONS },
  fireElemental: { pixels: FIRE_ELEMENTAL_PIXELS, palette: FIRE_ELEMENTAL_PALETTE },
  firePotionThrower: { pixels: FIRE_POTION_THROWER_PIXELS, palette: FIRE_POTION_THROWER_PALETTE },
  iceElemental: { pixels: ICE_ELEMENTAL_PIXELS, palette: ICE_ELEMENTAL_PALETTE },
  lightningElemental: { pixels: LIGHTNING_ELEMENTAL_PIXELS, palette: LIGHTNING_ELEMENTAL_PALETTE },
  boss: { pixels: BOSS_PIXELS, palette: BOSS_PALETTE },
};

function hexColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function paintPixels(canvas: HTMLCanvasElement, art: PixelArt): void {
  const width = art.width ?? 16;
  const height = art.height ?? 16;
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, width, height);
  const stamp = (ox: number, oy: number) => {
    art.pixels.forEach((row, y) => {
      [...row].forEach((px, x) => {
        const color = art.palette[px];
        if (color === undefined) return;
        g.fillStyle = hexColor(color);
        g.fillRect(ox + x, oy + y, 1, 1);
      });
    });
  };
  if (art.positions) {
    for (const [ox, oy] of art.positions) stamp(ox, oy);
  } else {
    stamp(0, 0);
  }
}

function renderMonsterArt(cue: MusicCue): HTMLElement {
  const art = MONSTER_ART[cue];
  if (art && 'image' in art) {
    const img = document.createElement('img');
    img.className = 'monster-art';
    img.src = art.image;
    img.alt = '';
    img.width = 24;
    img.height = 24;
    return img;
  }
  const canvas = document.createElement('canvas');
  canvas.className = 'monster-art';
  if (art) paintPixels(canvas, art);
  return canvas;
}

const MONSTER_BARS = 4; // one full i-VI-III-VII chord cycle

let selectedCue: MusicCue = MONSTERS[0].cue;

function populateMonsters(): void {
  const list = mustGet<HTMLDivElement>('monsterList');
  list.innerHTML = '';
  for (const { label, cue } of MONSTERS) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'monster-choice';
    choice.setAttribute('role', 'option');
    choice.dataset.cue = cue;
    choice.appendChild(renderMonsterArt(cue));
    const name = document.createElement('span');
    name.className = 'monster-name';
    name.textContent = label;
    choice.appendChild(name);
    choice.addEventListener('click', () => {
      selectedCue = cue;
      syncSelectedMonster();
    });
    list.appendChild(choice);
  }
  syncSelectedMonster();
}

function syncSelectedMonster(): void {
  const list = mustGet<HTMLDivElement>('monsterList');
  list.querySelectorAll<HTMLElement>('.monster-choice').forEach((el) => {
    const on = el.dataset.cue === selectedCue;
    el.classList.toggle('selected', on);
    el.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

function monsterLabel(cue: MusicCue): string {
  return MONSTERS.find((m) => m.cue === cue)?.label ?? cue;
}

async function playMonster(): Promise<void> {
  const cue = selectedCue;
  const button = mustGet<HTMLButtonElement>('playMonster');
  button.disabled = true;
  try {
    await ensureAudio();
    await ensureSamplesLoaded();
    resetMusicComposer();
    const boss = cue === 'boss';
    setMusicState({
      intensity: boss ? 'boss' : 'combat',
      cues: [{ cue, level: 1, visible: true }],
    });
    const start = (ctx as AudioContext).currentTime + 0.05;
    // Generate 4 bars (=16 eighth-note steps/bar x 4); `musicProvider` caps at 64.
    const generated = musicProvider(start, start + 1_000_000);
    // "Without basic music line": drop the string-ensemble bed + low string
    // pedal (`strings` layer, instrument `string_ensemble_1`); keep the
    // monster's own motif (and percussion, if any).
    const withoutBasicLine = mustGet<HTMLInputElement>('motifOnly').checked;
    const events = withoutBasicLine
      ? generated.filter((e) => e.instrument !== 'string_ensemble_1')
      : generated;
    const instruments = [...new Set(events.map((e) => e.instrument))];
    await Promise.all(instruments.map((i) => ensureInstrumentLoaded(i)));

    renderMonsterNotes(events, start);
    startMonsterPointer(); // highlight current note row + piano key as it plays

    for (const e of events) {
      playNote(e.instrument, e.note, e.time, { duration: e.duration, gain: e.gain });
    }
    const totalMs = events.reduce((end, e) => Math.max(end, (e.time + e.duration - start) * 1000), 0);
    monsterTimeout = window.setTimeout(stopMonsterPointer, totalMs + 150);
    setStatus(`Playing ${monsterLabel(cue)} motif — ${events.length} notes, ${MONSTER_BARS} bars…`);
  } catch (error) {
    setStatus(`ERROR: ${(error as Error)?.message ?? String(error)}`);
  } finally {
    button.disabled = false;
  }
}

// ---- Monster note list + current-note pointer -----------------------------

let monsterRaf = 0;
let monsterTimeout = 0;

function noteNameMidi(midi: number): string {
  return noteName(midi);
}

function renderMonsterNotes(events: MusicNoteEvent[], start: number): void {
  const container = mustGet<HTMLDivElement>('monsterNotes');
  container.innerHTML = '';
  const sorted = [...events].sort((a, b) => a.time - b.time || a.instrument.localeCompare(b.instrument));
  sorted.forEach((e, i) => {
    const row = document.createElement('div');
    row.className = 'note-row';
    row.dataset.row = String(i);
    row.dataset.time = String(e.time);
    row.dataset.dur = String(e.duration);
    row.dataset.midi = String(e.note);
    const rel = e.time - start;
    row.innerHTML =
      `<span class="nr-time">${rel.toFixed(2)}s</span>` +
      `<span class="nr-note">${noteNameMidi(e.note)}</span>` +
      `<span class="nr-instr">${e.instrument}</span>` +
      `<span class="nr-dur">${e.duration.toFixed(2)}s</span>`;
    container.appendChild(row);
  });
}

function startMonsterPointer(): void {
  stopMonsterPointer();
  const tick = () => {
    const now = ctx ? ctx.currentTime : 0;
    updateMonsterPointer(now);
    monsterRaf = window.requestAnimationFrame(tick);
  };
  monsterRaf = window.requestAnimationFrame(tick);
}

function stopMonsterPointer(): void {
  if (monsterRaf) window.cancelAnimationFrame(monsterRaf);
  monsterRaf = 0;
  clearMonsterPointer();
}

function updateMonsterPointer(now: number): void {
  const container = mustGet<HTMLDivElement>('monsterNotes');
  const keyboard = mustGet<HTMLDivElement>('keyboard');
  keyboard.querySelectorAll('.key.current').forEach((k) => k.classList.remove('current'));
  let currentRow: HTMLElement | null = null;
  container.querySelectorAll<HTMLElement>('.note-row').forEach((row) => {
    const t = Number(row.dataset.time);
    const d = Number(row.dataset.dur);
    const active = now >= t && now < t + d;
    row.classList.toggle('current', active);
    if (active) {
      currentRow = row;
      const midi = Number(row.dataset.midi);
      keyboard.querySelector<HTMLElement>(`.key[data-midi="${midi}"]`)?.classList.add('current');
    }
  });
  (currentRow as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
}

function clearMonsterPointer(): void {
  document.querySelectorAll('.note-row.current').forEach((r) => r.classList.remove('current'));
  document.querySelectorAll('.key.current').forEach((k) => k.classList.remove('current'));
}

populateInstruments();
populateMonsters();
buildKeyboard();
mustGet<HTMLButtonElement>('playMonster').addEventListener('click', () => { void playMonster(); });
mustGet<HTMLButtonElement>('stopMonster').addEventListener('click', stopMonster);


// Stop everything on the page: silence samples + halt the current-note pointer.
function stopMonster(): void {
  stopAllInstruments(); // also clears `musicInstruments` ctx/destination + players
  samplesLoaded = false; // re-preload core instruments on next Play
  if (monsterTimeout) window.clearTimeout(monsterTimeout);
  monsterTimeout = 0;
  // Silence any held piano notes (samples + synthesized organ).
  for (const [, handle] of activeNotes) { try { handle.stop(0); } catch { /* noop */ } }
  activeNotes.clear();
  held.clear();
  document.querySelectorAll('.key.active').forEach((k) => k.classList.remove('active'));
  stopMonsterPointer();
  setStatus('Stopped.');
}
