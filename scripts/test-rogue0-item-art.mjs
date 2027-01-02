import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('item-art');
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generatePotionTextures, generateUnknownItemTextures } from '../src/games/rogue0/potionTextures.ts';
import { generateRingTextures } from '../src/games/rogue0/ringTextures.ts';
import { floorItemInset, floorItemView, itemTextureDensity } from '../src/games/rogue0/rendering.ts';

const textures = new Map();
const scene = {
  textures: { exists: key => textures.has(key), remove: key => textures.delete(key) },
  make: { graphics() {
    const pixels = new Map();
    let color;
    return {
      fillStyle(value, alpha) { color = [value, alpha]; },
      fillRect(x, y, w, h) {
        for (let row = y; row < y + h; row++) {
          for (let col = x; col < x + w; col++) pixels.set(row * 32 + col, color);
        }
      },
      fillTriangle() {}, destroy() {},
      generateTexture(key, width, height) { textures.set(key, { pixels, width, height }); },
    };
  } }
};
generatePotionTextures(scene);
generateRingTextures(scene);
generateUnknownItemTextures(scene);
for (const [category, variants] of [
  ['potion', Array.from({ length: 12 }, (_, i) => i)],
  ['ring', Array.from({ length: 8 }, (_, i) => i)],
  ['wand', ['magic', 'fire', 'ice', 'shock']]
]) {
  const unknown = textures.get('unknown-' + category);
  const artwork = new Set();
  for (const key of ['unknown-' + category, ...variants.map(id => category + '-' + id)]) {
    const { width, height, pixels } = textures.get(key);
    assert.deepEqual([width, height], [32, 32]);
    assert.equal(width / itemTextureDensity(key), 16);
    assert.deepEqual([...pixels.keys()], [...unknown.pixels.keys()], 'appearance never changes the silhouette');
    assert.ok(pixels.size > 100);
    const displayed = width * floorItemView(key).scale;
    assert.equal(displayed, key.startsWith('potion-') ? 8 : 16);
    assert.equal(floorItemInset(key) + displayed / 2, 8);
    artwork.add(JSON.stringify([...pixels.values()]));
  }
  assert.equal(artwork.size, variants.length + 1, 'each appearance has a distinct colour');
}
const scrolls = new Set();
for (let n = 0; n <= 11; n++) {
  const key = n ? `scroll_${n}` : 'unknown-scroll';
  const file = n ? key : 'scroll';
  const png = readFileSync(`src/games/rogue0/assets/items/scrolls/${file}.png`);
  assert.equal(png.readUInt32BE(16), 32);
  assert.equal(png.readUInt32BE(20), 32);
  assert.equal(png[25], 6);
  assert.deepEqual(floorItemView(key), { scale: 0.5, centred: false });
  scrolls.add(png.toString('base64'));
}
assert.equal(scrolls.size, 12, 'the fallback and eleven scroll appearances are distinct');
console.log('Potion, ring, scroll and wand artwork, identification silhouettes and floor placement passed');
