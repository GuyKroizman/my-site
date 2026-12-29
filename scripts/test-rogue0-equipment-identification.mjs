import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('equipment-identification');
import assert from 'node:assert/strict';

import { loadLogic } from './lib/rogue0-logic-loader.mjs';
const load = (name, bindings) => loadLogic(`src/games/rogue0/${name}.ts`, bindings);

const tiles = load('tiles');
const {
  Entity, EQUIPMENT_IDENTIFY_USES, ARMOR_IDENTIFY_BLOWS, ARMOR_IDENTIFY_STEPS,
  ARMOR_IDENTIFY_ABSORBED_PER_TIER, WEAPON_IDENTIFY_HITS, WEAPON_IDENTIFY_STEPS
} = load('entity');
const hasEffect = (e, id) => (e.effects ?? []).some(effect => effect.id === id);
const removeEffect = (e, id) => { e.effects = (e.effects ?? []).filter(effect => effect.id !== id); };

let result = { hit: true, damage: 3, crit: false, surprise: false, damageType: 'physical', appliedEffects: [] };
const resolveAttack = () => result;
const removeEntity = () => {};
const fov = load('fov', tiles);

const dungeon = load('dungeon', {
  tiles, ...fov, hasEffect, removeEffect, resolveAttack, removeEntity,
  spawnEntityFloatingText() {}, applyEffect() {},
}).default;
dungeon.applyHitEffects = () => {};
dungeon.procArmorCurse = () => {};
dungeon.procWeaponCurse = () => {};

function setup() {
  tiles.clearAllFeatures();
  dungeon.currentLevel = Array.from({ length: 8 }, () => Array(10).fill(0));
  return { entities: [], messages: [], visibleTiles: new Set(), simulationTime: 1 };
}

function actor(ctx, type, x, y, hp = 20) {
  const e = Object.assign(new Entity(), {
    context: ctx, x, y, type, name: type, healthPoints: hp, effects: [],
    onHitEffects: () => [],
    takeDamage(n) { this.healthPoints -= n; },
  });
  ctx.entities.push(e);
  return e;
}

function gear(ctx, equipSlot, level = 2) {
  return Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot,
    name: equipSlot === 'weapon' ? 'Shortsword' : 'Mail Armor',
    tier: 2, level, identified: false,
    protection() { return equipSlot === 'armor' ? 2 * this.tier + this.tier * this.level : 0; },
  });
}

// Unknown gear shows level-zero stats, never the hidden upgrade's damage or
// reduced strength requirement. Armor currently absorbs a fixed amount.
const { TieredWeapon, TieredArmor } = load('items/tieredEquipment', { Entity });
for (let tier = 1; tier <= 5; tier++) {
  for (const Gear of [TieredWeapon, TieredArmor]) {
    const item = new Gear({ messages: [] }, undefined, undefined, tier);
    const stats = Gear === TieredWeapon
      ? `melee weapon deals ${tier}-${5 * tier} damage`
      : `armor absorbs ${2 * tier} physical damage`;
    const expected = `This tier-${tier} ${stats} and requires ${8 + 2 * tier} strength to use properly.`;
    for (const level of [0, 1, 2, 3, 6, 10]) {
      item.level = level;
      assert.equal(item.displayDescription, expected);
      assert.equal(item.level, level, 'describing an item must not change its upgrade');
      assert.equal(item.identified, false, 'describing an item must not identify it');
    }
    assert.ok(item.requiredStrength < item.baseRequiredStrength,
      'actual upgraded strength requirement remains lower than the displayed base requirement');
    item.cursed = true;
    assert.equal(item.displayDescription, expected, 'unknown curses stay hidden');
    item.curseScanned = true;
    assert.equal(item.displayDescription, expected, 'scanned curses add no description text');
    item.cursed = false;
    item.curseScanned = false;
    item.identified = true;
    assert.equal(item.displayDescription, item.baseDescription, 'identification reveals upgraded stats');
  }
}

// A landed swing teaches an unknown weapon; equipping alone never did.
{
  const ctx = setup();
  const player = actor(ctx, 'player', 1, 1, 40);
  const weapon = gear(ctx, 'weapon', 2);
  player.weapon = weapon;
  player.currentWeapon = () => weapon;
  ctx.player = player;
  const enemy = actor(ctx, 'enemy', 2, 1, 100);
  assert.equal(weapon.displayName, 'Shortsword ? (Tier 2)');
  for (let use = 1; use < WEAPON_IDENTIFY_HITS; use++) {
    dungeon.resolveAndApplyAttack(ctx, player, enemy, 0, 'physical');
    assert.equal(weapon.identified, false, `still unknown after ${use} swing(s)`);
    assert.equal(weapon.displayName, 'Shortsword ? (Tier 2)');
  }
  dungeon.resolveAndApplyAttack(ctx, player, enemy, 0, 'physical');
  assert.equal(weapon.identified, true, 'the final swing reveals the weapon');
  assert.equal(weapon.displayName, 'Shortsword +2 (Tier 2)');
  assert.ok(ctx.messages.some(message => message.startsWith('Identified: Shortsword')));
}

// A blow taken teaches unknown armor, after fewer blows than a weapon
// needs landed attacks. Misses never reach the learning hook.
{
  const ctx = setup();
  const player = actor(ctx, 'player', 1, 1, 40);
  const armor = gear(ctx, 'armor', 1);
  player.armor = armor;
  ctx.player = player;
  const enemy = actor(ctx, 'enemy', 2, 1, 100);

  result = { hit: false, damage: 0, absorbedDamage: 999, crit: false, surprise: false, damageType: 'physical', appliedEffects: [] };
  for (let i = 0; i < ARMOR_IDENTIFY_BLOWS + 2; i++) {
    dungeon.resolveAndApplyAttack(ctx, enemy, player, 0, 'physical');
  }
  assert.equal(armor.identified, false, 'missed attacks do not teach armor');
  assert.equal(armor.equipmentUses, 0);
  assert.equal(armor.armorAbsorbedDamage, 0, 'missed attacks absorb nothing');

  result = { hit: true, damage: 2, absorbedDamage: 0, crit: false, surprise: false, damageType: 'physical', appliedEffects: [] };
  for (let use = 1; use <= ARMOR_IDENTIFY_BLOWS; use++) {
    dungeon.resolveAndApplyAttack(ctx, enemy, player, 0, 'physical');
    assert.equal(armor.identified, use === ARMOR_IDENTIFY_BLOWS,
      `armor learns on blow ${use} of ${ARMOR_IDENTIFY_BLOWS}`);
  }
  assert.equal(armor.displayName, 'Mail Armor +1 (Tier 2)');
}

// Physical damage stopped by the worn armor teaches it too, scaled by tier:
// tier-2 armor must absorb twice the tier-1 total, so stronger enemies on
// deeper floors do not make identification easier.
{
  const ctx = setup();
  const player = actor(ctx, 'player', 1, 1, 40);
  const armor = gear(ctx, 'armor', 1); // Tier 2, protection 6
  player.armor = armor;
  ctx.player = player;
  const enemy = actor(ctx, 'enemy', 2, 1, 100);
  const required = ARMOR_IDENTIFY_ABSORBED_PER_TIER * armor.tier;

  // Reports far more stopped damage than this armor can stop; the dungeon
  // caps credit at the worn piece's own protection (6 per blow).
  result = { hit: true, damage: 0, absorbedDamage: 999, crit: false, surprise: false, damageType: 'physical', appliedEffects: [] };
  const cappedBlows = Math.ceil(required / armor.protection());
  for (let use = 1; use < cappedBlows; use++) {
    dungeon.resolveAndApplyAttack(ctx, enemy, player, 0, 'physical');
    assert.equal(armor.identified, false, `still unknown after ${use * armor.protection()} absorbed`);
  }
  dungeon.resolveAndApplyAttack(ctx, enemy, player, 0, 'physical');
  assert.equal(armor.identified, true, 'absorbed damage identifies armor before the blow count');
  assert.ok(cappedBlows < ARMOR_IDENTIFY_BLOWS, 'fixture absorbs faster than the blow route');
}

// Walking with a weapon in hand teaches it without landing any attacks.
{
  const ctx = { messages: [] };
  const weapon = Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot: 'weapon', name: 'Dagger',
    tier: 1, level: 2, identified: false,
  });
  for (let step = 1; step < WEAPON_IDENTIFY_STEPS; step++) {
    weapon.learnWeaponFromStep();
    assert.equal(weapon.identified, false, `still unknown after ${step} step(s)`);
  }
  weapon.learnWeaponFromStep();
  assert.equal(weapon.identified, true, 'the 200th step identifies a wielded weapon');
  assert.equal(weapon.displayName, 'Dagger +2 (Tier 1)');

  const armor = Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot: 'armor', name: 'Cloth Armor',
    tier: 1, level: 0, identified: false,
  });
  armor.learnWeaponFromStep();
  assert.equal(armor.identified, false, 'weapon steps never teach armor');
  assert.equal(armor.weaponStepsWalked, 0);
}

// Walking in armor teaches it without any combat at all.
{
  const ctx = { messages: [] };
  const armor = Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot: 'armor', name: 'Cloth Armor',
    tier: 1, level: 0, identified: false,
  });
  for (let step = 1; step < ARMOR_IDENTIFY_STEPS; step++) {
    armor.learnArmorFromStep();
    assert.equal(armor.identified, false, `still unknown after ${step} step(s)`);
  }
  armor.learnArmorFromStep();
  assert.equal(armor.identified, true, 'the 200th step identifies worn armor');
  assert.equal(armor.displayName, 'Cloth Armor (Tier 1)');

  const weapon = Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot: 'weapon', name: 'Dagger',
    tier: 1, level: 0, identified: false,
  });
  weapon.learnArmorFromStep();
  weapon.learnArmorFromAbsorbedDamage(999);
  assert.equal(weapon.identified, false, 'armor-only routes never teach weapons');
  assert.equal(weapon.armorStepsWalked, 0);
}

// Real walking routes count those steps: manual steps and auto-walk both
// end on the intended tile inside the worn armor.
{
  const walkCtx = setup();
  const fakeDungeon = {
    findPath: () => [[0, 0], [1, 0]],
    entityAtTile: () => undefined,
    isWalkableTile: () => true,
    openDoor: () => false,
    canEnterChasm: () => false,
    canStepBetween: () => true,
    moveEntityTo: (ctx, e, x, y) => { e.x = x; e.y = y; },
    log: () => {},
  };
  const nav = load('heroNavigation', {
    dungeon: fakeDungeon,
    hasEffect: () => false,
    isGrassConcealed: () => false,
    isModalOpen: () => false,
    actionCost: () => 1,
    suppressionDamageDuring: () => 0,
    hostileBodyAtTile: () => undefined,
    isHostile: () => false,
    pickupMessage: () => '',
    actorHasVisibleTile: () => false,
    actorIsConcealed: () => false,
  }).createHeroNavigation({
    dungeon: fakeDungeon,
    hasEffect: () => false,
    isGrassConcealed: () => false,
    isModalOpen: () => false,
    actionCost: () => 1,
    suppressionDamageDuring: () => 0,
  });
  const makeWalker = (armor, weapon) => Object.assign(new Entity(), {
    context: { entities: [], visibleTiles: new Set(), messages: walkCtx.messages },
    x: 0, y: 0, effects: [], armor, weapon,
    walkPath: [], inputBuffer: [], suppression: 100, healthPoints: 30,
    canAct: () => true, spendTurn() {}, currentWeapon: () => weapon,
    addItem: () => false, tryStepIntoChasm: () => false,
  });

  const manualArmor = gear(walkCtx, 'armor', 0);
  const manualHero = makeWalker(manualArmor);
  for (let i = 0; i < ARMOR_IDENTIFY_STEPS; i++) {
    nav.stepManually(manualHero, manualHero.x === 0 ? 1 : -1, 0);
  }
  assert.equal(manualArmor.armorStepsWalked, ARMOR_IDENTIFY_STEPS);
  assert.equal(manualArmor.identified, true, 'walking identifies armor with no combat at all');

  const autoArmor = gear(walkCtx, 'armor', 0);
  const autoHero = makeWalker(autoArmor);
  autoHero.walkPath = [{ x: 1, y: 0 }];
  autoHero.nextStepToward = (x, y) => nav.nextStepToward(autoHero, x, y);
  nav.stepAutoWalk(autoHero);
  assert.equal(autoArmor.armorStepsWalked, 1, 'an auto-walked tile counts as a step');

  const walkedWeapon = gear(walkCtx, 'weapon', 0);
  const weaponHero = makeWalker(undefined, walkedWeapon);
  nav.stepManually(weaponHero, 1, 0);
  assert.equal(walkedWeapon.weaponStepsWalked, 1, 'a manual step counts toward the wielded weapon');
  weaponHero.x = 0; weaponHero.y = 0;
  weaponHero.walkPath = [{ x: 1, y: 0 }];
  weaponHero.nextStepToward = (x, y) => nav.nextStepToward(weaponHero, x, y);
  nav.stepAutoWalk(weaponHero);
  assert.equal(walkedWeapon.weaponStepsWalked, 2, 'an auto-walked tile counts toward the wielded weapon');
}

// Only the currently wielded/worn slot learns; backpack gear stays unknown.
{
  const ctx = setup();
  const player = actor(ctx, 'player', 1, 1, 40);
  const weapon = gear(ctx, 'weapon', 2);
  const spare = gear(ctx, 'weapon', 2);
  player.weapon = weapon;
  player.currentWeapon = () => weapon;
  ctx.player = player;
  const enemy = actor(ctx, 'enemy', 2, 1, 100);
  for (let i = 0; i < WEAPON_IDENTIFY_HITS; i++) {
    dungeon.resolveAndApplyAttack(ctx, player, enemy, 0, 'physical');
  }
  assert.equal(weapon.identified, true);
  assert.equal(spare.identified, false, 'an unwielded weapon gains no familiarity');
  assert.equal(spare.equipmentUses, 0);
}

// Rings hide their type; recognizable artifacts still hide their upgrade.
{
  const ctx = { messages: [] };
  for (const [equipSlot, label] of [['ring', 'Ring'], ['artifact', 'Artifact']]) {
    const item = Object.assign(new Entity(), {
      context: ctx, type: 'item', equipSlot, name: equipSlot === 'ring' ? 'Ring of Haste' : 'Chalice of Nutrition',
      level: 2, identified: false,
    });
    assert.equal(item.isRecognizableEquipment, equipSlot === 'artifact');
    if (equipSlot === 'artifact') {
      assert.equal(item.displayName, `${item.name} ?`);
    } else {
      assert.match(item.displayName, new RegExp(`^${label} “.+” \\?$`));
      assert.doesNotMatch(item.displayName, new RegExp(item.name));
    }
    for (let use = 0; use < EQUIPMENT_IDENTIFY_USES; use++) item.learnEquipmentFromUse();
    assert.equal(item.identified, true, `${equipSlot} identifies through extended use`);
    assert.equal(item.displayName, `${item.name} +2`);
  }
}

console.log(`Rogue0 equipment identification: unknown gear hides upgrades; weapons after ${WEAPON_IDENTIFY_HITS} landed attacks or ${WEAPON_IDENTIFY_STEPS} walked steps, armor after ${ARMOR_IDENTIFY_BLOWS} blows, ${ARMOR_IDENTIFY_STEPS} walked steps, or ${ARMOR_IDENTIFY_ABSORBED_PER_TIER} absorbed damage per tier, rings/artifacts after ${EQUIPMENT_IDENTIFY_USES} uses; only equipped/worn gear learns passed`);
