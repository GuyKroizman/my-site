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
const { weaponPixels, generateWeaponTextures } =
  load('src/games/rogue0/weaponTextures.ts', { WEAPON_TEXTURES });
const silhouettes = new Set();
const textures = new Map();
let created = 0, destroyed = 0;
const scene = {
  textures: { exists: key => textures.has(key) },
  make: { graphics() {
    created++;
    const cells = [];
    return {
      fillStyle(color, alpha) { assert.equal(alpha, 1); this.color = color; },
      fillRect(x, y, w, h) {
        assert.equal(w, 1); assert.equal(h, 1);
        assert.ok(Number.isInteger(x) && x >= 0 && x < 16);
        assert.ok(Number.isInteger(y) && y >= 0 && y < 16);
        cells.push([x, y, this.color]);
      },
      generateTexture(key, w, h) { assert.deepEqual([w, h], [16, 16]); textures.set(key, cells); },
      destroy() { destroyed++; }
    };
  } }
};
generateWeaponTextures(scene);
// Tiers 1-2 are generated; tiers 3-5 are loaded falchion/greatsword/greataxe PNGs.
assert.deepEqual([...textures.keys()], [...WEAPON_TEXTURES.slice(0, 2)]);
for (let tier = 1; tier <= 2; tier++) {
  const item = new TieredWeapon({}, 2, 3, tier);
  assert.equal(item.textureKey, WEAPON_TEXTURES[tier - 1]);
  assert.equal(item.spriteTextureKey, WEAPON_TEXTURES[tier - 1]);
  assert.equal(item.initialTexture, item.spriteTextureKey, 'texture selected before floor sprite initialization');
  assert.equal(item.spriteFrame, 0, 'every generated tier draws its own art');
  assert.equal(item.minDamage, tier);
  assert.equal(item.maxDamage, tier * 5);
  assert.equal(item.attackDelay, [0.8, 1, 1, 1.2, 1.4][tier - 1]);
  const pixels = weaponPixels(tier);
  assert.equal(pixels.length, 256, 'art occupies exactly one 16px tile');
  assert.deepEqual(pixels, weaponPixels(tier), 'art is deterministic');
  assert.ok(pixels.every(c => c === -1 || Number.isInteger(c) && c >= 0 && c <= 0xffffff));
  for (const corner of [0, 15, 240, 255]) assert.equal(pixels[corner], -1);
  assert.ok(pixels.filter(c => c !== -1).length >= 45, 'readable silhouette');
  assert.ok(new Set(pixels).size >= 8, 'shaded metal and contrasting hilt detail');
  silhouettes.add(pixels.map(c => c === -1 ? '.' : '#').join(''));
  const expected = pixels.flatMap((color, i) => color === -1 ? [] : [[i % 16, Math.floor(i / 16), color]]);
  assert.deepEqual(textures.get(item.textureKey), expected, 'generated sprite matches the pixel design');
}
// Tiers 3-5: falchion.png / greatsword.png / greataxe.png, decoded with only Node's standard library.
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
  assert.equal(width, 16); assert.equal(height, 16);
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
for (const [tier, file] of [[3, 'falchion.png'], [4, 'greatsword.png'], [5, 'greataxe.png']]) {
  const item = new TieredWeapon({}, 2, 3, tier);
  assert.equal(item.textureKey, WEAPON_TEXTURES[tier - 1]);
  assert.equal(item.spriteTextureKey, WEAPON_TEXTURES[tier - 1]);
  assert.equal(item.spriteFrame, 0, `${file} draws its loaded PNG art`);
  assert.equal(item.minDamage, tier);
  assert.equal(item.maxDamage, tier * 5);
  assert.equal(item.attackDelay, [0.8, 1, 1, 1.2, 1.4][tier - 1]);
  const pixels = pngPixels(`src/games/rogue0/assets/weapons/${file}`);
  const alphas = Array.from({ length: 256 }, (_v, i) => pixels[i * 4 + 3]);
  assert.ok(alphas.every(value => value === 0 || value === 255), 'no semi-transparent fringe');
  for (const corner of [0, 15, 240, 255]) assert.equal(alphas[corner], 0, `${file} corners are transparent`);
  const opaque = pixels.length / 4 - alphas.filter(value => value === 0).length;
  assert.ok(opaque >= 45, `${file} has a readable silhouette`);
  const colors = new Set();
  for (let i = 0; i < 256; i++) if (alphas[i] === 255) colors.add(pixels.readUInt32BE(i * 4) >> 8);
  assert.ok(colors.size >= 8, `${file} keeps shaded metal and contrasting hilt detail`);
  silhouettes.add(alphas.map(value => value === 0 ? '.' : '#').join(''));
}
assert.equal(silhouettes.size, 5, 'every weapon differs in shape, not just palette');
// Tiers 1-5 armor: cloth/leather/mail/scale/plate PNGs under their armor keys.
for (const [tier, file] of [[1, 'cloth-armor.png'], [2, 'leather-armor.png'], [3, 'mail-armor.png'], [4, 'scale-armor.png'], [5, 'plate-armor.png']]) {
  const armor = new TieredArmor({}, 2, 3, tier);
  assert.equal(armor.textureKey, ARMOR_TEXTURES[tier - 1]);
  assert.equal(armor.spriteTextureKey, ARMOR_TEXTURES[tier - 1]);
  assert.equal(armor.spriteFrame, 0, `${file} draws its loaded PNG art`);
  assert.equal(armor.protection(), 2 * tier);
  const pixels = pngPixels(`src/games/rogue0/assets/armor/${file}`);
  const alphas = Array.from({ length: 256 }, (_v, i) => pixels[i * 4 + 3]);
  assert.ok(alphas.every(value => value === 0 || value === 255), 'no semi-transparent fringe');
  for (const corner of [0, 15, 240, 255]) assert.equal(alphas[corner], 0, `${file} corners are transparent`);
  const opaque = pixels.length / 4 - alphas.filter(value => value === 0).length;
  assert.ok(opaque >= 45, `${file} has a readable silhouette`);
  const colors = new Set();
  for (let i = 0; i < 256; i++) if (alphas[i] === 255) colors.add(pixels.readUInt32BE(i * 4) >> 8);
  assert.ok(colors.size >= 6, `${file} keeps its dull material palette`);
}
generateWeaponTextures(scene);
assert.equal(created, 2, 'scene restarts reuse existing textures');
assert.equal(destroyed, created, 'temporary graphics are released');
textures.delete(WEAPON_TEXTURES[1]);
generateWeaponTextures(scene);
assert.equal(created, 3, 'a missing texture can be independently rebuilt');
assert.equal(destroyed, 3);
assert.throws(() => weaponPixels(3), RangeError, 'tier 3 is loaded PNG art, not generated');
assert.throws(() => weaponPixels(4), RangeError, 'tier 4 is loaded PNG art, not generated');
assert.throws(() => weaponPixels(5), RangeError, 'tier 5 is loaded PNG art, not generated');
assert.throws(() => weaponPixels(6), RangeError);
const source = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
assert.match(source, /generateWeaponTextures\(this\)/, 'scene registers weapon textures');
assert.match(source, /load\.image\("weapon-falchion", falchionArtUrl\)/, 'scene loads the falchion PNG');
assert.match(source, /load\.image\("weapon-greatsword", greatswordArtUrl\)/, 'scene loads the greatsword PNG');
assert.match(source, /load\.image\("weapon-greataxe", greataxeArtUrl\)/, 'scene loads the greataxe PNG');
assert.match(source, /load\.image\("armor-cloth", clothArmorArtUrl\)/, 'scene loads the cloth armor PNG');
assert.match(source, /load\.image\("armor-leather", leatherArmorArtUrl\)/, 'scene loads the leather armor PNG');
assert.match(source, /load\.image\("armor-mail", mailArmorArtUrl\)/, 'scene loads the mail armor PNG');
assert.match(source, /load\.image\("armor-scale", scaleArmorArtUrl\)/, 'scene loads the scale armor PNG');
assert.match(source, /load\.image\("armor-plate", plateArmorArtUrl\)/, 'scene loads the plate armor PNG');
assert.match(source, /from '\.\/assets\/weapons\/falchion\.png'/, 'falchion art lives in assets/weapons/');
assert.match(source, /from '\.\/assets\/armor\/cloth-armor\.png'/, 'armor art lives in assets/armor/');
assert.equal(fs.existsSync('src/games/rogue0/armorTextures.ts'), false, 'all armor tiers are loaded PNG art, not generated');
console.log('Weapon visuals: tier art, all five armor PNGs, sprite selection, unchanged stats, transparent pixels and texture lifecycle passed.');
