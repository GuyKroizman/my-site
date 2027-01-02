import assert from 'node:assert/strict';
import PF from 'pathfinding';
import { generateLabTextures, LAB_FRAMES } from '../src/games/rogue0/labVisuals.ts';
import { recordTestRun } from './rogue0-test-history.mjs';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { createGameContext, isModalOpen } from '../src/games/rogue0/context.ts';
import { generateMap, CELL_EXIT } from '../src/games/rogue0/mapgen.ts';
import { terrainFor } from '../src/games/rogue0/terrain.ts';
import { computeFOV } from '../src/games/rogue0/fov.ts';
import { floorMonsterRoster } from '../src/games/rogue0/monsterBalance.ts';
import { floorAllowsReinforcements } from '../src/games/rogue0/monsterReinforcements.ts';
import { advanceDialogue, scientistDialog, startDialogue } from '../src/games/rogue0/dialogue.ts';
import { actorOriginY, worldDepth } from '../src/games/rogue0/rendering.ts';
recordTestRun('laboratory');

const context = createGameContext();
context.heroNumber = 42;
assert.equal(context.floor, 0);
const { map, features, spawn, stairs } = generateMap(0);
const tiles = terrainFor(context);
tiles.restore(features);
const scientist = features.find(tile => tile.feature === 'scientist');
assert.ok(scientist && spawn && stairs);
assert.ok(features.every(tile => tiles.isBlocking(tile.x, tile.y)), 'props and fixed bars block movement');
assert.equal(floorAllowsReinforcements(0), false);
assert.ok(Object.values(floorMonsterRoster(0)).every(count => count === 0));
const view = computeFOV(map, spawn.x, spawn.y, 8, false, tiles);
assert.ok(view.has(`${scientist.x},${scientist.y}`), 'the scientist is visible through the bars');
const grid = new PF.Grid(map);
tiles.applyToPathGrid(grid);
const path = () => new PF.AStarFinder({ diagonalMovement: PF.DiagonalMovement.Always })
  .findPath(spawn.x, spawn.y, stairs.x, stairs.y, grid.clone());
assert.ok(path().length, 'the stairs are reachable without crossing the scientist');
grid.setWalkableAt(CELL_EXIT.x, CELL_EXIT.y, false);
assert.equal(path().length, 0, 'the opening is the only way out of the cell');

// Exercise the real scene conversation and inventory with just presentation
// and Phaser input replaced. The player has no sprite in this fixture.
const load = (file, bindings) => loadLogic(`src/games/rogue0/${file}.ts`, bindings);
const { Entity } = load('entity');
const { TieredWeapon } = load('items/tieredEquipment', { Entity });
const dungeon = { log: (_context, message) => context.messages.push(message) };
const sfx = { equip() {}, dialogPop() {}, dialogTick() {} };
const { default: BasicHero } = load('classes/basicHero', { Entity, dungeon, sfx, hasEffect: () => false });
class Hero extends BasicHero { bindInput() {} }
const player = context.player = new Hero(context);
context.entities.push(player);
Object.assign(player, spawn);
const { Scene0 } = load('scene0', { Phaser: { Scene: class {} }, dungeon, sfx,
  terrainFor, isModalOpen, actorOriginY, worldDepth, CELL_EXIT,
  startDialogue, advanceDialogue, scientistDialog, TieredWeapon });
{
  const textures = new Map();
  const lab = { textures: {
    exists: key => textures.has(key),
    createCanvas(key, width, height) {
      const frames = new Set();
      textures.set(key, frames);
      assert.deepEqual([width, height], [32 * (key === 'cellBars' ? 1 : LAB_FRAMES), 48]);
      return {
        getContext: () => ({
          createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData(image) {
            assert.equal(image.data.length, 32 * 48 * 4);
            assert.ok(image.data.includes(255));
          },
          fillRect(x, y, w, h) {
            assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
          }
        }),
        add(name, ...bounds) {
          assert.deepEqual(bounds, [0, Number(name) * 32, 0, 32, 48]);
          frames.add(name);
        },
        refresh() { assert.equal(frames.size, key === 'cellBars' ? 1 : LAB_FRAMES); }
      };
    }
  } };
  generateLabTextures(lab);
  assert.equal(textures.size, 5);
}
const scene = Object.create(Scene0.prototype);
scene.context = context;
let slide;
scene.add = { sprite: (x, y) => ({ x, y, height: 48, setOrigin(x, y) { this.originY = y; return this; }, setDepth() {}, destroy() {} }) };
scene.tweens = { add: options => { slide = options; } };
scene.openCell();
assert.equal(player.canAct(), false);
assert.equal(slide.targets.x, CELL_EXIT.x * 16);
assert.equal(slide.targets.height * slide.targets.scale, 24);
assert.equal(slide.targets.originY, actorOriginY(24));
assert.equal(Math.abs(slide.x - slide.targets.x), 16);
slide.onComplete();
assert.equal(player.canAct(), true);
assert.equal(player.suppression, 30);
assert.equal(player.maxSuppression, 100);
assert.equal(player.weapon, undefined);
const talk = () => scene.tryTalk(scientist.x, scientist.y);
talk();
assert.equal(context.dialog, undefined, 'cannot talk from the cell');
player.x = scientist.x;
player.y = scientist.y - 1;
talk();
assert.match(context.dialog.lines[0].text, /hero #42.*weapon/);
scene.advanceDialog();
assert.match(context.dialog.lines[context.dialog.index].text, /health.*antidote.*Good luck/);
assert.equal(player.weapon, undefined);
scene.advanceDialog();
assert.equal(context.dialog, undefined);
assert.ok(player.weapon instanceof TieredWeapon);
assert.equal(player.weapon.displayName, 'Dagger (Tier 1)');
assert.equal(player.weapon.level, 0);
assert.equal(player.weapon.identified, true);
assert.equal(player.receivedLabDagger, true);
const dagger = player.weapon;
player.weapon = undefined;
player.backpack.push(dagger);
talk();
scene.finishDialog();
assert.deepEqual(player.getAllItems(), [dagger], 'an empty slot cannot claim a second dagger');
console.log('Rogue0 laboratory: cell opening, path, visibility, safe population, numbered dialogue and one-time dagger passed');
