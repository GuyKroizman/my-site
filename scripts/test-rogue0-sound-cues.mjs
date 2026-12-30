import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('sound-cues');
import assert from 'node:assert/strict';
import { CUE_RATE, renderLayers, sceneSounds, soundCues } from '../src/games/rogue0/soundCues.ts';
import { playCue, setMuted } from '../src/games/rogue0/audio.ts';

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
globalThis.window = { AudioContext: class {
  currentTime = 1;
  createBuffer() { renders++; return { copyToChannel() {} }; }
  createBufferSource() {
    return { playbackRate: {}, connect() {}, start() { plays.push(this.playbackRate.value); } };
  }
  createGain() { return { gain: { setValueAtTime() {} }, connect() {} }; }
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
  assert.deepEqual(plays.splice(0), [1, .956], `${id}: vary consecutive plays`);
}
console.log('Rogue0 sound synthesis, levels, caching, mute and variation passed');
