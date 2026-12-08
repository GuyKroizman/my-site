import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('music-suspension');
import assert from 'node:assert/strict';

// Minimal AudioContext stand-in: only the surface audio.ts touches on the
// suspend/resume path. Installed before importing audio.ts, whose getCtx()
// reads window.AudioContext.
let suspendCalls = 0;
let resumeCalls = 0;

class FakeAudioContext {
  static suspendDelayMs = 0;
  static instance = null;

  constructor() {
    this.state = 'suspended';
    this.currentTime = 0;
    FakeAudioContext.instance = this;
  }

  suspend() {
    suspendCalls++;
    const apply = () => { this.state = 'suspended'; };
    if (FakeAudioContext.suspendDelayMs > 0) {
      return new Promise((resolve) => setTimeout(() => { apply(); resolve(); }, FakeAudioContext.suspendDelayMs));
    }
    apply();
    return Promise.resolve();
  }

  async resume() {
    resumeCalls++;
    this.state = 'running';
  }
}

globalThis.window = { AudioContext: FakeAudioContext };

const { setAudioSuspended, stopMusic, unlockAudio } = await import('../src/games/rogue0/audio.ts');
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const ctx = () => FakeAudioContext.instance;

// Suspending before any context exists is a no-op, and must not leave a stale
// suspension that blocks the first real unlock.
setAudioSuspended(true);
setAudioSuspended(false);
unlockAudio();
assert.equal(ctx().state, 'running', 'unlock starts the context');
assert.equal(resumeCalls, 1);

// Hidden: the context suspends, exactly once.
setAudioSuspended(true);
assert.equal(ctx().state, 'suspended');
assert.equal(suspendCalls, 1);
setAudioSuspended(true);
assert.equal(suspendCalls, 1, 'repeated hidden events do not re-suspend');

// While hidden-suspended, getCtx() must not undo the suspension.
unlockAudio();
assert.equal(ctx().state, 'suspended', 'unlockAudio does not resume a hidden-page suspension');
assert.equal(resumeCalls, 1);

// Visible again: resumes once; an unbalanced second visible is a no-op.
setAudioSuspended(false);
await flush();
assert.equal(ctx().state, 'running');
assert.equal(resumeCalls, 2);
setAudioSuspended(false);
await flush();
assert.equal(resumeCalls, 2, 'unbalanced resume does not override a browser suspension');

// A fast hidden→visible switch, with suspend() still in flight, must end up
// running rather than suspended by the late-settling suspend.
FakeAudioContext.suspendDelayMs = 20;
setAudioSuspended(true);
setAudioSuspended(false);
await new Promise((resolve) => setTimeout(resolve, 40));
assert.equal(ctx().state, 'running', 'late-settling suspend is chained into resume');
assert.ok(resumeCalls > 2, 'resume runs after the pending suspend');
FakeAudioContext.suspendDelayMs = 0;

// stopMusic() while suspended clears the hidden-page suspension, so a later
// resume does not fire for a run that no longer exists.
setAudioSuspended(true);
await flush();
stopMusic();
const resumesAfterStop = resumeCalls;
setAudioSuspended(false);
await flush();
assert.equal(resumeCalls, resumesAfterStop, 'stopMusic clears the hidden-page suspension');

console.log('Rogue0 music suspension: hidden suspend/resume, repeat/unbalanced guards and stopMusic reset passed');
