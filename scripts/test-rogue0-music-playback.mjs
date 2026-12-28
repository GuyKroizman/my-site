import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('music-playback');

// Exercise the actual dependency used by soundfont-player, including its ADSR
// envelope. Only the Web Audio primitives and the browser's ended event are fake.
const require = createRequire(import.meta.url);
const samplePlayer = createRequire(require.resolve('soundfont-player'))('sample-player');
globalThis.AudioBuffer = class {
  getChannelData() { return new Float32Array(2); }
};
const context = {
  currentTime: 0,
  sampleRate: 48000,
  createBuffer() { return new AudioBuffer(); },
  createBufferSource() {
    return { context, playbackRate: {}, connect() {}, disconnect() {}, start() {}, stop() {} };
  },
  createGain() {
    const gain = {
      cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {},
    };
    return { context, gain, connect() {}, disconnect() {} };
  },
};

const sample = context.createBuffer();
const player = samplePlayer(context, { 60: sample }).connect(context.createGain());
const held = player.play(60, 0, { loop: true });
let ended = 0;
player.on('ended', () => ended++);
for (let i = 0; i < 3000; i++) {
  const note = player.play(60, context.currentTime, { duration: 0.2 });
  assert.equal(note.source.buffer, sample, 'reuse the decoded sample');
  context.currentTime += 0.5;
  note.source.onended();
}
assert.equal(ended, 3000);
// stop() enumerates the player's tracking table, not just audible sources.
const stopped = player.stop();
assert.equal(stopped.length, 1, 'finished notes must not accumulate in the tracking table');
assert.equal(stopped[0], held.id, 'an overlapping sustained note must remain controllable');
held.source.onended();
assert.deepEqual(player.stop(), []);
assert.equal(player.buffers[60], sample, 'the instrument remains loaded');
console.log('Rogue0 music playback: finished notes released, sustained notes and samples preserved');
