import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('ice-visuals');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync('src/games/rogue0/iceVisuals.ts', 'utf8').replace(/^import.*;\n/gm, '');
const ice = {};
new Function('exports', ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }))(ice);
const { ICE_TEXTURE, ICE_VARIANTS, ICE_MELT_STAGE_COUNT, iceShoreMask, iceFrame, icePixels, generateIceTexture } = ice;
const MELT_WATER = new Set([0x174453, 0x1b5260, 0x246573, 0x327b85]);
assert.equal(iceShoreMask(0, 0, () => false), 15);
assert.equal(iceShoreMask(0, 0, () => true), 0);
for (const [x, y, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]) {
  assert.equal(iceShoreMask(0, 0, (nx, ny) => nx !== x || ny !== y), bit);
}
for (let mask = 0; mask < 16; mask++) {
  const variants = new Set();
  for (let variant = 0; variant < ICE_VARIANTS; variant++) {
    const pixels = icePixels(mask, variant);
    assert.equal(pixels.length, 256);
    assert.ok(pixels.every(color => Number.isInteger(color) && color >= -1 && color <= 0xffffff));
    assert.deepEqual(pixels, icePixels(mask, variant));
    variants.add(JSON.stringify(pixels));
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const corner = ((mask & 9) === 9 && x + y < 3) ||
        ((mask & 3) === 3 && 15 - x + y < 3) ||
        ((mask & 6) === 6 && 30 - x - y < 3) ||
        ((mask & 12) === 12 && x + 15 - y < 3);
      assert.equal(pixels[y * 16 + x] === -1, corner, 'only exposed corners reveal floor');
    }
    // No rim across a shared edge; facets retain their unbordered color.
    const interior = icePixels(0, variant);
    for (const [x, y, bit] of [[8, 0, 1], [15, 8, 2], [8, 15, 4], [0, 8, 8]]) {
      assert.equal(pixels[y * 16 + x] !== interior[y * 16 + x], !!(mask & bit));
    }
  }
  assert.equal(variants.size, ICE_VARIANTS, 'all variants are visually distinct');
  for (let x = -8; x <= 8; x++) for (let y = -8; y <= 8; y++) {
    const frame = iceFrame(mask, x, y);
    assert.ok(frame >= mask * ICE_VARIANTS && frame < (mask + 1) * ICE_VARIANTS);
  }
}
assert.notEqual(iceFrame(0, 0, 0), iceFrame(0, 1, 0));
assert.equal(ICE_MELT_STAGE_COUNT, 5, 'solid plus four melt stages');
assert.equal(iceFrame(15, 0, 0), iceFrame(15, 0, 0, 0), 'stage defaults to solid ice');
for (let mask = 0; mask < 16; mask++) {
  for (let variant = 0; variant < ICE_VARIANTS; variant++) {
    assert.deepEqual(icePixels(mask, variant), icePixels(mask, variant, 0), 'solid stage is unchanged ice');
    const meltedSets = [];
    for (let stage = 0; stage < ICE_MELT_STAGE_COUNT; stage++) {
      const pixels = icePixels(mask, variant, stage);
      const solid = icePixels(mask, variant, 0);
      const melted = new Set(pixels.map((color, i) => color >= 0 && color !== solid[i] && MELT_WATER.has(color) ? i : -1).filter(i => i >= 0));
      meltedSets.push(melted);
      for (let i = 0; i < 256; i++) {
        assert.equal(pixels[i] === -1, solid[i] === -1, 'melt never fills or opens the transparent corners');
      }
      const frame = iceFrame(mask, 3, 5, stage);
      assert.ok(frame >= stage * 128 + mask * ICE_VARIANTS && frame < stage * 128 + (mask + 1) * ICE_VARIANTS,
        'frames stay inside their melt-stage atlas block');
    }
    assert.equal(meltedSets[0].size, 0, 'solid ice has no meltwater');
    for (let stage = 1; stage < ICE_MELT_STAGE_COUNT; stage++) {
      assert.ok(meltedSets[stage].size >= meltedSets[stage - 1].size, 'each melt turn melts at least as much');
      for (const i of meltedSets[stage - 1]) assert.ok(meltedSets[stage].has(i), 'melt only ever grows');
    }
    assert.ok(meltedSets[4].size > meltedSets[1].size, 'the last melt turn is visibly thinner than the first');
  }
}
assert.equal(iceFrame(0, 0, 0, 99), iceFrame(0, 0, 0, 4), 'stage clamps to the final melt frame');
assert.equal(iceFrame(0, 0, 0, -3), iceFrame(0, 0, 0, 0), 'negative stages clamp to solid');
const random = Math.random;
try {
  Math.random = () => { throw Error('ice must not consume gameplay randomness'); };
  icePixels(15, 7); iceFrame(15, 4, 2);
} finally { Math.random = random; }
let exists = false, writes = 0, refreshes = 0;
const frames = new Map();
const scene = { textures: { exists: () => exists, createCanvas(key, width, height) {
  assert.equal(key, ICE_TEXTURE);
  assert.deepEqual([width, height], [16 * ICE_VARIANTS, 256 * ICE_MELT_STAGE_COUNT]);
  exists = true;
  return { getContext: () => ({
    createImageData: () => ({ data: new Uint8ClampedArray(1024) }),
    putImageData(image, x, y) {
      writes++;
      icePixels(y % 256 / 16, x / 16, Math.floor(y / 256)).forEach((color, i) => {
        assert.deepEqual([...image.data.slice(i * 4, i * 4 + 4)], color < 0 ? [0, 255, 255, 0]
          : [color >> 16, (color >> 8) & 255, color & 255, 255]);
      });
    },
  }), add(id, source, x, y, w, h) {
    assert.equal(source, 0);
    frames.set(id, [x, y, w, h]);
  }, refresh() { refreshes++; } };
} } };
generateIceTexture(scene); generateIceTexture(scene);
assert.equal(writes, 16 * ICE_VARIANTS * ICE_MELT_STAGE_COUNT);
assert.equal(refreshes, 1);
assert.equal(frames.size, writes);
for (const [id, bounds] of frames) {
  assert.deepEqual(bounds, [(id % ICE_VARIANTS) * 16, Math.floor(id / ICE_VARIANTS) * 16, 16, 16]);
}
generateIceTexture({ textures: { exists: () => false, createCanvas: () => null } });
console.log('Rogue0 ice: exposed edges, connected interiors, stable variants, pixel atlas and texture caching passed');
