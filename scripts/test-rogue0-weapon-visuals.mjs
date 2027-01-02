import { floorItemView } from '../src/games/rogue0/rendering.ts';
import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('weapon-visuals');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inflateSync } from 'node:zlib';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';

const { Entity } = load('src/games/rogue0/entity.ts');
Entity.prototype.init = function(context, x, y) {
  Object.assign(this, { context, x, y });
  this.initialTexture = this.spriteTextureKey;
};
const { TieredWeapon, TieredArmor, WEAPON_TEXTURES, ARMOR_TEXTURES } = load('src/games/rogue0/items/tieredEquipment.ts', { Entity });
const source = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');

// Decode the 32×32 RGBA equipment sprites using only Node's standard library.
function pngPixels(path) {
  const png = fs.readFileSync(path), idat = [];
  let width, height;
  for (let p = 8; p < png.length;) {
    const length = png.readUInt32BE(p), type = png.toString('ascii', p + 4, p + 8);
    const data = png.subarray(p + 8, p + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      assert.equal(data[8], 8); assert.equal(data[9], 6); assert.equal(data[12], 0);
    } else if (type === 'IDAT') idat.push(data);
    p += length + 12;
  }
  assert.equal(width, 32); assert.equal(height, 32);
  const raw = inflateSync(Buffer.concat(idat)), pixels = Buffer.alloc(width * height * 4), stride = width * 4;
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++]; assert.ok(filter <= 4);
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x, a = x >= 4 ? pixels[i - 4] : 0, b = y ? pixels[i - stride] : 0, c = y && x >= 4 ? pixels[i - stride - 4] : 0;
      const estimate = a + b - c, pa = Math.abs(estimate - a), pb = Math.abs(estimate - b), pc = Math.abs(estimate - c);
      const predictor = [0, a, b, Math.floor((a + b) / 2), pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      pixels[i] = (raw[p++] + predictor) & 255;
    }
  }
  return pixels;
}

function checkSprite(item, key, path, artUrl, minColors) {
  assert.equal(item.textureKey, key);
  assert.deepEqual(floorItemView(key), { scale: 0.5, centred: false });
  assert.equal(item.spriteTextureKey, key);
  assert.equal(item.initialTexture, key, 'texture selected before floor sprite initialization');
  assert.equal(item.spriteFrame, 0, `${path} draws its loaded PNG art`);
  assert.ok(source.includes(`import ${artUrl} from './assets/${path}'`), `scene imports ${path}`);
  assert.ok(source.includes(`this.load.image("${key}", ${artUrl})`), `scene loads ${path} as ${key}`);
  const pixels = pngPixels(`src/games/rogue0/assets/${path}`);
  const alphas = Array.from({ length: pixels.length / 4 }, (_v, i) => pixels[i * 4 + 3]);
  assert.ok(alphas.every(value => value === 0 || value === 255), `${path} has no semi-transparent fringe`);
  for (const corner of [0, 31, 992, 1023]) assert.equal(alphas[corner], 0, `${path} corners are transparent`);
  assert.ok(alphas.filter(value => value === 255).length >= 45, `${path} has a readable silhouette`);
  const colors = new Set();
  for (let i = 0; i < alphas.length; i++) if (alphas[i] === 255) colors.add(pixels.readUInt32BE(i * 4) >> 8);
  assert.ok(colors.size >= minColors, `${path} keeps contrasting material shades`);
  return alphas.map(value => value === 0 ? '.' : '#').join('');
}

const silhouettes = new Set();
for (const [index, name] of ['dagger', 'shortsword', 'falchion', 'greatsword', 'greataxe'].entries()) {
  const tier = index + 1;
  const item = new TieredWeapon({}, 2, 3, tier);
  assert.equal(item.minDamage, tier);
  assert.equal(item.maxDamage, tier * 5);
  assert.equal(item.attackDelay, [0.8, 1, 1, 1.2, 1.4][index]);
  // The plain wooden dagger has seven opaque colors; it has no brass guard.
  silhouettes.add(checkSprite(item, WEAPON_TEXTURES[index], `weapons/${name}.png`, `${name}ArtUrl`, tier === 1 ? 7 : 8));
}
assert.equal(silhouettes.size, 5, 'every weapon differs in shape, not just palette');

for (const [index, name] of ['cloth', 'leather', 'mail', 'scale', 'plate'].entries()) {
  const tier = index + 1;
  const armor = new TieredArmor({}, 2, 3, tier);
  assert.equal(armor.protection(), 2 * tier);
  checkSprite(armor, ARMOR_TEXTURES[index], `armor/${name}-armor.png`, `${name}ArmorArtUrl`, 6);
}
console.log('Weapon visuals: all five weapon and armor PNGs, sprite selection, unchanged stats, transparency and scene loading passed.');
