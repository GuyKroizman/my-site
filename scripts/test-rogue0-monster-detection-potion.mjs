import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('monster-detection-potion');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { SHOP_POOLS } from '../src/games/rogue0/store/shopStock.ts';
import { mindVisionRevealTiles, mindVisionSenses } from '../src/games/rogue0/actorVisibility.ts';

const effects = loadLogic('src/games/rogue0/effects.ts', {
  spawnEntityFloatingText() {},
  dungeon: {},
});

const logs = [];
const removed = [];
class EntityStub {
  init(context) { this.context = context; }
  removeItem(item) { this.removed.push(item); }
}
const detectionModule = loadLogic('src/games/rogue0/items/PotionOfMonsterDetection.ts', {
  Entity: EntityStub,
  removeEntity: (_context, item) => { removed.push(item); },
  applyEffect: effects.applyEffect,
  createMindVisionEffect: effects.createMindVisionEffect,
  mindVisionSenses,
  dungeon: { log: (_context, text) => { logs.push(text); } },
});
const PotionOfMonsterDetection = detectionModule.default;
const MONSTER_DETECTION_POTION_DURATION = detectionModule.MONSTER_DETECTION_POTION_DURATION;

const context = { simulationTime: 0, messages: [], player: undefined,
  // One sensed monster among unsensed company: the drink log counts only it.
  entities: [
    { type: 'enemy', healthPoints: 5, x: 9, y: 9 },
    { type: 'enemy', healthPoints: 0, x: 1, y: 1 },
    { type: 'enemy', healthPoints: 5, x: 2, y: 2, isDecoy: true },
    { type: 'enemy', healthPoints: 5, x: 3, y: 3, hiddenFromMindVision: true },
    { type: 'item', healthPoints: 0, x: 4, y: 4 },
  ] };
const player = Object.assign(new EntityStub(), {
  context, type: 'player', effects: [], removed: [],
});
context.player = player;
const potion = new PotionOfMonsterDetection(context);
assert.equal(potion.name, 'Potion of Monster Detection');
assert.equal(potion.equipSlot, 'consumable');
assert.equal(potion.consumable, true);
assert.match(potion.description, /clearing the 3x3 around each one as it moves, for 75 turns/);
assert.match(potion.description, /Wraiths cannot be sensed/);
assert.equal(MONSTER_DETECTION_POTION_DURATION, 75);

// Drinking the flask consumes it and grants seventy-five turns of Mind Vision.
potion.equip();
assert.deepEqual(player.removed, [potion], 'the flask leaves the backpack');
assert.deepEqual(removed, [potion], 'the flask leaves the world');
assert.equal(player.effects.length, 1);
const sight = player.effects[0];
assert.equal(sight.id, 'mind-vision');
assert.equal(sight.duration, 75);
assert.ok(logs.some(line => line.includes('sense minds stirring')), 'drinking is announced');
assert.ok(logs.some(line => line.includes('sense 1 living monster on this floor')),
  'drinking reports the sensed count (dead, decoys, wraiths and items excluded)');
assert.match(effects.describeEffect(sight), /living monsters and the tiles around them through fog/);
assert.match(effects.describeEffect(sight), /Wraiths cannot be sensed/);

// A second flask refreshes the sense without stacking a duplicate buff.
effects.applyEffect(player, effects.createMindVisionEffect(75));
assert.equal(player.effects.length, 1, 'refreshing stacks no duplicate buff');
assert.equal(player.effects[0].duration, 75);

// The sense lasts the full seventy-five turns of world time, then expires.
for (let turn = 1; turn <= 74; turn++) {
  context.simulationTime = turn;
  effects.tickEffects(player, context);
  assert.equal(player.effects.length, 1, `still sensing on turn ${turn}`);
}
context.simulationTime = 75;
effects.tickEffects(player, context);
assert.equal(player.effects.length, 0, 'the potion expires after 75 turns');

// Mind Vision senses living monsters through walls and fog, but never items,
// the dead, illusory decoys, or monsters hidden from the sense. Instead of
// markers, it clears the fog on the 3x3 around each sensed monster (the
// footprint expanded by one tile), recomputed each turn so the window
// follows monsters as they move.
const enemy = { type: 'enemy', healthPoints: 5, x: 9, y: 9 };
assert.equal(mindVisionSenses(enemy), true, 'a living monster is sensed wherever it stands');
assert.equal(mindVisionSenses({ ...enemy, healthPoints: 0 }), false, 'the dead are not sensed');
assert.equal(mindVisionSenses({ ...enemy, type: 'item' }), false, 'items are not sensed');
assert.equal(mindVisionSenses({ ...enemy, isDecoy: true }), false, 'a mirror-image decoy is not sensed');
assert.equal(mindVisionSenses({ ...enemy, hiddenFromMindVision: true }), false,
  'a monster hidden from the sense is not sensed');
assert.equal(mindVisionSenses({ type: 'enemy', x: 1, y: 1 }), false, 'no health record means not living');

const revealed = mindVisionRevealTiles([enemy]);
assert.equal(revealed.size, 9, 'a monster clears exactly its surrounding 3x3');
for (const key of ['8,8', '9,9', '10,10']) assert.ok(revealed.has(key), `${key} is cleared`);
for (const key of ['7,9', '9,11', '11,9']) assert.equal(revealed.has(key), false, `${key} stays fogged`);

// The window follows the monster: recomputing after a move clears the new
// surroundings and no longer covers the tiles it left behind.
const moved = mindVisionRevealTiles([{ ...enemy, x: 12, y: 9 }]);
assert.ok(moved.has('13,9') && moved.has('11,8'), 'the new surroundings clear after the monster moves');
assert.equal(moved.has('8,9'), false, 'tiles the monster left return to fog');

// Overlapping windows merge; wide monsters clear their whole footprint ring.
assert.equal(mindVisionRevealTiles([enemy, { ...enemy, x: 10 }]).size, 12,
  'neighbouring 3x3 windows merge without duplicates');
const boss = { type: 'enemy', healthPoints: 5, x: 10, y: 10,
  // Centre-anchored 3x3 like the Writhing Maw: the anchor cell is index (1,1).
  footprint: { width: 3, height: 3, originX: 1, originY: 1 } };
const bossReveal = mindVisionRevealTiles([boss]);
assert.equal(bossReveal.size, 25, 'a 3x3 monster clears its footprint plus one tile');
assert.ok(bossReveal.has('8,8') && bossReveal.has('12,12'), 'the ring around the footprint clears');
assert.equal(bossReveal.has('7,10'), false, 'tiles past the ring stay fogged');

// Unsensed or positionless actors clear nothing.
for (const actor of [
  { ...enemy, healthPoints: 0 },
  { ...enemy, type: 'item' },
  { ...enemy, type: 'player' },
  { ...enemy, isDecoy: true },
  { ...enemy, hiddenFromMindVision: true },
  { type: 'enemy', healthPoints: 5 },
]) {
  assert.equal(mindVisionRevealTiles([actor]).size, 0, 'unsensed or positionless actors clear no tiles');
}

// The real Wraith is the spectral exemption: a prototype getter, so restored
// saves keep it without any saved flag.
class MonsterStub {}
const Wraith = loadLogic('src/games/rogue0/monsters/wraith.ts', {
  Monster: MonsterStub,
  createWeakenedEffect: () => ({}),
  WRAITH_TEXTURE: 'wraith',
  generateWraithTexture() {},
}).default;
const wraith = Object.create(Wraith.prototype);
assert.equal(wraith.hiddenFromMindVision, true, 'wraiths slip past Mind Vision');
assert.equal(mindVisionSenses({ ...enemy, hiddenFromMindVision: wraith.hiddenFromMindVision }), false);
assert.equal(mindVisionRevealTiles([{ ...enemy, hiddenFromMindVision: wraith.hiddenFromMindVision }]).size, 0,
  'a wraith clears no window');

// The potion is wired into the drop table, saves, the consumable catalogue
// and shops; without these it could never reach the player.
const read = path => fs.readFileSync(path, 'utf8');
assert.match(read('src/games/rogue0/scene0.ts'), /\[PotionOfMonsterDetection,\s*\d+\]/);
assert.match(read('src/games/rogue0/scene0.ts'), /mindVisionRevealTiles\(/, 'scene0 clears fog through the shared reveal tiles');
assert.doesNotMatch(read('src/games/rogue0/scene0.ts'), /mindMarkers/, 'the old marker layer is gone');
assert.match(read('src/games/rogue0/saveRegistry.ts'), /'item:potion-of-monster-detection': PotionOfMonsterDetection/);
assert.match(read('src/games/rogue0/entity.ts'), /'Potion of Monster Detection'/);
assert.match(read('src/games/rogue0/entity.ts'), /get hiddenFromMindVision\(\): boolean \{ return false; \}/);
assert.match(read('src/games/rogue0/store/shopItems.ts'), /'potion-monster-detection'/);
assert.match(read('src/games/rogue0/store/shopStock.ts'), /'monster-detection'/);
for (const row of [0, 1]) {
  const stocked = SHOP_POOLS[row].filter(entry => entry.kind === 'potion-monster-detection');
  assert.equal(stocked.length, 1, `shop row ${row} stocks monster detection once`);
}

console.log('Potion of Monster Detection: 75-turn Mind Vision 3x3 reveal following sensed monsters, consumed on use, wraith/decoy exemptions, loot/save/shop wiring passed');
