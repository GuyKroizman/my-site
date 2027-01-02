import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('dungeon-theme');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dungeonTheme, WALL_TILE, THEME_TILE_SIZE, floorVariantFrame } from '../src/games/rogue0/dungeonTheme.ts';
const expected = [
  ...Array(4).fill('stone'), ...Array(5).fill('crypt'),
  ...Array(5).fill('sandstone'), ...Array(5).fill('crystal'),
  ...Array(6).fill('volcanic'),
];
// Each floor and both out-of-range fallbacks. This pure lookup has no revisit
// state; repeating the same assertions in reverse adds no coverage.
const floors = Array.from({ length: 25 }, (_, i) => i + 1);
for (const floor of [...floors, 0, 26]) {
  const prefix = expected[floor - 1] ?? 'stone';
  assert.deepEqual(dungeonTheme(floor), { tiles: `${prefix}-tiles`, wallFrame: WALL_TILE });
  assert.ok(fs.existsSync(`src/games/rogue0/assets/terrain/${prefix}-tiles.png`));
  // Floor and wall live in one sheet per theme; a second wall PNG is the
  // duplicate this layout was collapsed from.
  assert.ok(!fs.existsSync(`src/games/rogue0/assets/terrain/${prefix}-wall.png`));
}
const dungeon = fs.readFileSync('src/games/rogue0/dungeon.ts', 'utf8');
const scene = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
assert.ok(dungeon.includes('const theme = dungeonTheme(context.floor)'));
assert.ok(dungeon.includes('theme.tiles,') && dungeon.includes('theme.wallFrame'),
  'the tilemap and the wall tiles read the same theme sheet');
// scene0 derives one theme per sync and uses it for raised wall faces + decals.
assert.ok(scene.includes('const theme = dungeonThemeName(this.context.floor)'));
assert.ok(scene.includes('this.add.sprite(x * 16, y * 16, `${theme}-tiles`, WALL_TILE)'),
  'raised walls reuse the theme sheet instead of a second wall PNG');
assert.ok(scene.includes('this.syncWallDecal(key, x, y, theme, raised,'), 'decals follow every wall cell (with optional forced frame, e.g. floor-7 ritual mural)');
for (const theme of ['stone', 'crypt', 'sandstone', 'crystal', 'volcanic']) {
  const size = THEME_TILE_SIZE;
  const frames = 5;
  const image = fs.readFileSync(`src/games/rogue0/assets/terrain/${theme}-tiles.png`);
  assert.equal(image.readUInt32BE(16), frames * (size + 1) - 1);
  assert.equal(image.readUInt32BE(20), size);
}
assert.equal(THEME_TILE_SIZE, 32);
assert.equal(WALL_TILE, 1);
assert.deepEqual(new Set(floors.map(x => floorVariantFrame(x, 3))), new Set([0,2,3,4]));
for (const key of ['characters/hero-color', 'monsters/goblin', 'monsters/skeleton', 'monsters/cultist']) {
  const png = fs.readFileSync(`src/games/rogue0/assets/${key}.png`);
  assert.equal(png.readUInt32BE(16), 32);
  assert.equal(png.readUInt32BE(20), 44);
}
console.log('Dungeon themes: all 25 floors, region boundaries, fallbacks, atlas sizes and render wiring smoke checks passed');
