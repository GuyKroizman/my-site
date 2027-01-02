import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('item-art');
import assert from 'node:assert/strict';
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
console.log('Potion, ring and wand artwork, identification silhouettes and floor placement passed');
