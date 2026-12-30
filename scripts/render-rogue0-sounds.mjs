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
  writeClip(id, renderLayers([...layers, ...details], peak));
}
function writeClip(id, pcm) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', `${CUE_RATE}`, '-ac', '1',
    '-i', '-', '-c:a', 'libvorbis', '-q:a', '6', '-fflags', '+bitexact', '-flags:a', '+bitexact',
    `${output}${id}.ogg`], { input: Buffer.from(pcm.buffer) });
}

// Shape a rough, nonverbal yelp around two moving vocal resonances. The
// pitch catches briefly, then drops away; rock reflections trail behind it.
function renderMonsterFall() {
  const { layers, peak } = soundCues.monsterFall;
  const pcm = renderLayers(layers, .13);
  let phase = 0;
  for (let i = 0; i < .58 * CUE_RATE; i++) {
    const t = i / CUE_RATE;
    const pitch = (210 + 156 * (1 - Math.exp(-55 * t))) * Math.exp(-2.5 * t)
      + 5 * Math.sin(92 * t) + 3 * Math.sin(175 * t);
    phase += 2 * Math.PI * pitch / CUE_RATE;
    const mouth = Math.exp(-2.9 * t);
    let cry = .24 * Math.sin(phase / 2) + .32 * Math.sin(phase);
    for (let n = 2; n <= 18; n++) {
      const hz = pitch * n;
      const vowel = Math.exp(-(((hz - 430 - 470 * mouth) / 220) ** 2))
        + .6 * Math.exp(-(((hz - 930 - 620 * mouth) / 300) ** 2));
      cry += vowel * Math.sin(n * phase) / Math.sqrt(n);
    }
    const envelope = Math.min(1, t / .036) * Math.exp(-5.8 * t) * Math.min(1, (.58 - t) / .08);
    const sample = Math.tanh(cry * 1.7) * envelope * (.82 + .18 * Math.sin(phase / 2));
    pcm[i] += sample;
    pcm[i + Math.round(.137 * CUE_RATE)] += .24 * sample;
    pcm[i + Math.round(.313 * CUE_RATE)] += .099 * sample;
  }
  const maximum = pcm.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
  writeClip('monsterFall', pcm.map(v => v * peak / maximum));
}
renderMonsterFall();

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

render('waterStep', droplets(18, .002, .115, .32));

// Many short, irregular blade transients rather than a sustained hiss.
render('grassStep', Array.from({ length: 31 }, (_, i) =>
  air(.003 + .116 * ((i * .75488) % 1) ** 2, .014 + .003 * (i % 5), .36 / (1 + .027 * i),
    1250 + (i * 733) % 4600, 660 + (i * 927) % 2500)));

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

// The door moves in a single swing, unlike the chest's rattling lid. Excite
// a pair of narrow resonances with noise for a soft, airy hinge creak rather
// than a pitched oscillator or a series of low knocks.
function renderDoorOpen() {
  const { layers, peak } = soundCues.doorOpen;
  const pcm = renderLayers(layers, 1);
  let seed = 9187;
  for (const [frequency, width, gain] of [[455, 27, .082], [971, 54, .045]]) {
    const radius = Math.exp(-Math.PI * width / CUE_RATE);
    let prev = 0, older = 0;
    const start = Math.round(.081 * CUE_RATE);
    const length = Math.round(.329 * CUE_RATE);
    for (let i = 0; i < length; i++) {
      const x = i / length;
      const hz = frequency * (1 + .23 * Math.sin(Math.PI * x) + .09 * x);
      const angle = 2 * Math.PI * hz / CUE_RATE;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const excitation = (seed / 2147483648 - 1) * 2 * Math.sqrt(1 - radius) * Math.sin(angle);
      const value = excitation + 2 * radius * Math.cos(angle) * prev - radius * radius * older;
      older = prev;
      prev = value;
      pcm[start + i] += value * gain * Math.sin(Math.PI * x) ** 2;
    }
  }
  writeClip('doorOpen', pcm.map(v => v * peak));
}
renderDoorOpen();

// Dry hinges stick and slip. Each pulse excites the same wooden body, but
// the spacing and high resonances change with the speed of the swing.
function hinge(at, duration, pitch) {
  const layers = [];
  for (let x = 0; x < 1; x += .022 + .06 * x * x) {
    const t = at + duration * x;
    const hz = pitch * (1.25 - .48 * x + .07 * Math.sin(37 * x));
    const gain = .33 * Math.sin(x * Math.PI) ** .6;
    layers.push(voice(t, .054, gain, hz, hz * .91), voice(t, .034, gain * .5, hz * 2.07),
      air(t, .028, gain * .73, 1450), voice(t, .059, gain * .81, 181));
  }
  return layers;
}
render('chest', [...hinge(.036, .146, 645), air(.16, .083, .55, 445), voice(.16, .13, .55, 220, 144)]);
render('doorClose', [voice(.042, .2, .34, 356), voice(.044, .16, .28, 491),
  air(.083, .03, .61, 2360), voice(.084, .094, .4, 728), air(.105, .084, .43, 340)]);
