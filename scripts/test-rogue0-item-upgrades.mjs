import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('item-upgrades');
import assert from 'node:assert/strict';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';
import fs from 'node:fs';
import { inflateSync } from 'node:zlib';

import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
const { Entity, upgrade, identify, removeEntity, saveConsumableKnowledge, restoreConsumableKnowledge,
  rememberIdentifiedWandTypes, EQUIPMENT_IDENTIFY_USES, ARMOR_IDENTIFY_BLOWS,
  WEAPON_IDENTIFY_HITS } = load('src/games/rogue0/entity.ts', load('src/games/rogue0/rendering.ts'));
// Every category keeps its floor texture/frame/tint before and after identification.
for (const equipSlot of ['weapon', 'armor', 'ring', 'artifact', 'consumable', 'junk']) {
  for (const textureKey of [undefined, 'custom-item']) {
    for (const identified of [false, true]) {
      const item = Object.assign(new Entity(), {
        type: 'item', equipSlot, textureKey, identified, tile: 123, tint: 0xabc123,
      });
      let rendered;
      const sprite = { x: 32, y: 48, scale: 1, setScale(value) { this.scale = value; }, setOrigin() {}, setDepth() {} };
      item.init({
        map: { tileToWorldX: x => x * 16, tileToWorldY: y => y * 16 },
        scene: { add: { sprite(...args) { rendered = args; return sprite; } }, tweens: { add() {} } },
      }, 2, 3);
      assert.deepEqual(rendered, [32, 48, item.spriteTextureKey, item.spriteFrame]);
      assert.equal(sprite.scale, equipSlot === "ring" && !textureKey ? 0.5 : 1);
      assert.equal(sprite.tint, item.tint);
      assert.equal(item.identified, identified, 'drawing must not identify an item');
    }
  }
}
// Inventory/quickslot artwork is exercised by their presentation suites.
// Upgrading reveals physical stats, but must not identify the curse status.
const unknownGear = Object.assign(new Entity(), {
  context: { messages: [] }, type: 'item', equipSlot: 'weapon',
  name: 'Secret Sword', identified: false, level: 2, maxLevel: 3,
});
upgrade(unknownGear);
assert.equal(unknownGear.level, 3);
assert.equal(unknownGear.identified, false);
assert.equal(unknownGear.context.messages[0], `${unknownGear.displayName} upgraded.`);
upgrade(unknownGear);
assert.equal(unknownGear.context.messages[0], `${unknownGear.displayName} is already at its maximum level.`);
unknownGear.identified = true;
unknownGear.level = 1;
upgrade(unknownGear);
assert.equal(unknownGear.context.messages[0], 'Secret Sword upgraded to level 2.');

let maximum = false;
const Phaser = { Math: { Between: (min, max) => maximum ? max : min } };
const dungeon = { log(context, text) { context.messages.push(text); } };
const bindings = { Entity, upgrade, identify, removeEntity, Phaser, dungeon };
const itemClass = (name, extra = {}) => load(`src/games/rogue0/items/${name}.ts`, { ...bindings, ...extra }).default;
const { TieredWeapon, TieredArmor } = load('src/games/rogue0/items/tieredEquipment.ts', bindings);
// Strength is permanent progression, independent of XP and attack buffs.
const { actionCost } = load('src/games/rogue0/timing.ts');
const Hero = load('src/games/rogue0/classes/basicHero.ts', {
  Entity, dungeon, sfx: { levelUp() {} },
}).default;
// Unknown names remain stable across instances and state changes; identical
// unknown consumables merge even when the backpack is already full.
const unknownItem = (name = 'Healing Potion') => Object.assign(new Entity(), {
  type: 'item', equipSlot: 'consumable', name, identified: false,
});
const firstUnknown = unknownItem();
const secondUnknown = unknownItem();
const label = firstUnknown.displayName;
assert.match(label, /^Potion “.+”$/);
assert.doesNotMatch(label, /Healing/);
assert.equal(secondUnknown.displayName, label);
assert.notEqual(unknownItem('Poison Potion').displayName, label);
secondUnknown.level = 2;
secondUnknown.x = 8;
secondUnknown.count = 3;
assert.equal(secondUnknown.displayName, label);
secondUnknown.level = 0;
const stackContext = { entities: [secondUnknown] };
const stackHero = {
  backpack: [firstUnknown], capacity: 1, context: stackContext,
  refreshUI() {},
};
assert.equal(Hero.prototype.addItem.call(stackHero, secondUnknown), true);
assert.equal(stackHero.backpack.length, 1);
assert.equal(firstUnknown.count, 4);
assert.equal(firstUnknown.displayName, label);
assert.equal(firstUnknown.identified, false);
assert.equal(stackContext.entities.length, 0);
stackContext.messages = [];
stackContext.entities.push(unknownItem('Poison Potion'));
assert.equal(Hero.prototype.addItem.call(stackHero, stackContext.entities[0]), false);
assert.equal(firstUnknown.count, 4, 'different unknown kinds must not merge');
firstUnknown.identified = true;
assert.equal(firstUnknown.displayName, 'Healing Potion');

const strengthContext = {
  messages: [], entities: [],
  scene: { input: { on() {}, keyboard: { on() {} } } },
};
const hero = new Hero(strengthContext);
strengthContext.player = hero;
assert.equal(hero.strength, 10);
const attackBefore = hero.baseAttack;
const strengthPotion = new (itemClass('PotionOfStrength'))(strengthContext);
hero.removeItem = () => {};
strengthPotion.equip();
assert.equal(hero.strength, 11);
assert.equal(hero.baseAttack, attackBefore, 'Strength is not raw attack');
hero.gainXp(hero.xpForNextLevel());
assert.equal(hero.strength, 11, 'XP must not increase Strength');
const heavy = new TieredWeapon(strengthContext, undefined, undefined, 3);
heavy.identified = true;
hero.weapon = heavy;
assert.equal(heavy.requiredStrength, 14);
assert.equal(hero.strengthDeficit(heavy), 3);
assert.equal(hero.effectiveAccuracy, hero.accuracy / 1.2 ** 3);
assert.equal(actionCost(hero, 'attack', 0.75), 0.75 * 1.2 ** 3);
assert.equal(actionCost(hero, 'move'), 1, 'weapon weight does not slow walking');
assert.equal(actionCost(hero, 'use'), 1);
for (const [level, requirement] of [[0,14], [1,13], [2,13], [3,12], [5,12], [6,11], [10,10]]) {
  heavy.level = level;
  assert.equal(heavy.requiredStrength, requirement);
  assert.equal(heavy.tier, 3, 'upgrading never changes tier');
}
heavy.level = 0;
assert.match(heavy.strengthDescription(hero.strength), /Under-strength by 3/);
heavy.identified = false;
assert.match(heavy.strengthDescription(hero.strength), /Under-strength by 3/, 'physical requirements are visible before identification');
heavy.identified = true;
hero.strength = 14;
assert.equal(actionCost(hero, 'attack', 0.75), 0.75);
assert.equal(hero.effectiveAccuracy, hero.accuracy);
hero.strength = 10;
const heavyArmor = new TieredArmor(strengthContext, undefined, undefined, 2);
hero.armor = heavyArmor;
hero.evasion = 20;
assert.equal(hero.effectiveEvasion, 20 / 1.2 ** 2);
assert.equal(actionCost(hero, 'move'), 1.2 ** 2);
hero.effects = [{ id: 'haste' }];
assert.equal(actionCost(hero, 'move'), 1.2 ** 2 / 2);
assert.equal(actionCost(hero, 'wait'), 1, 'weight does not change world-time ticks');
assert.equal(new Entity().requiredStrength, 0, 'nonphysical items are exempt');
const { resolveAttack } = load('src/games/rogue0/combat.ts', { hasEffect: () => false });
const defender = Object.assign(new Entity(), {
  name: 'Target', attack: () => 1, protection: () => 0,
});
const oldRandom = Math.random;
try {
  Math.random = () => 0.7;
  hero.strength = 10;
  assert.equal(resolveAttack(strengthContext, hero, defender).hit, false,
    'combat actually uses under-strength accuracy');
  hero.strength = 14;
  assert.equal(resolveAttack(strengthContext, hero, defender).hit, true,
    'meeting the requirement restores accuracy');
} finally {
  Math.random = oldRandom;
}

const Wand = itemClass('wand');
const ScrollOfUpgrade = itemClass('ScrollOfUpgrade', { Wand });
const Ring = itemClass('ring');
// Wands have distinct, stable aliases and identification is knowledge of a type,
// not a single copy. This also covers browser persistence and legacy local flags.
{
  const types = ['WandOfFirebolt', 'WandOfFrost', 'WandOfLightning'].map(name => itemClass(name, { Wand }));
  const ctx = { messages: [] };
  const originals = types.map(Type => new Type(ctx));
  const labels = originals.map(item => item.unidentifiedName);
  assert.equal(new Set(labels).size, types.length, 'different wand types never share an alias');
  for (const [i, Type] of types.entries()) {
    const copy = new Type(ctx);
    copy.level = 3; copy.charges = 0; copy.x = 9; copy.y = 7;
    assert.equal(copy.unidentifiedName, labels[i], 'upgrades, charges and floor locations never change a type alias');
    assert.equal(copy.spriteTextureKey, originals[i].textureKey, 'wand labels never replace the actual texture');
  }
  const Lightning = types[2];
  const sibling = new Lightning(ctx);
  sibling.level = 2;
  const offFloor = new Lightning(ctx); offFloor.x = 3; offFloor.y = 8;
  assert.equal(sibling.identified, false);
  for (let zap = 1; zap <= 15; zap++) {
    originals[2].refill();
    originals[2].damage();
    assert.equal(originals[2].equipmentUses, zap, 'each zap counts as one use');
    assert.equal(originals[2].identified, zap === 15, `wand identifies on zap 15, not ${zap < 15 ? zap : 'later'}`);
    assert.equal(sibling.identified, zap === 15, 'copies learn the type at the same threshold');
  }
  for (const copy of [originals[2], sibling, offFloor, new Lightning(ctx)]) assert.equal(copy.identified, true);
  assert.equal(sibling.displayName, 'Wand of Lightning +2');
  assert.equal(originals[0].identified, false);
  assert.equal(originals[1].identified, false);
  assert.equal(new Lightning({ messages: [] }).identified, false, 'separate runs do not share knowledge');
  const { encodeGraph, decodeGraph } = load('src/games/rogue0/saveCodec.ts');
  const registry = Object.fromEntries(types.map((Type, i) => [`wand${i}`, Type]));
  const state = { items: [...originals, sibling, offFloor], knowledge: saveConsumableKnowledge(ctx) };
  const loadedContext = { messages: [] };
  const restored = decodeGraph(JSON.parse(JSON.stringify(encodeGraph(state, registry))), registry,
    item => { item.context = loadedContext; });
  restoreConsumableKnowledge(loadedContext, restored.knowledge);
  assert.equal(restored.items[3].identified, true);
  assert.equal(restored.items[4].identified, true);
  assert.equal(new Lightning(loadedContext).identified, true, 'future finds stay identified after reload');
  assert.equal(restored.items[0].identified, false);
  assert.deepEqual(restored.items.slice(0, 3).map(item => item.unidentifiedName), labels);
  // Old saves recorded identification only on the original instance. A known
  // copy on another floor must seed the shared knowledge without log spam.
  const legacyContext = { messages: [] };
  const known = new Lightning(legacyContext); known.identified = true;
  const unknown = new Lightning(legacyContext);
  restoreConsumableKnowledge(legacyContext, { appearances: [], known: [] });
  rememberIdentifiedWandTypes(legacyContext, [unknown, known]);
  assert.equal(unknown.identified, true);
  assert.equal(new Lightning(legacyContext).identified, true);
  assert.deepEqual(legacyContext.messages, []);
}
// Scrolls always request a target, even with one eligible item. Opening the
// picker spends one stacked scroll and reveals it; cancelling does not refund
// it. Confirmation upgrades only the chosen item and spends a turn.
{
  const TargetHero = load('src/games/rogue0/classes/basicHero.ts', { Entity, dungeon, Wand }).default;
  const { InventoryWindow } = load('src/games/rogue0/inventoryWindow.ts', { Wand });
  const ctx = { messages: [], entities: [], scene: { input: { enabled: true } } };
  let ready = true, spent = 0;
  const sword = new TieredWeapon(ctx);
  const scroll = new ScrollOfUpgrade(ctx);
  scroll.count = 3;
  const owned = [sword, scroll];
  ctx.entities = [...owned];
  const player = Object.assign(Object.create(TargetHero.prototype), {
    context: ctx, weapon: sword, canAct: () => ready, getAllItems: () => owned,
    spendTurn(action) { assert.equal(action, 'use'); spent++; ready = false; },
    refreshUI() {}, removeItem(item) {
      if (item.count > 1) item.count--;
      else owned.splice(owned.indexOf(item), 1);
    },
  });
  ctx.player = player;
  const picker = new InventoryWindow({}, ctx);
  picker.render = () => {};
  picker.clearObjects = () => {};
  assert.equal(player.useItem(scroll), false);
  assert.equal(picker.targetedItem, scroll, 'single eligible item still opens selection');
  assert.equal(picker.isOpen(), true);
  assert.equal(sword.level, 0);
  assert.equal(scroll.count, 2, 'opening the picker spends a copy immediately');
  assert.equal(scroll.identified, true, 'using the scroll reveals its type even if the picker is cancelled');
  assert.equal(spent, 0, 'opening the picker does not spend a turn');
  picker.dismiss();
  assert.equal(scroll.count, 2, 'cancelling does not spend another copy');
  assert.equal(spent, 0);
  const backpackSword = new TieredWeapon(ctx, undefined, undefined, 2);
  owned.push(backpackSword);
  player.useItem(scroll);
  picker.openMenu(backpackSword);
  assert.equal(backpackSword.level, 1, 'selected backpack item is upgraded');
  assert.equal(sword.level, 0, 'equipped weapon is not chosen automatically');
  assert.equal(scroll.count, 1);
  assert.ok(ctx.entities.includes(scroll), 'remaining stacked scroll stays live');
  assert.equal(scroll.identified, true);
  assert.equal(spent, 1);
  assert.equal(picker.isOpen(), false);
  assert.equal(scroll.useOnItem(sword), false, 'cannot confirm outside your turn');
  ready = true;
  assert.equal(scroll.canTargetItem(new TieredWeapon(ctx)), false, 'unowned items rejected');
  assert.equal(scroll.canTargetItem(scroll), false);
  backpackSword.maxLevel = backpackSword.level;
  assert.equal(scroll.useOnItem(backpackSword), false, 'capped items do not waste scrolls');
  sword.maxLevel = sword.level;
  assert.equal(player.useItem(scroll), false);
  assert.equal(picker.isOpen(), false, 'no eligible targets keeps picker closed');
  assert.equal(scroll.count, 1);
  assert.equal(spent, 1);
  sword.maxLevel = Infinity;
  player.useItem(scroll);
  picker.openMenu(sword);
  assert.equal(sword.level, 1);
  assert.equal(spent, 2);
  assert.ok(!owned.includes(scroll) && !ctx.entities.includes(scroll), 'last scroll is removed');
  ready = true;
  assert.equal(scroll.useOnItem(sword), false, 'spent scroll cannot be reused');
  const wand = new (itemClass('WandOfFrost', { Wand }))(ctx);
  const ring = new (itemClass('RingOfMight', { Ring }))(ctx);
  const artifact = Object.assign(new Entity(), { equipSlot: 'artifact' });
  owned.push(wand, ring, artifact);
  assert.equal(scroll.canTargetItem(wand), true, 'backpack wands are eligible');
  assert.equal(scroll.canTargetItem(ring), true, 'rings are eligible');
  assert.equal(scroll.canTargetItem(artifact), false, 'artifacts retain their own progression');
}
const equipment = [
  ['scrolloffireball', 1, 4], ['scrolloflightning', 1, 2],
];
function contextFor(target) {
  const context = target.context;
  const items = [target];
  context.entities = [];
  context.player = {
    weapon: target.equipSlot === 'weapon' ? target : undefined,
    armor: target.equipSlot === 'armor' ? target : undefined,
    canAct: () => true, getAllItems: () => items,
    removeItem(item) { items.splice(items.indexOf(item), 1); },
    spendTurn(action) { assert.equal(action, 'use'); }, refreshUI() {},
  };
  return items;
}
for (const [name, min, max] of equipment) {
  const item = new (itemClass(name))({ messages: [] });
  const items = contextFor(item);
  for (let level = 0; level <= 3; level++) {
    assert.equal(item.level, level, name);
    const maxGain = 1;
    assert.ok(item.displayDescription.includes(`between ${min + level} and ${max + maxGain * level} damage`), name);
    maximum = false; assert.equal(item.damage(), min + level, name);
    maximum = true; assert.equal(item.damage(), max + maxGain * level, name);
    if (item.range()) assert.ok(item.displayDescription.includes(`Range is ${item.range()} tiles`));
    if (level === 0) {
      const scroll = new ScrollOfUpgrade(item.context); items.push(scroll);
      assert.equal(scroll.useOnItem(item), true);
    } else if (level === 1) {
      const scroll = new ScrollOfUpgrade(item.context); items.push(scroll);
      assert.equal(scroll.useOnItem(item), true);
    } else if (level === 2) upgrade(item);
  }
  identify(item);
  assert.equal(item.context.messages[0], `Identified: ${item.name}`);
}
// Tiered weapons and armor also show only base stats when unknown.
{
  const item = new TieredWeapon({ messages: [] }, undefined, undefined, 1);
  item.identified = false;
  item.level = 6;
  assert.equal(item.displayDescription,
    'This tier-1 melee weapon deals 1-5 damage and requires 10 strength to use properly.');
  assert.equal(item.level, 6);
  assert.equal(item.requiredStrength, 7);
  const armor = new TieredArmor({ messages: [] }, undefined, undefined, 1);
  armor.identified = false;
  armor.level = 6;
  assert.equal(armor.displayDescription,
    'This tier-1 armor absorbs 2 physical damage and requires 10 strength to use properly.');
  assert.equal(armor.protection(), 8, 'description does not alter actual protection');
}

// Every physical weapon and armor uses tier-sensitive upgrade gains.
// Scroll spell damage must keep its separate flat curve (tested above).
for (let tier = 1; tier <= 5; tier++) {
  const item = new TieredWeapon({ messages: [] }, undefined, undefined, tier);
  item.identified = true;
  for (let level = 0; level <= 5; level++) {
    assert.equal(item.level, level);
    maximum = false; assert.equal(item.damage(), tier + level);
    maximum = true; assert.equal(item.damage(), 5 * tier + (tier + 1) * level);
    assert.ok(item.baseDescription.includes(`between ${tier + level} and ${5 * tier + (tier + 1) * level} damage`));
    upgrade(item);
    assert.equal(item.tier, tier);
  }
  const armor = new TieredArmor({ messages: [] }, undefined, undefined, tier);
  for (let level = 0; level <= 5; level++) {
    assert.equal(armor.protection(), 2 * tier + tier * level);
    assert.ok(armor.baseDescription.includes(`Absorbs ${2 * tier + tier * level} physical damage`));
    upgrade(armor);
    assert.equal(armor.tier, tier);
  }
}
// Unknown physical gear hides its upgrade level until combat use identifies it.
{
  const context = { messages: [] };
  const weapon = Object.assign(new Entity(), {
    context, type: 'item', equipSlot: 'weapon', name: 'Shortsword', tier: 2, level: 2,
    identified: false,
  });
  assert.equal(weapon.displayName, 'Shortsword ? (Tier 2)', 'upgrade level stays hidden');
  for (let use = 1; use < WEAPON_IDENTIFY_HITS; use++) {
    weapon.learnEquipmentFromUse();
    assert.equal(weapon.identified, false, `still unknown after ${use} use(s)`);
    assert.equal(weapon.displayName, 'Shortsword ? (Tier 2)');
  }
  weapon.learnEquipmentFromUse();
  assert.equal(weapon.identified, true, 'enough combat use identifies the weapon');
  assert.equal(weapon.displayName, 'Shortsword +2 (Tier 2)', 'identification reveals the upgrade');
  assert.match(context.messages[0], /^Identified: Shortsword/);
  const uses = weapon.equipmentUses;
  weapon.learnEquipmentFromUse();
  assert.equal(weapon.equipmentUses, uses, 'identified gear stops counting uses');

  const armor = Object.assign(new Entity(), {
    context, type: 'item', equipSlot: 'armor', name: 'Mail Armor', tier: 3, level: 1,
    identified: false,
  });
  for (let use = 1; use <= ARMOR_IDENTIFY_BLOWS; use++) {
    armor.learnEquipmentFromUse();
    assert.equal(armor.identified, use === ARMOR_IDENTIFY_BLOWS,
      `armor learns on blow ${use} of ${ARMOR_IDENTIFY_BLOWS}`);
  }
  assert.equal(armor.identified, true, 'armor learns from blows taken after its own lower threshold');
  assert.equal(armor.displayName, 'Mail Armor +1 (Tier 3)');
}
const shield = new TieredArmor({ messages: [] }, undefined, undefined, 1);
shield.identified = true;
const shieldItems = contextFor(shield);
for (let level = 0; level <= 2; level++) {
  assert.equal(shield.protection(), 2 + level);
  assert.ok(shield.displayDescription.includes(`Absorbs ${2 + level} physical damage`));
  if (level === 0) {
    const scroll = new ScrollOfUpgrade(shield.context); shieldItems.push(scroll);
    assert.equal(scroll.useOnItem(shield), true);
  } else if (level === 1) {
    const scroll = new ScrollOfUpgrade(shield.context); shieldItems.push(scroll);
    assert.equal(scroll.useOnItem(shield), true);
  }
}
for (const [name, min, max] of [['WandOfFirebolt', 3, 6], ['WandOfFrost', 2, 5], ['WandOfLightning', 2, 6]]) {
  const wand = new (itemClass(name, { Wand }))({ messages: [] });
  wand.identified = true;
  for (let level = 0; level <= 3; level++) {
    wand.refill();
    const before = wand.charges;
    assert.ok(wand.displayDescription.includes(`between ${min + level} and ${max + level} damage`));
    assert.equal(wand.range(), Infinity);
    assert.ok(!wand.displayDescription.includes('No distance limit'));
    assert.ok(!/Upgrades add|Recovers|Fused from/.test(wand.displayDescription));
    assert.ok(!wand.displayDescription.includes('Infinity'));
    assert.equal(wand.charges, before, 'describing a wand must not consume charges');
    maximum = false; assert.equal(wand.damage(), min + level);
    maximum = true; assert.equal(wand.damage(), max + level);
    assert.ok(wand.displayDescription.includes(`Charges: ${1 + level}/${3 + level}`));
    if (level < 3) upgrade(wand);
  }
}
{
  const Frost = itemClass('WandOfFrost', { Wand });
  const spent = new Frost({ messages: [] });
  spent.identified = true;
  spent.charges = 0;
  upgrade(spent);
  assert.equal(spent.maxCharges, 4, 'upgrades raise wand capacity');
  assert.equal(spent.charges, 1, 'an upgrade also restores one spent charge');

  const legacy = new Frost({ messages: [] });
  legacy.identified = true;
  legacy.level = 3;
  legacy.maxCharges = 3;
  legacy.charges = 1;
  delete legacy.baseMaxCharges;
  legacy.reconcileChargeScaling();
  assert.equal(legacy.maxCharges, 6, 'legacy saves reconcile capacity from level');
  assert.equal(legacy.charges, 1, 'reconciliation does not invent charges');
}
const might = new (itemClass('RingOfMight', { Ring }))({ messages: [] });
const fang = new (itemClass('FangOfTheBeast'))({ messages: [] });
assert.equal(fang.spriteTextureKey, 'fang-of-the-beast');
assert.equal(fang.spriteFrame, 0);
assert.equal(fang.unidentifiedTextureKey, fang.spriteTextureKey);
fang.identified = true;
for (let level = 0; level <= 3; level++) {
  for (const item of [might, fang]) {
    const bonus = item === might ? `+${1 + level} Strength` : `+${2 + level} damage`;
    assert.ok(item.displayDescription.includes(bonus));
    const before = item.level;
    for (let i = 0; i < 20; i++) void item.displayDescription;
    assert.equal(item.level, before, 'descriptions must not level artifacts');
    if (level < 3) upgrade(item);
  }
}
assert.equal(fang.strikes, 0);

let effect;
const Chalice = itemClass('ChaliceOfNutrition', {
  applyEffect(_player, value) { effect = value; },
  removeEffect(_player, id) { assert.ok(['chalice-nourishment', 'chalice-regeneration', 'chalice-drain'].includes(id), `unexpected chalice effect ${id}`); effect = undefined; },
});
const context = { messages: [], player: {
  name: 'Elf', healthPoints: 99, maxHealthPoints: 100, suppression: 90, maxSuppression: 100,
  restoreSuppression(amount) { this.suppression = Math.min(this.maxSuppression, this.suppression + amount); },
} };
const chalice = new Chalice(context);
// Artifact identity and flavor are visible, but upgrades and curses stay hidden.
for (const artifact of [chalice, fang]) {
  const original = { identified: artifact.identified, cursed: artifact.cursed, level: artifact.level };
  for (const cursed of [false, true]) {
    for (const level of [0, 1, 3, 10]) {
      artifact.identified = false;
      artifact.cursed = cursed;
      artifact.level = level;
      assert.equal(artifact.displayName, `${artifact.name} ?`);
      assert.equal(artifact.displayDescription, artifact.description,
        'unknown artifacts show normal flavor, never curse effects or scaled stats');
      assert.equal(artifact.curseDescription, '');
      assert.equal(artifact.isRecognizableEquipment, true);
      assert.equal(artifact.isPhysicalEquipment, false, 'artifacts do not gain physical tiers');
      assert.equal(artifact.identified, false, 'recognizing an artifact does not identify it');
      assert.equal(artifact.cursed, cursed, 'presentation must not change curse status');
      assert.equal(artifact.level, level, 'presentation must not change upgrade level');
      artifact.identified = true;
      assert.equal(artifact.displayName, artifact.name + (level > 0 ? ` +${level}` : ''));
      assert.ok(artifact.displayDescription.startsWith(artifact.baseDescription),
        'identification reveals the actual effects');
    }
  }
  Object.assign(artifact, original);
}
assert.equal(chalice.spriteTextureKey, 'chalice-of-nutrition');
assert.equal(chalice.spriteFrame, 0);
assert.equal(chalice.unidentifiedTextureKey, chalice.spriteTextureKey);
chalice.equip();
assert.equal(chalice.identified, false, 'equipping an artifact does not identify it');
const savedArtifact = context.player.artifact;
context.player.artifact = chalice;
for (let tick = 0; tick < EQUIPMENT_IDENTIFY_USES; tick++) chalice.refresh();
context.player.artifact = savedArtifact;
assert.equal(chalice.identified, true, 'extended wear identifies an artifact');
function feedingTick(missing = 10) {
  context.player.suppression = context.player.maxSuppression - missing;
  effect.tick(context.player, context);
}
// Use the actual monster death callback, including its XP/kill accounting.
const Monster = load('src/games/rogue0/monsters/monster.ts', { Entity, dungeon, Phaser }).default;
const monster = Object.assign(Object.create(Monster.prototype), {
  context, name: 'Rat', xpValue: 1, loot: [], gold: 0,
});
context.player.gainXp = () => {};
monster.onDestroy();
assert.ok(chalice.displayDescription.includes('Slowly restores your suppression'), 'description stays short');
context.player.artifact = chalice;
for (let level = 1; level <= 10; level++) {
  assert.equal(chalice.level, level);
  assert.equal(chalice.feedingInterval, 16 - level);
  feedingTick(0); // Full suppression resets the feeding clock.
  for (let turn = 1; turn < chalice.feedingInterval; turn++) {
    feedingTick();
    assert.equal(context.player.suppression, 90, 'no early feeding');
  }
  feedingTick();
  assert.equal(context.player.suppression, 91, 'restores exactly one suppression');
  assert.equal(context.player.healthPoints, 99, 'feeding never heals directly');
  for (let i = 0; i < 100; i++) feedingTick();
  assert.equal(chalice.level, level, 'feeding never grants levels');
  if (level === 10) break;
  const threshold = 5 * level;
  assert.equal(chalice.killsToNextLevel, threshold);
  for (let i = 0; i < threshold - 1; i++) monster.onDestroy();
  assert.equal(chalice.level, level, 'must not level early');
  assert.equal(chalice.displayDescription, 'Slowly restores your suppression while equipped.', 'progress is not shown in the description');
  context.player.suppression = context.player.maxSuppression;
  monster.onDestroy(); // Kills count even at full suppression.
  assert.equal(chalice.level, level + 1);
}
for (let i = 0; i < 1000; i++) { monster.onDestroy(); feedingTick(); }
assert.equal(chalice.level, 10);
// The 1000 resets above end mid-cycle, so tick (without resetting suppression)
// until the next pulse lands, at most one interval away.
for (let i = 0; i < chalice.feedingInterval && context.player.suppression !== 91; i++) effect.tick(context.player, context);
assert.equal(context.player.suppression, 91);
assert.equal(context.player.healthPoints, 99, 'the chalice never restores health');
assert.equal(chalice.displayDescription, 'Slowly restores your suppression while equipped.');
upgrade(chalice);
assert.equal(chalice.level, 10, 'generic upgrades must respect the artifact cap');
context.player.suppression = context.player.maxSuppression - 1;
for (let i = 0; i < chalice.feedingInterval && context.player.suppression !== 100; i++) effect.tick(context.player, context);
assert.equal(context.player.suppression, 100);
assert.equal(context.player.healthPoints, 99);
assert.ok(!context.messages.some(message => message.includes('restores your suppression')), 'passive chalice restoration is silent');
chalice.unequip(); assert.equal(effect, undefined);

// Actual inventory cell renderer: backpack/unidentified and equipped/identified
// use the same custom goblet texture, never the old character atlas frame.
const drawn = [];
const shape = { setOrigin() { return this; }, setStrokeStyle() { return this; }, setScale() { return this; }, setInteractive() { return this; }, on() { return this; } };
const scene = { add: { rectangle: () => shape, sprite: (_x, _y, key, frame = 0) => { drawn.push([key, frame]); return shape; } } };
const { InventoryWindow } = load('src/games/rogue0/inventoryWindow.ts', { Wand, attachTooltip() {} });
const inventory = new InventoryWindow(scene, {
  ...context, player: { ...context.player, slotOf: () => undefined }
});
inventory.winRoot = { add() {} };
chalice.identified = false; inventory.renderCell(0, 0, chalice, false);
chalice.identified = true; inventory.renderCell(0, 0, chalice, true);
assert.deepEqual(drawn, [['chalice-of-nutrition', 0], ['chalice-of-nutrition', 0]]);

class BasicHeroStub {
  talentRank() { return 0; }
  constructor(context) { this.context = context; this.items = []; this.turns = 0; this.hits = 0; }
  addItem(item) { this.items.push(item); }
  equipItem(item) { this[item.equipSlot] = item; }
  init() {}
}
const startingHeroes = {};
for (const name of ['warrior', 'cleric', 'dwarf', 'elf', 'wizard']) {
  const Hero = load(`src/games/rogue0/classes/${name}.ts`, {
    BasicHero: BasicHeroStub, TieredWeapon, TieredArmor, dungeon,
    scrollofFireball: Entity, scrollofLightning: Entity, PotionOfHealing: Entity,
  }).default;
  const hero = new Hero({ messages: [] }, 0, 0);
  startingHeroes[name] = hero;
  assert.equal(hero.weapon, undefined, `${name} starts unarmed`);
  assert.ok(!hero.items.some(item => item instanceof TieredWeapon), 'no dagger in the backpack either');
  assert.equal(TieredWeapon.startingDagger(hero.context).displayName, 'Dagger (Tier 1)', 'the lab dagger is identified');
  assert.equal(new TieredWeapon(hero.context).identified, false, 'other daggers remain unknown');
}
const { elf } = startingHeroes;
assert.equal(elf.skill, undefined, 'Elf has no active special');
assert.equal(typeof elf.useSkill, 'undefined');
assert.equal(fs.existsSync('src/games/rogue0/items/bow.ts'), false);

// Decode PNG using only Node's standard library; all food/goblet pixels must
// be opaque and the silhouette background transparent (no colour-key holes).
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
for (const name of ['antidote', 'chalice-of-nutrition']) {
  const pixels = pngPixels(`src/games/rogue0/assets/items/${name}.png`);
  const alpha = Array.from(pixels).filter((_value, i) => i % 4 === 3);
  assert.ok(alpha.every(value => value === 0 || value === 255));
  assert.equal(alpha[0], 0); assert.ok(alpha.filter(value => value === 255).length > 65);
  for (let y = 4; y <= 8; y++) {
    for (let x = name === 'antidote' ? 4 : 6; x <= 8; x++) assert.equal(alpha[y * 16 + x], 255, `${name}: opaque interior`);
  }
}
const Antidote = itemClass('antidote');
assert.equal(new Antidote({ messages: [] }).spriteTextureKey, 'antidote');
// Passive wand recharge follows world upkeep, not frames or actor speed.
{
  const manager = new TurnManager({ log: dungeon.log, hasEffect: () => false, removeEffect() {} });
  const Frost = itemClass('WandOfFrost', { Wand });
  const ctx = { messages: [], simulationTime: 0 };
  const first = new Frost(ctx), second = new Frost(ctx), ground = new Frost(ctx);
  first.charges = second.charges = ground.charges = 0;
  let carried = [first, second, first]; // Shared quickslot references cannot double-tick.
  const player = { type: 'player', healthPoints: 30, context: ctx, nextActionTime: 0,
    effects: [], moving: false, actionReady: true,
    refresh() {}, tickEffects() {}, turn() {}, getAllItems: () => carried };
  ctx.player = player;
  ctx.entities = [player, first, second, ground];
  manager.reset(ctx.entities);
  const advance = cost => { player.nextActionTime += cost; player.actionReady = false; manager.update(ctx.entities); };
  for (let i = 0; i < 100; i++) manager.update(ctx.entities);
  assert.equal(first.charges, 0, 'idle frames never recharge');
  for (let i = 0; i < 78; i++) advance(0.5);
  assert.equal(first.charges, 0, '39 world-time units are not enough');
  advance(1);
  assert.equal(first.charges, 1);
  assert.equal(second.charges, 1, 'all carried wands recharge independently');
  assert.equal(ground.charges, 0, 'floor wands do not recharge');
  carried = [second];
  for (let i = 0; i < 20; i++) advance(2);
  assert.equal(first.charges, 1, 'dropped wand stops recharging');
  assert.equal(second.charges, 2, 'slow actions recharge by elapsed time');
  for (let i = 0; i < 200; i++) advance(1);
  assert.equal(second.charges, second.maxCharges, 'charges never exceed maximum');
  second.charges--;
  for (let i = 0; i < 39; i++) advance(1);
  assert.equal(second.charges, second.maxCharges - 1, 'full wands do not bank extra recharge');
  advance(1);
  assert.equal(second.charges, second.maxCharges);
  second.charges = 0;
  for (let i = 0; i < 7; i++) advance(1);
  const { encodeGraph, decodeGraph } = load('src/games/rogue0/saveCodec.ts');
  const restored = decodeGraph(JSON.parse(JSON.stringify(encodeGraph(second, { Frost }))), { Frost });
  restored.context = ctx;
  carried = [restored]; ctx.entities = [player, restored];
  manager.known = new Set(ctx.entities);
  for (let i = 0; i < 32; i++) advance(1);
  assert.equal(restored.charges, 0);
  advance(1);
  assert.equal(restored.charges, 1, 'partial recharge survives a browser save');
  for (let i = 0; i < 10; i++) advance(1);
  restored.refill(); restored.charges--;
  for (let i = 0; i < 39; i++) advance(1);
  assert.equal(restored.charges, restored.maxCharges - 1, 'refill resets partial progress');
  advance(1); assert.equal(restored.charges, restored.maxCharges);
  delete restored.rechargeProgress; delete restored.boostedRechargeTicks;
  restored.charges = 0;
  for (let i = 0; i < 39; i++) advance(1);
  assert.equal(restored.charges, 0, 'old saves without recharge fields start from zero');
  advance(1);
  assert.equal(restored.charges, 1, 'old saves without recharge fields work');
}
console.log('Rogue0 item upgrades: live weapon/armor/scroll/wand/artifact stats, scroll upgrades, chalice pacing/cap/icons, opaque food, and class starting gear passed');
