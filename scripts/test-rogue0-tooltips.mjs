import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('tooltips');
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { attachTooltip } from '../src/games/rogue0/tooltip.ts';
const text = {
  width: 80, height: 28, visible: false,
  setDepth() { return this; }, setVisible(v) { this.visible = v; return this; },
  setWordWrapWidth() {}, setText(v) { this.label = v; },
  setPosition(x, y) { this.position = [x, y]; return this; }, destroy() { this.destroyed = true; },
};
let timer;
const scene = {
  add: { text: () => text }, events: new EventEmitter(),
  scale: Object.assign(new EventEmitter(), { width: 320, height: 640 }),
  time: { delayedCall(delay, callback) {
    timer = { delay, callback, remove() { this.cancelled = true; } }; return timer;
  } },
};
const target = Object.assign(new EventEmitter(), {
  getBounds: () => ({ centerX: 100, top: 100, bottom: 138 }),
});
let open = true;
attachTooltip(scene, { inventoryOpen: true }, target, () => 'Wand', () => open);
target.emit('pointerover');
assert.equal(timer.delay, 1000);
assert.equal(text.visible, false);
timer.callback();
assert.equal(text.visible, true);
assert.equal(text.label, 'Wand');
assert.deepEqual(text.position, [60, 66]);
scene.scale.width = 60; scene.scale.height = 20;
target.emit('pointerover'); timer.callback();
assert.deepEqual(text.position, [4, 4], 'even an oversized tooltip keeps its upper-left inset');
target.emit('pointerout');
assert.equal(text.visible, false);
target.emit('pointerover');
target.emit('pointerdown');
assert.equal(timer.cancelled, true);
target.emit('pointerover');
open = false;
scene.events.emit('update');
assert.equal(timer.cancelled, true);
assert.equal(text.visible, false);
target.emit('destroy');
assert.equal(text.destroyed, true);
assert.equal(scene.events.listenerCount('update'), 0);
assert.equal(scene.events.listenerCount('shutdown'), 0);
assert.equal(scene.scale.listenerCount('resize'), 0);
console.log('Rogue0 inventory tooltip delay, names, cancellation and cleanup passed');
