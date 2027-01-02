import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('water');
import assert from 'node:assert/strict';
import { createTerrainScene } from './lib/rogue0-terrain-scene.mjs';
import { WATER_TEXTURE, WATER_FRAMES, waterPixels, waterFrame, waterShoreMask, generateWaterTexture } from '../src/games/rogue0/waterVisuals.ts';
import * as ice from '../src/games/rogue0/iceVisuals.ts';
assert.equal(waterShoreMask(0, 0, () => false), 15);
assert.equal(waterPixels(15, 0)[0], -1, 'isolated puddles have transparent rounded corners');
assert.notEqual(waterPixels(0, 0)[0], -1, 'connected interiors have no gaps');
assert.equal(waterShoreMask(0, 0, () => true), 0);
assert.equal(waterShoreMask(0, 0, (x, y) => x === 1 || y === 1), 9);
for (let mask = 0; mask < 16; mask++) {
  const frames = new Set();
  for (let frame = 0; frame < WATER_FRAMES; frame++) {
    const pixels = waterPixels(mask, frame);
    assert.equal(pixels.length, 1024);
    assert.ok(pixels.every(Number.isInteger));
    frames.add(JSON.stringify(pixels));
    const index = waterFrame(mask, 3, 5, frame * 180);
    assert.ok(index >= mask * 8 && index < mask * 8 + 8);
  }
  assert.equal(frames.size, 8, 'all animation frames have distinct ripples');
}
assert.equal(waterFrame(3, 2, 3, 0), waterFrame(3, 2, 3, 1440), 'seamless clock loop');
assert.notEqual(waterFrame(0, 0, 0, 0), waterFrame(0, 1, 0, 0), 'neighboring tiles have different phases');
const previousRandom = Math.random;
try {
  Math.random = () => { throw Error('visuals must not use gameplay randomness'); };
  waterPixels(15, 3); waterFrame(5, 4, 2, 700);
} finally { Math.random = previousRandom; }
let exists = false, writes = 0, refreshes = 0;
const atlas = new Map();
const scene = { textures: { exists: () => exists, createCanvas(key, width, height) {
  assert.equal(key, WATER_TEXTURE); assert.deepEqual([width, height], [256, 512]); exists = true;
  return { getContext: () => ({ createImageData: () => ({ data: new Uint8ClampedArray(4096) }),
    putImageData(image) { writes++; assert.ok([0, 255].includes(image.data[3])); assert.equal(image.data[(16 * 32 + 16) * 4 + 3], 255); } }),
  add(id, source, x, y, w, h) { assert.equal(source, 0); atlas.set(id, [x, y, w, h]); },
  refresh() { refreshes++; } };
} } };
generateWaterTexture(scene); generateWaterTexture(scene);
assert.equal(atlas.size, 128); assert.equal(writes, 128); assert.equal(refreshes, 1);

// Exercise real terrain reconciliation and visual updates, including freezing.
let state = { feature: 'water' };
const neighbors = new Map();
const s = createTerrainScene({
  getFeature: (x, y) => x === 0 && y === 0 ? state?.feature : neighbors.get(`${x},${y}`),
  forEachFeature(fn) { if (state) fn(0, 0, state); },
});
const sprite = { visible: true, frame: 0, texture: '',
  setOrigin() { return this; }, setDepth() { return this; },
  setTexture(texture, frame) { this.texture = texture; this.frame = frame; return this; },
  setFrame(frame) { this.frame = frame; return this; },
  setVisible(visible) { this.visible = visible; return this; },
  setAlpha(alpha) { this.alpha = alpha; return this; },
  setTint() {}, clearTint() {}, destroy() { this.destroyed = true; },
};
Object.assign(s, { context: { map: { tileToWorldX: x => x * 16, tileToWorldY: y => y * 16 } },
  time: { now: 0 }, add: { sprite: (_x, _y, texture, frame) => sprite.setTexture(texture, frame) },
  featureSprites: new Map(), wallSprites: new Map(), seen: [], lastWaterStep: -1,
});
s.syncFeatures();
assert.equal(sprite.texture, WATER_TEXTURE);
assert.equal(sprite.scale, 0.5);
assert.equal(s.waterSprites.size, 1);
s.updateWater(180); assert.equal(sprite.frame, waterFrame(15, 0, 0, 180));
sprite.visible = false; s.updateWater(360);
assert.equal(sprite.visible, false); assert.equal(sprite.frame, waterFrame(15, 0, 0, 180), 'animation cannot reveal hidden tiles');
state = { feature: 'ice' }; s.syncFeatures();
assert.equal(s.waterSprites.size, 0); assert.equal(sprite.texture, ice.ICE_TEXTURE);
s.updateWater(540); assert.equal(sprite.frame, ice.iceFrame(15, 0, 0), 'frozen water stops animating');
neighbors.set('1,0', 'ice'); s.syncFeatures();
assert.equal(sprite.frame, ice.iceFrame(13, 0, 0), 'adjacent frozen tiles lose the shared rim');
neighbors.set('1,0', 'water'); s.syncFeatures();
assert.equal(sprite.frame, ice.iceFrame(15, 0, 0), 'thawing a neighbor restores the exposed ice edge');
neighbors.clear();
state = { feature: 'water' }; s.syncFeatures();
assert.equal(sprite.texture, WATER_TEXTURE, 'thaw restores the water texture');
assert.equal(s.waterSprites.size, 1, 'thawed water rejoins animation');
s.updateWater(720); assert.equal(sprite.frame, waterFrame(15, 0, 0, 720));
state = null; s.syncFeatures();
assert.equal(sprite.destroyed, true); assert.equal(s.featureSprites.size, 0);
console.log('Rogue0 water: shoreline masks, pixel atlas, deterministic animation, visibility, freezing and terrain cleanup passed');
