import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('sound-cues');
import assert from 'node:assert/strict';
import { CUE_RATE, renderLayers, sceneSounds, soundCues } from '../src/games/rogue0/soundCues.ts';
import { loadSfxBuffers, playCue, setMuted, setSfxVolume } from '../src/games/rogue0/audio.ts';

const heard = [];
let time = 0;
const context = { visibleTiles: new Set(['1,2']) };
const emit = sceneSounds(context, id => heard.push(id), () => time);
emit('ignite', { x: 7, y: 7 });
emit('ignite', { x: 1, y: 2 });
emit('ignite');
emit('plate', { x: 1, y: 2 });
time += 160;
emit('ignite');
context.visibleTiles = new Set();
emit('plate', { x: 1, y: 2 });
assert.deepEqual(heard, ['ignite', 'plate', 'ignite'], 'visibility precedes splash coalescing');

const plays = [];
let renders = 0;
let lastGain, lastBuffer;
const decoded = {};
globalThis.window = { AudioContext: class {
  currentTime = 1;
  createBuffer() { renders++; return { copyToChannel() {} }; }
  async decodeAudioData() { return decoded; }
  createBufferSource() {
    return { playbackRate: {}, connect() {}, start() { lastBuffer = this.buffer; plays.push(this.playbackRate.value); } };
  }
  createGain() { return { gain: { setValueAtTime(value) { lastGain = value; } }, connect() {} }; }
} };
for (const [id, cue] of Object.entries(soundCues)) {
  const pcm = renderLayers(cue.layers, cue.peak);
  assert(pcm.length > CUE_RATE * .03 && pcm.length < 2 * CUE_RATE, id);
  const peak = pcm.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
  assert(peak < .5 && Math.abs(peak - cue.peak) < .00001, id);
  assert.deepEqual(renderLayers(cue.layers, cue.peak), pcm, id);
  const before = renders;
  setMuted(true);
  playCue(id);
  assert.equal(renders, before);
  setMuted(false);
  playCue(id); playCue(id);
  assert.equal(renders, before + 1, `${id}: cache the buffer`);
  if (id === 'uiClick') {
    assert(peak < .05 && pcm.length < CUE_RATE * .065, 'UI feedback stays quiet and short');
    assert.deepEqual(plays.splice(0), [1, 1], 'UI clicks always use the same pitch');
  } else {
    assert.deepEqual(plays.splice(0), [1, .956], `${id}: vary consecutive plays`);
  }
}
// A sample finishing late replaces an already cached synth, and the workshop
// can still play that original backup at a chosen rate and level.
await loadSfxBuffers({ shatter: 'data:audio/ogg;base64,AA==', grassStep: 'data:audio/ogg;base64,AA==' });
playCue('shatter');
assert.equal(lastBuffer, decoded);
assert.equal(lastGain, 1);
setSfxVolume(.75);
playCue('shatter', { procedural: true, variation: 0 });
assert.notEqual(lastBuffer, decoded);
assert.equal(lastGain, .75);
assert.equal(plays.at(-1), 1);
for (const procedural of [false, true]) {
  playCue('grassStep', { procedural });
  assert.equal(lastGain, .75 * .35, 'grass trampling plays at 35% of the SFX level');
}
console.log('Rogue0 sound synthesis, levels, caching, samples, mute and variation passed');
