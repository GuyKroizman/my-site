import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('lighting');
import assert from 'node:assert/strict';
import { createTerrain } from '../src/games/rogue0/terrain.ts';
import { createDungeonLighting, lightingLayout, lightReaches } from '../src/games/rogue0/dungeonLighting.ts';

const terrain = createTerrain();
const map = Array.from({ length: 6 }, (_, y) => Array(25).fill(y === 0 ? 1 : 0));
const field = new Set(map.flatMap((row, y) => row.map((_, x) => `${x},${y}`)));
const ray = x => lightReaches(map, field, terrain, 1, 1, x, 1);
assert.ok(ray(5));
for (const obstacle of ['door', 'grass']) {
  terrain.setFeature(3, 1, obstacle);
  assert.ok(ray(3), 'the obstacle itself receives light');
  assert.ok(!ray(5), 'opaque terrain stops the ray');
  terrain.clearFeature(3, 1);
}
map[1][3] = 1;
assert.ok(!ray(5));
map[1][3] = 0;
field.delete('3,1');
assert.ok(!ray(5), 'no ray crosses unseen cells');
const layout = lightingLayout(map, field, terrain, 1);
assert.ok(layout.lamps.length > 0);
assert.deepEqual(layout, lightingLayout(map, field, terrain, 1));
for (const lamp of layout.lamps) {
  assert.ok(field.has(lamp.key));
  assert.ok([...lamp.lit].every(key => field.has(key)));
}

let frames = 0, removed = false;
const shadows = [], glows = [];
const ctx = {
  clearRect() { shadows.length = glows.length = 0; }, save() {}, restore() {}, translate() {},
  beginPath() {}, rect() {}, clip() {}, fillRect() {}, fill() {},
  ellipse(...args) { shadows.push(args); },
  createRadialGradient(...args) { glows.push(args); return { addColorStop() {} }; }
};
const image = {
  setOrigin() { return this; }, setPosition() { return this; },
  setDepth(depth) { assert.ok(depth > 0 && depth < 1); return this; },
  setVisible(value) { this.visible = value; return this; },
  destroy() { this.destroyed = true; }
};
const scene = { time: { now: 100 }, add: { image: () => image }, textures: {
  createCanvas: () => ({ getContext: () => ctx, refresh() { frames++; } }),
  remove() { removed = true; }
} };
const actor = x => ({ x, y: 1, sprite: { x: 16 * x, y: 16, alpha: 1, displayWidth: 16, visible: true } });
const player = actor(1), concealed = actor(2), sensed = actor(3);
concealed.sprite.visible = false;
const mimic = { ...actor(4), isDormantMimic: true };
const context = { player, floor: 1, visibleTiles: field, entities: [player, concealed, sensed, mimic] };
const lighting = createDungeonLighting(scene);
lighting.update(context, map, terrain, false, false);
assert.equal(shadows.length, 2, 'only hero casts contact and directional shadows');
const radius = glows[0][5];
scene.time.now += 300;
lighting.update(context, map, terrain, false, true);
assert.equal(frames, 1, 'modal freezes flicker and dust');
mimic.isDormantMimic = false;
scene.time.now += 100;
lighting.update(context, map, terrain, true, false);
assert.equal(shadows.length, 4, 'mimic only casts a monster shadow after revealing itself');
assert.ok(glows[0][5] > radius, 'torch increases light radius');
assert.equal(context.visibleTiles, field);
assert.ok(!field.has('3,1'));
context.visibleTiles = new Set(['1,1']);
lighting.update(context, map, terrain, true, false);
assert.equal(image.visible, false, 'blindness hides previous frame immediately');
context.visibleTiles = field;
context.floor = 0;
lighting.update(context, map, terrain, false, false);
assert.equal(image.visible, false, 'laboratory preserves its own lighting');
lighting.destroy();
assert.ok(removed && image.destroyed);
console.log('Dungeon light, sight, shadows, pause and texture cleanup passed');
