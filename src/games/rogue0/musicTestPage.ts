// Standalone logic for the public, unlisted `/music-test.html` page.
// Plain DOM, no React. Reuses the game's sample loader (`musicInstruments.ts`)
// for the 16 bundled instruments and adds a synthesized pipe organ that needs
// no sample files. On-screen piano keyboard (C3..C6, MIDI 48..84).
//
// Note length = how long the key is held. On press we remember the start time;
// on release we trigger the note with `duration` equal to the hold length.

import { loadInstruments, playNote, ensureInstrumentLoaded, type MusicInstrument } from './musicInstruments.ts';
import { musicProvider, resetMusicComposer, setMusicState, type MusicNoteEvent } from './musicComposer.ts';
import type { MusicCue } from './musicState.ts';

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

// Note length tied to key hold.
const MIN_DURATION = 0.02;
const DEFAULT_DURATION = 0.8; // for the "Play selected note" button
const holds = new Map<number, number>(); // midi -> press timestamp (ms)

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let samplesLoaded = false;
let selectedNote = 60; // C4

async function ensureAudio(): Promise<void> {
  if (!ctx || !master) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.3;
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

function playOrgan(midi: number, duration: number, gain: number): void {
  if (!ctx || !master) return;
  const audio = ctx;
  const out = master;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const now = audio.currentTime + 0.02;
  const attack = 0.01;
  const release = 0.08;
  const stopTime = now + Math.max(MIN_DURATION, duration);

  const noteGain = audio.createGain();
  noteGain.gain.setValueAtTime(0, now);
  noteGain.gain.linearRampToValueAtTime(gain, now + attack);
  noteGain.gain.setValueAtTime(gain, Math.max(now + attack, stopTime - release));
  noteGain.gain.linearRampToValueAtTime(0, stopTime + release);
  noteGain.connect(out);

  for (const { ratio, level } of ORGAN_PARTIALS) {
    const osc = audio.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    const partialGain = audio.createGain();
    partialGain.gain.value = level / ORGAN_PARTIAL_SUM;
    osc.connect(partialGain);
    partialGain.connect(noteGain);
    osc.start(now);
    osc.stop(stopTime + release + 0.02);
  }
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

function currentGain(): number {
  return Math.min(1, Math.max(0, Number(mustGet<HTMLInputElement>('gain').value)));
}

async function play(midi: number, duration: number): Promise<void> {
  const instrument = mustGet<HTMLSelectElement>('instrument').value;
  const length = Math.max(MIN_DURATION, duration);
  const gain = currentGain();

  await ensureAudio();
  try {
    if (instrument === ORGAN) {
      playOrgan(midi, length, gain);
      setStatus(`Organ: ${noteName(midi)}, ${length.toFixed(2)}s, gain ${gain}`);
    } else {
      setStatus('Loading instrument…');
      await ensureSamplesLoaded();
      playNote(instrument as MusicInstrument, midi, (ctx as AudioContext).currentTime + 0.03, { duration: length, gain });
      setStatus(`Played ${instrument}: ${noteName(midi)}, ${length.toFixed(2)}s, gain ${gain}`);
    }
  } catch (error) {
    setStatus(`ERROR: ${(error as Error)?.message ?? String(error)}`);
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

    key.addEventListener('mousedown', (event) => {
      event.preventDefault();
      holds.set(midi, performance.now());
      selectedNote = midi;
      syncSelected();
      key.classList.add('active');
    });

    const release = () => {
      const start = holds.get(midi);
      if (start === undefined) return; // not held
      holds.delete(midi);
      key.classList.remove('active');
      const heldSeconds = (performance.now() - start) / 1000;
      void play(midi, heldSeconds);
    };
    key.addEventListener('mouseup', release);
    key.addEventListener('mouseleave', release);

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

const MONSTER_BARS = 4; // one full i-VI-III-VII chord cycle

function populateMonsters(): void {
  const sel = mustGet<HTMLSelectElement>('monster');
  for (const { label, cue } of MONSTERS) {
    const opt = document.createElement('option');
    opt.value = cue;
    opt.textContent = label;
    sel.appendChild(opt);
  }
}

function monsterLabel(cue: MusicCue): string {
  return MONSTERS.find((m) => m.cue === cue)?.label ?? cue;
}

async function playMonster(): Promise<void> {
  const cue = mustGet<HTMLSelectElement>('monster').value as MusicCue;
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
    const events = musicProvider(start, start + 1_000_000);
    const instruments = [...new Set(events.map((e) => e.instrument))];
    await Promise.all(instruments.map((i) => ensureInstrumentLoaded(i)));

    renderMonsterNotes(events, start);
    startMonsterPointer(); // highlight current note row + piano key as it plays

    for (const e of events) {
      playNote(e.instrument, e.note, e.time, { duration: e.duration, gain: e.gain });
    }
    const totalMs = events.reduce((end, e) => Math.max(end, (e.time + e.duration - start) * 1000), 0);
    window.setTimeout(stopMonsterPointer, totalMs + 150);
    setStatus(`Playing ${monsterLabel(cue)} motif — ${events.length} notes, ${MONSTER_BARS} bars…`);
  } catch (error) {
    setStatus(`ERROR: ${(error as Error)?.message ?? String(error)}`);
  } finally {
    button.disabled = false;
  }
}

// ---- Monster note list + current-note pointer -----------------------------

let monsterRaf = 0;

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
mustGet<HTMLButtonElement>('play').addEventListener('click', () => { void play(selectedNote, DEFAULT_DURATION); });
mustGet<HTMLButtonElement>('playMonster').addEventListener('click', () => { void playMonster(); });
