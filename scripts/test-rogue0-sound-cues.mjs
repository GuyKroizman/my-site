import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('sound-cues');
import assert from 'node:assert/strict';
import { CUE_RATE, renderLayers, soundCues } from '../src/games/rogue0/soundCues.ts';
import { playCue, setMuted } from '../src/games/rogue0/audio.ts';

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
