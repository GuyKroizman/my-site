// Standalone, unlisted /sound-test.html. Use the actual game mixer, not Phaser.
import { cueRates, loadSfxBuffers, playCue, playSfxBuffer, setSfxVolume, sfx, unlockAudio } from './audio';
import { cueSamples } from './cueSamples';
import { DEATH_SOUNDS } from './deathSounds';
import { soundCues, type SoundCue } from './soundCues';

const bank = document.querySelector<HTMLSelectElement>('#bank')!;
const variation = document.querySelector<HTMLSelectElement>('#variation')!;
const fallback = document.querySelector<HTMLInputElement>('#fallback')!;
const search = document.querySelector<HTMLInputElement>('#search')!;
const status = document.querySelector<HTMLElement>('#status')!;
const sequence = document.querySelector<HTMLButtonElement>('#sequence')!;
const library = document.querySelector<HTMLElement>('#library')!;
const template = document.querySelector<HTMLTemplateElement>('#track')!;
cueRates.forEach((rate, index) => variation.add(new Option(`${rate.toFixed(3)}×`, String(index))));

const groups = {
  'Wands': ['lightning', 'firebolt', 'frost', 'blast'],
  'Combat & magic': ['miss', 'critical', 'wallSlam', 'shatter', 'ignite', 'freeze', 'teleport', 'arrow'],
  'Exploration': ['gold', 'doorOpen', 'doorClose', 'storeDoor', 'chest', 'waterStep', 'grassStep', 'discovery'],
  'Hazards': ['plate', 'alarm', 'monsterFall', 'fall', 'itemFall'],
  'Interface': ['uiClick'],
} satisfies Record<string, SoundCue[]>;

type Track = {
  label: string; group: string; cue?: SoundCue; sample?: string; play?: () => void;
};
const tracks: Track[] = [];
for (const [group, ids] of Object.entries(groups)) {
  for (const cue of ids) tracks.push({ group, cue, label: soundCues[cue].label, sample: cue in cueSamples ? cue : undefined });
}
for (const [key, play] of Object.entries(sfx)) {
  if (key === 'equip' || key === 'gateRise') continue;
  const label = key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, c => ` ${c.toLowerCase()}`);
  tracks.push({ group: 'Original effects', label, play: () => play() });
}
for (const kind of ['weapon', 'armor', 'magic'] as const) {
  tracks.push({ group: 'Equipment', label: `Equip ${kind}`, play: () => sfx.equip(kind) });
}
tracks.push({ group: 'Equipment', label: 'Equip cursed item', play: () => sfx.equip('weapon', true) });
for (let height = 0; height <= 5; height++) {
  tracks.push({ group: 'Factory gate', label: `Gate rise ${height}`, play: () => sfx.gateRise(height) });
}
for (const sample of Object.keys(DEATH_SOUNDS)) {
  tracks.push({ group: 'Monster deaths', label: sample.replace(/-/g, ' '), sample });
}

const samples: Record<string, string> = { ...cueSamples, ...DEATH_SOUNDS };
const rows = tracks.map(track => {
  const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const button = row.querySelector('button')!;
  const slider = row.querySelector('input')!;
  const output = row.querySelector('output')!;
  button.textContent = track.label;
  slider.setAttribute('aria-label', `${track.label} preview level`);
  slider.oninput = () => { output.value = `${slider.value}%`; };
  const entry = { ...track, row, slider };
  button.onclick = () => start([entry]);
  return entry;
});

let visible = rows;
let generation = 0;
let timer: number | undefined;
let playingList = false;
function stop() {
  generation++;
  window.clearTimeout(timer);
  timer = undefined;
  playingList = false;
  sequence.textContent = 'Play list';
  library.querySelector('.active')?.classList.remove('active');
  status.textContent = visible.length ? `${visible.length} sounds · Ready` : 'No matching sounds';
}

function start(list: typeof rows) {
  stop();
  unlockAudio();
  const run = generation;
  playingList = list.length > 1;
  if (playingList) sequence.textContent = 'Stop list';
  async function next(index: number) {
    const track = list[index];
    if (!track) { stop(); return; }
    const { label, sample, cue, row, slider } = track;
    library.querySelector('.active')?.classList.remove('active');
    row.classList.add('active');
    let procedural = Boolean(cue && fallback.checked);
    try {
      if (sample && !procedural) {
        try { await loadSfxBuffers({ [sample]: samples[sample] }); }
        catch (error) {
          if (!cue) throw error;
          procedural = true;
        }
      }
      // Changing the list or picking another row cancels any pending decode.
      if (run !== generation) return;
      setSfxVolume(slider.valueAsNumber / 100);
      if (cue) playCue(cue, { procedural, variation: variation.value ? Number(variation.value) : undefined });
      else if (sample) playSfxBuffer(sample);
      else track.play!();
      status.textContent = `${label} · ${slider.value}%${procedural && sample ? ' · synth backup' : ''}`;
    } catch {
      if (run !== generation) return;
      status.textContent = `Could not play ${label}`;
    }
    if (list.length > 1) timer = window.setTimeout(() => next(index + 1), 1150);
  }
  void next(0);
}

function filter() {
  const text = search.value.toLowerCase().trim();
  visible = rows.filter(track => (bank.value === 'all' || bank.value === (track.cue ? 'new' : 'classic')) &&
    `${track.label} ${track.group}`.toLowerCase().includes(text));
  stop();
  library.replaceChildren();
  let previous = '';
  for (const { group, row, cue, sample } of visible) {
    if (group !== previous) {
      const heading = document.createElement('h2');
      heading.textContent = group;
      library.append(heading);
      previous = group;
    }
    row.querySelector('.source')!.textContent = sample && !(cue && fallback.checked) ? 'OGG' : 'Synth';
    library.append(row);
  }
  sequence.disabled = !visible.length;
  variation.disabled = fallback.disabled = !visible.some(track => track.cue);
}
sequence.onclick = () => playingList ? stop() : start(visible);
search.oninput = bank.onchange = fallback.onchange = filter;
document.querySelector<HTMLButtonElement>('#reset')!.onclick = () => {
  stop();
  for (const { slider, row } of rows) {
    slider.value = '100';
    row.querySelector('output')!.value = '100%';
  }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
filter();
