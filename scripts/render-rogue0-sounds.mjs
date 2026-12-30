// Rebuild original physical one-shots: node scripts/render-rogue0-sounds.mjs
// Only asset authors need ffmpeg; the browser has short procedural fallbacks.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { air, voice, renderLayers, CUE_RATE, soundCues } from '../src/games/rogue0/soundCues.ts';

const output = fileURLToPath(new URL('../src/games/rogue0/assets/audio/cues/', import.meta.url));
mkdirSync(output, { recursive: true });
function render(id, details) {
  const { peak, layers } = soundCues[id];
  const pcm = renderLayers([...layers, ...details], peak);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', `${CUE_RATE}`, '-ac', '1',
    '-i', '-', '-c:a', 'libvorbis', '-q:a', '6', '-fflags', '+bitexact', '-flags:a', '+bitexact',
    `${output}${id}.ogg`], { input: Buffer.from(pcm.buffer) });
}

// Uneven droplets, each with an upward bubble chirp under the splash.
function droplets(count, start, span, gain) {
  const layers = [];
  for (let i = 0; i < count; i++) {
    const t = start + span * ((i * .618034) % 1) ** 2;
    const hz = 440 + 1780 * ((i * .41421) % 1);
    layers.push(voice(t, .045, gain * 600 / hz, hz, hz * 1.8, .003), air(t, .033, gain, hz));
  }
  return layers;
}

// Glass fragments bounce at decreasing intervals and retain their own partials.
const shards = droplets(24, .019, .17, .19);
for (let i = 0; i < 15; i++) {
  const hz = 1630 + (i * 1927) % 4100;
  let t = .004 + .00085 * i * i;
  for (let bounce = 0; bounce < 3; bounce++) {
    const gain = .34 * .88 ** i * .61 ** bounce;
    shards.push(air(t, .018, gain, 5100), voice(t, .135, gain, hz), voice(t, .067, gain * .47, hz * 1.53));
    t += (.045 + .004 * i) * .67 ** bounce;
  }
}
render('shatter', shards);
