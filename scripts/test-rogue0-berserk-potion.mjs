import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('berserk-potion');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { SHOP_POOLS } from '../src/games/rogue0/store/shopStock.ts';
import { updateHeroBerserk } from '../src/games/rogue0/heroBerserkVisuals.ts';

const effects = loadLogic('src/games/rogue0/effects.ts', {
  spawnEntityFloatingText() {},
  dungeon: {},
});
const {
  berserkDamageBonusForLevel, createStrengthenedEffect, describeEffect, BERSERK_CRIT_BONUS,
} = effects;

const logs = [];
const removedEntities = [];
class EntityStub {
  init(context) { this.context = context; }
  removeItem(item) { this.removed.push(item); }
}
const berserkModule = loadLogic('src/games/rogue0/items/berserkPotion.ts', {
  Entity: EntityStub,
  removeEntity: (_context, item) => { removedEntities.push(item); },
  applyEffect: effects.applyEffect,
  createStrengthenedEffect: effects.createStrengthenedEffect,
  berserkDamageBonusForLevel: effects.berserkDamageBonusForLevel,
  BERSERK_CRIT_BONUS: effects.BERSERK_CRIT_BONUS,
  dungeon: { log: (_context, text) => { logs.push(text); } },
});
const BerserkPotion = berserkModule.default;
const BERSERK_POTION_DURATION = berserkModule.BERSERK_POTION_DURATION;

function setup(level) {
  const context = { simulationTime: 0, messages: [], player: undefined };
  const player = Object.assign(new EntityStub(), {
    context, type: 'player', level, effects: [], removed: [],
  });
  context.player = player;
  const potion = new BerserkPotion(context);
  return { context, player, potion };
}

// Damage scaling: the old flat +2 at low levels, then +1 every two levels.
assert.deepEqual(
  [1, 2, 3, 5, 9, 10, 19].map((level) => berserkDamageBonusForLevel(level)),
  [2, 2, 3, 4, 6, 6, 11],
  'berserk damage scales with hero level');
assert.equal(berserkDamageBonusForLevel(0), 2, 'sub-hero levels clamp to the level-1 bonus');
assert.equal(berserkDamageBonusForLevel(NaN), 2, 'a missing level falls back to +2');
assert.equal(BERSERK_CRIT_BONUS, 0.15, 'berserk adds fifteen critical percentage points');
assert.equal(BERSERK_POTION_DURATION, 25, 'berserk lasts 25 turns (up from 10)');
assert.match(new BerserkPotion({}).description, /25 turns/, 'the description states the duration');

// Drinking at level 9 installs a 25-turn Strengthened buff at +6 / +15% crit.
{
  const { player, potion } = setup(9);
  potion.equip();
  assert.deepEqual(player.removed, [potion], 'the flask leaves the backpack');
  assert.deepEqual(removedEntities, [potion], 'the flask leaves the world');
  assert.equal(player.effects.length, 1);
  const buff = player.effects[0];
  assert.equal(buff.id, 'strengthened');
  assert.equal(buff.duration, 25);
  assert.equal(buff.damageBonus, 6, 'level 9 rolls a +6 bonus');
  assert.equal(buff.critBonus, 0.15);
  assert.equal(describeEffect(buff),
    'Deals 6 bonus attack damage; critical chance +15%.',
    'the tooltip shows the rolled bonus');
  assert.ok(logs.some(line => line.includes('strong as a bear') && line.includes('+6')),
    'drinking announces the rolled bonus');
}

// The buff lasts the full 25 turns, then expires.
{
  const { context, player, potion } = setup(5);
  potion.equip();
  for (let turn = 1; turn <= 24; turn++) {
    context.simulationTime = turn;
    effects.tickEffects(player, context);
    assert.equal(player.effects.length, 1, `still berserk on turn ${turn}`);
  }
  context.simulationTime = 25;
  effects.tickEffects(player, context);
  assert.equal(player.effects.length, 0, 'berserk expires after 25 turns');
}

// A second flask refreshes duration, upgrades after levelling, and a weaker
// refresh never dilutes a stronger active buff.
{
  const { player } = setup(19);
  effects.applyEffect(player, createStrengthenedEffect(25, berserkDamageBonusForLevel(9), BERSERK_CRIT_BONUS));
  assert.equal(player.effects[0].damageBonus, 6);
  effects.applyEffect(player, createStrengthenedEffect(25, berserkDamageBonusForLevel(19), BERSERK_CRIT_BONUS));
  assert.equal(player.effects.length, 1, 'refreshing stacks no duplicate buff');
  assert.equal(player.effects[0].damageBonus, 11, 'levelling up mid-buff upgrades the bonus');
  effects.applyEffect(player, createStrengthenedEffect(25, 2, 0.15));
  assert.equal(player.effects[0].damageBonus, 11, 'a weaker flask never dilutes the buff');
  assert.equal(player.effects[0].critBonus, 0.15);
}

// The Scroll of Rage and the stronger potion have distinct halos.
{
  const { player, potion } = setup(5);
  const ScrollOfRage = loadLogic('src/games/rogue0/items/ScrollOfRage.ts', {
    Entity: EntityStub, removeEntity() {}, applyEffect: effects.applyEffect, createStrengthenedEffect,
  }).default;
  player.healthPoints = 10;
  player.sprite = { x: 8, y: 8, width: 16, height: 16, displayOriginX: 8, displayOriginY: 8,
    scaleX: 1, scaleY: 1, visible: true, alpha: 1, depth: 1 };
  const colors = [];
  let destroyed = false;
  const scene = { add: { graphics: () => ({
    clear() { colors.length = 0; return this; }, setVisible() { return this; }, setAlpha() {}, setDepth() {},
    lineStyle(_width, color) { colors.push(color); }, strokeEllipse() {},
    beginPath() {}, moveTo() {}, lineTo() {}, strokePath() {}, destroy() { destroyed = true; },
  }) } };
  const scroll = new ScrollOfRage(player.context);
  assert.match(scroll.description, /50 turns/);
  scroll.equip();
  assert.equal(player.effects[0].duration, 50);
  assert.equal(player.effects[0].critBonus, 0);
  updateHeroBerserk(scene, player, 0);
  assert.ok(colors.length > 0, 'the scroll alone draws a halo');
  const rageColors = [...colors];
  potion.equip();
  updateHeroBerserk(scene, player, 100);
  assert.ok(colors.length > 0);
  assert.notDeepEqual(colors, rageColors, 'the potion changes the halo color');
  const potionColors = [...colors];
  new ScrollOfRage(player.context).equip();
  updateHeroBerserk(scene, player, 200);
  assert.deepEqual(colors, potionColors, 'the stronger active bonus keeps its halo');
  effects.removeEffect(player, 'strengthened');
  updateHeroBerserk(scene, player, 300);
  assert.ok(destroyed, 'the halo disappears with the buff');
}

// The factory defaults are unchanged for other sources (the Brute's enrage):
// flat +2, no crit bonus, original 10-turn duration.
{
  const enrage = createStrengthenedEffect();
  assert.deepEqual([enrage.duration, enrage.damageBonus, enrage.critBonus], [10, 2, 0]);
  assert.equal(describeEffect(enrage), 'Deals 2 bonus attack damage.');
  assert.equal(describeEffect({ id: 'strengthened' }), 'Deals 2 bonus attack damage.',
    'a legacy effect without stored numbers reads as the old flat +2');
}

// Combat reads the stored numbers: scaled damage, and crits in the widened
// band between the base 10% and the berserk 25%.
{
  const { resolveAttack } = loadLogic('src/games/rogue0/combat.ts', {
    canSee: () => true,
    tiles: { getFeature: () => undefined, isGrassConcealed: () => false },
    hasEffect: (actor, id) => (actor.effects ?? []).some(effect => effect.id === id),
    createBleedingEffect: () => ({ id: 'bleeding' }),
  });
  const attacker = { type: 'player', x: 1, y: 1, effects: [], accuracy: 100,
    attack() { return 4; }, meleeAttack() { return 4; } };
  const target = { type: 'enemy', x: 2, y: 1, awareOfPlayer: true, visionRadius: 5,
    evasion: 0, resistance: {}, vulnerability: {}, protection: () => 0, onAttacked() {} };
  const context = { currentLevel: [[0]], messages: [], visibleTiles: new Set() };
  const random = Math.random;
  try {
    attacker.effects = [{ id: 'strengthened', damageBonus: 6, critBonus: 0.15 }];
    Math.random = () => 0.5;
    let result = resolveAttack(context, attacker, target);
    assert.equal(result.crit, false, 'a 0.5 roll does not crit even while berserk');
    assert.equal(result.damage, 10, 'base 4 + scaled bonus 6');
    Math.random = () => 0.2;
    result = resolveAttack(context, attacker, target);
    assert.equal(result.crit, true, 'a 0.2 roll crits only because of the berserk bonus');
    assert.equal(result.damage, 15, 'crit multiplies the bonused damage: round(10 * 1.5)');

    attacker.effects = [{ id: 'strengthened' }];
    Math.random = () => 0.2;
    result = resolveAttack(context, attacker, target);
    assert.equal(result.crit, false, 'a legacy effect keeps the base 10% crit chance');
    assert.equal(result.damage, 6, 'a legacy effect keeps the flat +2 fallback');

    attacker.effects = [];
    Math.random = () => 0.05;
    result = resolveAttack(context, attacker, target);
    assert.equal(result.crit, true, 'the base crit chance is unchanged without the buff');
    assert.equal(result.damage, 6, 'no bonus damage without the buff');
  } finally { Math.random = random; }
}

// Rarity: monster loot pools doubled in size, and shops stock berserk at
// half the weight of every other potion.
{
  const { Entity } = loadLogic('src/games/rogue0/entity.ts');
  Entity.prototype.init = function (context, x, y) { Object.assign(this, { context, x, y }); };
  const Monster = loadLogic('src/games/rogue0/monsters/monster.ts', {
    Entity, dungeon: { log() {}, getCurrentLevel: () => [[0]] },
    Phaser: { Math: { Between: () => 8 } },
  }).default;
  class Loot {}
  const Skeleton = loadLogic('src/games/rogue0/monsters/skelaton.ts',
    { Monster, BerserkPotion: Loot, playSkeletonDeath: () => false }).default;
  const Brute = loadLogic('src/games/rogue0/monsters/brute.ts',
    { Monster, BerserkPotion: Loot }).default;
  const context = { floor: 11, entities: [], messages: [], visibleTiles: new Set(), player: undefined };
  const skeleton = new Skeleton(context, 0, 0);
  assert.equal(skeleton.loot.length, 12, 'skeleton berserk drops are a 1-in-12 roll (was 1-in-6)');
  assert.equal(skeleton.loot.filter(item => item === Loot).length, 1);
  const brute = new Brute(context, 0, 0);
  assert.equal(brute.loot.length, 8, 'brute berserk drops are a 1-in-8 roll (was 1-in-4)');
  assert.equal(brute.loot.filter(item => item === Loot).length, 1);

  for (const row of [0, 1]) {
    const stocked = SHOP_POOLS[row].filter(entry => entry.kind === 'potion-berserk');
    assert.equal(stocked.length, 1, `shop row ${row} stocks berserk once`);
    assert.equal(stocked[0].weight, 0.5, `shop row ${row} stocks berserk at half weight`);
  }
}

// The potion stays wired into saves, the consumable catalogue and shops.
{
  const read = path => fs.readFileSync(path, 'utf8');
  assert.match(read('src/games/rogue0/saveRegistry.ts'), /BerserkPotion/);
  assert.match(read('src/games/rogue0/entity.ts'), /'Berserk Potion'/);
  assert.match(read('src/games/rogue0/store/shopItems.ts'), /'potion-berserk'/);
}

console.log('Rogue0 Berserk Potion: level-scaled damage, +15% crit, 25 turns, halved monster/shop rarity passed');
