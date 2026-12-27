import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('gems');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
const { Entity, upgrade, removeEntity } = load('src/games/rogue0/entity.ts');
let rollMaximum = false;
const { TieredWeapon, TieredArmor } = load('src/games/rogue0/items/tieredEquipment.ts', {
  Entity, Phaser: { Math: { Between: (min, max) => rollMaximum ? max : min } },
});
const axe = new TieredWeapon({ messages: [] }, undefined, undefined, 1);
axe.identified = true;
for (let level = 0; level <= 3; level++) {
  assert.equal(axe.level, level);
  assert.ok(axe.displayDescription.includes(`between ${1 + level} and ${5 + 2 * level} damage`));
  rollMaximum = false;
  assert.equal(axe.damage(), 1 + level);
  rollMaximum = true;
  assert.equal(axe.damage(), 5 + 2 * level);
  if (level < 3) upgrade(axe);
}
const { identify } = load('src/games/rogue0/entity.ts');
const ScrollOfUpgrade = load('src/games/rogue0/items/ScrollOfUpgrade.ts', {
  Entity, upgrade, identify, removeEntity, Wand: class {},
}).default;

// Avoid sprite construction; exercise actual item and entity methods.
const context = { entities: [], messages: [] };
const gem = Object.assign(new ScrollOfUpgrade(context), { count: 2 });
// Prototype-only stubs carry no class-field defaults, so state maxLevel here.
const shield = Object.assign(Object.create(TieredArmor.prototype), { context, level: 0, maxLevel: 3, tier: 1, name: 'Cloth Armor', type: 'item', equipSlot: 'armor', identified: true });
let ready = true, turns = 0;
const items = [gem];
context.entities.push(gem);
context.player = {
  canAct: () => ready,
  getAllItems: () => items,
  removeItem(item) { if (item.count > 1) item.count--; else items.splice(items.indexOf(item), 1); },
  spendTurn(action) { assert.equal(action, 'use'); turns++; },
  refreshUI() {},
};
assert.equal(gem.useOnItem({ equipSlot: 'consumable' }), false);
assert.equal(gem.useOnItem(shield), false);
context.player.armor = shield;
items.push(shield);
ready = false;
assert.equal(gem.useOnItem(shield), false);
ready = true;
assert.equal(gem.useOnItem(shield), true);
assert.equal(shield.protection(), 3);
assert.equal(shield.displayName, 'Cloth Armor +1 (Tier 1)');
assert.equal(gem.count, 1);
assert.ok(context.entities.includes(gem));
context.player.weapon = Object.assign(Object.create(Entity.prototype), { context, level: 2, maxLevel: 3, name: 'Sword', equipSlot: 'weapon' });
items.push(context.player.weapon);
assert.equal(gem.useOnItem(context.player.weapon), true);
assert.equal(context.player.weapon.level, 3);
assert.equal(turns, 2);
assert.equal(items.length, 2);
assert.equal(context.entities.length, 0);
assert.equal(gem.useOnItem({ equipSlot: 'consumable' }), false);
const { InventoryWindow } = load('src/games/rogue0/inventoryWindow.ts', { Wand: class {} });
const window = new InventoryWindow({}, context);
window.render = () => {};
window.clearObjects = () => {};
items.push(gem);
context.entities.push(gem);
gem.count = 2; // enough copies for two picker openings
context.player.slotOf = () => undefined;
context.player.slotFor = () => undefined;
assert.ok(window.buildActions(context.player, gem).find(a => a.action === 'use'));
context.onChooseItemTarget(gem);
assert.equal(window.isOpen(), true);
assert.equal(window.targetedItem, gem);
assert.equal(gem.count, 1, 'opening the picker spends a stacked copy');
assert.equal(gem.identified, true, 'the spent scroll is identified');
window.openMenu({ equipSlot: 'consumable' });
assert.equal(window.isOpen(), true);
assert.equal(turns, 2, 'opening the picker spends no turn');
window.close();
assert.equal(window.targetedItem, undefined);
assert.ok(items.includes(gem), 'the remaining stacked copy stays carried');
assert.equal(turns, 2);
context.onChooseItemTarget(gem);
assert.ok(!items.includes(gem), 'the last copy is spent when its picker opens');
window.openMenu(shield);
assert.equal(window.isOpen(), false);
assert.equal(shield.level, 2);
assert.equal(turns, 3);
assert.ok(!items.includes(gem));
// Closing item details must not close the backpack, even while not action-ready.
context.scene = { input: { enabled: true } };
for (const actionReady of [true, false]) {
  ready = actionReady;
  for (const dismiss of [() => window.dismiss()]) {
    window.openWindow();
    window.openMenu(shield);
    assert.equal(window.menuItem, shield);
    dismiss();
    assert.equal(window.menuItem, undefined);
    assert.equal(window.isOpen(), true, 'only item details close');
    assert.equal(context.inventoryOpen, true);
    assert.equal(context.scene.input.enabled, false, 'world remains blocked');
    assert.equal(turns, 3, 'dismissal spends no turn');
    window.dismiss();
    assert.equal(window.isOpen(), false);
    assert.equal(context.scene.input.enabled, true);
  }
}
// Item actions omit Close. A backdrop above the backpack catches outside
// taps, while the panel itself consumes interior taps without dismissing.
{
  const nodes = [];
  const make = () => {
    const node = { height: 16, handlers: {}, children: [],
      setOrigin() { return this; }, setStrokeStyle() { return this; },
      setSize() { return this; }, setScale() { return this; }, setPosition() { return this; },
      setInteractive() { this.interactive = true; return this; },
      setDepth(depth) { this.depth = depth; return this; },
      on(event, handler) { this.handlers[event] = handler; return this; },
      add(child) { this.children.push(child); return this; }, destroy() {},
    };
    nodes.push(node); return node;
  };
  const scene = { scale: { width: 400, height: 800 },
    add: { rectangle: make, container: make, text: make, sprite: make } };
  const details = new InventoryWindow(scene, context);
  details.render = () => {};
  details.openWindow();
  details.menuItem = shield;
  assert.ok(details.buildActions(context.player, shield).every(a => a.action !== 'close' && a.label !== 'Close'));
  details.renderMenu(context.player, shield);
  const [backdrop, menu, panel] = nodes;
  assert.equal(backdrop.depth, 199, 'outside taps intercepted above backpack depth 100');
  assert.equal(menu.depth, 200);
  assert.equal(panel.interactive, true, 'panel blocks click-through to backdrop');
  assert.equal(panel.handlers.pointerup, undefined, 'tapping description does not dismiss');
  backdrop.handlers.pointerup();
  assert.equal(details.menuItem, undefined);
  assert.equal(details.isOpen(), true);
  assert.equal(context.inventoryOpen, true);
  assert.equal(turns, 3, 'outside dismissal is free');
  details.close();
}
// Turn-spending actions still close inventory so the world can advance.
context.player.equipItem = () => { ready = false; };
ready = true;
window.openWindow();
window.openMenu(shield);
window.doAction('equip', shield);
assert.equal(window.isOpen(), false);
assert.equal(context.scene.input.enabled, true);
// The Remove Curse scroll uses the same inventory modal lifecycle and targets
// any carried item: dimming clean items would leak the curse state, so a wrong
// guess wastes the scroll instead.
{
  const { identify } = load('src/games/rogue0/entity.ts');
  const dungeon = { log(ctx, message) { ctx.messages.unshift(message); } };
  const removeEffect = (hero, id) => { hero.effects = hero.effects.filter(e => e.id !== id); };
  const applyEffect = (hero, effect) => { removeEffect(hero, effect.id); hero.effects.push(effect); };
  const ScrollOfRemoveCurse = load('src/games/rogue0/items/ScrollOfRemoveCurse.ts', { Entity, identify, removeEntity }).default;
  const TargetHero = load('src/games/rogue0/classes/basicHero.ts', {
    Entity, Wand: class {}, dungeon, removeEffect, identify,
  }).default;
  const ctx = { entities: [], messages: [], scene: { input: { enabled: true } } };
  let uses = 0;
  const hero = Object.assign(Object.create(TargetHero.prototype), {
    context: ctx, backpack: [], effects: [], canAct: () => true,
    refreshUI() {}, clearItemUI() {}, spendTurn() { uses++; },
  });
  ctx.player = hero;
  const removeScroll = new ScrollOfRemoveCurse(ctx);
  removeScroll.count = 3; // cancel, wrong guess, and one confirmed use
  const first = Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot: 'weapon', cursed: true, curseId: 'wayward',
    name: 'Cursed Sword', identified: false,
  });
  const second = Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot: 'armor', cursed: true, curseId: 'bulk',
    name: 'Cursed Shield', identified: false,
  });
  const clean = Object.assign(new Entity(), {
    context: ctx, type: 'item', equipSlot: 'ring', cursed: false, curseId: '',
    name: 'Plain Ring', identified: false,
  });
  hero.weapon = first; hero.armor = second; hero.backpack = [removeScroll, clean];
  ctx.entities = [removeScroll, first, second, clean];
  assert.equal(removeScroll.identified, false, 'a found remove-curse scroll starts unidentified');
  // Cursed and clean items must be indistinguishable in the picker.
  assert.equal(removeScroll.canTargetItem(clean), true, 'a clean item is still a legal target');
  assert.equal(removeScroll.canTargetItem(first), true);
  assert.equal(removeScroll.canTargetItem(removeScroll), false, 'the scroll cannot target itself');
  const picker = new InventoryWindow({}, ctx);
  picker.render = () => {}; picker.clearObjects = () => {};
  assert.equal(hero.useItem(removeScroll), false);
  assert.equal(picker.isOpen(), true);
  assert.equal(picker.targetedItem, removeScroll);
  assert.equal(uses, 0); assert.equal(removeScroll.count, 2, 'the picker spends a copy on open');
  assert.equal(removeScroll.identified, true, 'the spent scroll is identified');
  picker.dismiss();
  assert.equal(picker.targetedItem, undefined);
  assert.equal(uses, 0, 'cancelling spends no turn');
  assert.equal(removeScroll.count, 2, 'cancelling does not spend a second copy');
  hero.useItem(removeScroll);
  picker.openMenu(removeScroll);
  assert.equal(picker.isOpen(), true, 'invalid target does not consume or close');
  // A wrong guess spends the scroll: no curse is lifted, but the verdict is
  // learned, so the item's other properties stay secret while its cell turns blue.
  picker.openMenu(clean);
  assert.equal(picker.isOpen(), false);
  assert.equal(clean.cursed, false);
  assert.equal(clean.identified, false, 'a wasted scroll never identifies the item');
  assert.equal(clean.curseScanned, true, 'even a wasted scroll settles the curse question');
  assert.match(ctx.messages[0], /is not cursed\./);
  assert.equal(removeScroll.identified, true, 'reading the scroll identifies the scroll');
  assert.equal(removeScroll.count, 1); assert.ok(ctx.entities.includes(removeScroll));
  assert.equal(uses, 1, 'confirmation spends exactly one use action, wasted or not');
  hero.useItem(removeScroll); picker.openMenu(first);
  assert.equal(uses, 2);
  assert.equal(first.cursed, false); assert.equal(second.cursed, true);
  assert.equal(first.curseScanned, true, 'the lifted curse is recorded as known');
  assert.equal(second.curseScanned, false, 'the other item stays secret');
  assert.equal(first.curseId, '');
  assert.equal(first.curseDescription, '',
    'cleansing leaves no "no longer cursed" history in the description');
  assert.equal(first.identified, false, 'cleansing a curse never identifies the item');
  assert.ok(!hero.getAllItems().includes(removeScroll));
  assert.ok(!ctx.entities.includes(removeScroll));
  // Equipped gear is carried too, so empty every slot to reach the "nothing to
  // cleanse" branch.
  hero.weapon = undefined; hero.armor = undefined;
  hero.backpack = [new ScrollOfRemoveCurse(ctx)];
  const spare = hero.backpack[0];
  hero.useItem(spare);
  assert.equal(picker.isOpen(), false, 'nothing else carried leaves the scroll unspent');
  assert.equal(ctx.messages[0], 'You have no other items to cleanse.');
  assert.equal(uses, 2);
  assert.ok(hero.getAllItems().includes(spare));
  first.cursed = true; second.cursed = true;
  hero.weapon = first; hero.armor = second; hero.backpack = [];
  hero.removeCurse();
  assert.ok(!first.cursed && !second.cursed, 'scroll-style global removal still cleanses all items');
  // Identify scrolls select an item rather than silently identifying the first.
  const ScrollOfIdentify = load('src/games/rogue0/items/ScrollOfIdentify.ts', { Entity, identify, removeEntity }).default;
  const scroll = new ScrollOfIdentify(ctx);
  scroll.count = 3; // cancel, one confirmed use, and the final copy
  first.identified = false; second.identified = false;
  hero.backpack = [scroll];
  ctx.entities.push(scroll);
  hero.useItem(scroll);
  assert.equal(picker.targetedItem, scroll);
  assert.equal(scroll.itemTargetTitle, 'IDENTIFY: CHOOSE ITEM');
  assert.equal(first.identified, false);
  assert.equal(scroll.count, 2, 'opening the picker spends a copy');
  assert.equal(scroll.identified, true, 'reading the scroll identifies it on open');
  picker.dismiss();
  assert.equal(scroll.count, 2, 'cancelling does not spend another copy');
  assert.ok(hero.getAllItems().includes(scroll), 'the scroll is still carried after a cancelled picker');
  assert.equal(uses, 2, 'cancelling identification spends no turn');
  hero.useItem(scroll);
  picker.openMenu(scroll);
  assert.equal(picker.isOpen(), true, 'scroll cannot target itself');
  const outsider = Object.assign(new Entity(), { identified: false });
  assert.equal(scroll.useOnItem(outsider), false);
  picker.openMenu(second);
  assert.equal(picker.isOpen(), false);
  assert.equal(second.identified, true);
  assert.equal(first.identified, false, 'only the chosen item is identified');
  assert.equal(scroll.identified, true);
  assert.equal(scroll.count, 1, 'confirming does not spend a second copy');
  assert.ok(ctx.entities.includes(scroll));
  assert.equal(uses, 3);
  hero.useItem(scroll);
  assert.ok(!hero.getAllItems().includes(scroll), 'the last copy is spent when the picker opens');
  picker.openMenu(first);
  assert.equal(uses, 4);
  assert.ok(!ctx.entities.includes(scroll));
  const spareScroll = new ScrollOfIdentify(ctx);
  hero.backpack.push(spareScroll);
  hero.useItem(spareScroll);
  assert.equal(picker.isOpen(), false);
  assert.equal(ctx.messages[0], 'You have no other unidentified items.');
  assert.equal(uses, 4);
  assert.ok(hero.getAllItems().includes(spareScroll));
  const gear = [new TieredWeapon(ctx, undefined, undefined, 1), new TieredArmor(ctx, undefined, undefined, 1), ...['weapon', 'armor', 'ring', 'artifact', 'consumable', 'junk'].map(equipSlot =>
    Object.assign(new Entity(), { context: ctx, type: 'item', equipSlot, description: 'Original item properties.' }))];
  hero.backpack = gear;
  for (const item of gear) {
    item.cursed = true; item.identified = true;
    assert.match(item.displayDescription, /Cursed: cannot be removed/);
  }
  hero.removeCurse();
  for (const item of gear) {
    assert.equal(item.cursed, false);
    assert.equal(item.displayDescription, item.baseDescription,
      'a cleansed item leaves no curse history in its description');
    assert.ok(!item.displayDescription.includes('Cursed: cannot be removed'));
    const once = item.displayDescription;
    hero.removeCurse(item);
    assert.equal(item.displayDescription, once, 'repeated cleansing does not duplicate description text');
    item.identified = false;
    assert.equal(item.curseDescription, '',
      'known cleansing stays out of the description before identification too');
    item.cursed = true; item.identified = true;
    assert.match(item.displayDescription, /Cursed: cannot be removed/,
      'a new curse is described again');
  }
  for (const file of fs.readdirSync('src/games/rogue0/items').filter(file => file.endsWith('.ts'))) {
    assert.ok(!/get displayDescription\s*\(/.test(fs.readFileSync(`src/games/rogue0/items/${file}`, 'utf8')),
      `${file} must not bypass shared curse-description handling`);
  }

  // The standalone Cursed Gem is retired: no art, no generation, no
  // curse-reroll ability. Its old wire ID still aliases to gold for old saves.
  const scene = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
  assert.ok(!scene.includes('cursed-gem'), 'scene no longer loads cursed-gem art');
  assert.ok(!fs.existsSync('src/games/rogue0/assets/cursed-gem.png'), 'artwork removed');
  assert.ok(!fs.existsSync('src/games/rogue0/items/cursedGem.ts'), 'item class removed');
  const registry = fs.readFileSync('src/games/rogue0/saveRegistry.ts', 'utf8');
  assert.match(registry, /'\.\/items\/cursedGem\.ts:default': Gold,/,
    'legacy wire ID aliases to gold so old saves decode');
}
// Removing Gems must preserve other monster loot probabilities.
{
  class ConfigMonster { constructor(_context, config) { this.loot = config.loot ?? []; this.gold = config.gold; } }
  const stub = {
    Monster: ConfigMonster, BerserkPotion: class {}, PotionOfHealing: class {}, Antidote: class {},
    StoneOfInfusion: class {}, WandOfFirebolt: class {}, WandOfFrost: class {}, WandOfLightning: class {},
    WandOfBlast: class {}, RingOfAccuracy: class {}, RingOfEvasion: class {}, RingOfElements: class {},
    RingOfHaste: class {}, RingOfMight: class {},
    dungeon: { log() {} }, createBleedingEffect: () => [], createRegenerationEffect: () => ({}),
    applyEffect() {}, hasEffect: () => false, createStrengthenedEffect: () => ({}),
    GOBLIN_ARROW_TEXTURE: 'goblin-arrow', generateGoblinArrowTexture() {},
    CULTIST_BOLT_TEXTURE: 'cultist-bolt', generateCultistBoltTexture() {},
    CHEST_TEXTURE: 'chest-closed', MIMIC_TEXTURE: 'mimic-revealed',
  };
  const kinds = {
    Skeleton: load('src/games/rogue0/monsters/skelaton.ts', stub).default,
    Goblin: load('src/games/rogue0/monsters/goblin.ts', stub).default,
    Ghoul: load('src/games/rogue0/monsters/ghoul.ts', stub).default,
    Brute: load('src/games/rogue0/monsters/brute.ts', stub).default,
    Cultist: load('src/games/rogue0/monsters/cultist.ts', stub).default,
    Mimic: load('src/games/rogue0/monsters/mimic.ts', stub).default,
  };
  const loot = name => new kinds[name]({ floor: 5 }).loot;
  assert.deepEqual(loot('Ghoul'), [false, false, false, false]);
  assert.deepEqual(loot('Cultist'), [false, false, false, false]);
  // The mimic always pays out: empty slots fall back to its guaranteed purse
  // (15 gold at floor 5's band) — 45% gold, 20% healing, 20% berserk, 5% the
  // enchantment stone, 10% a wand or a ring. No antidotes.
  assert.deepEqual(loot('Mimic'), [
    false, false, false, false, false, false, false, false, false,
    stub.PotionOfHealing, stub.PotionOfHealing, stub.PotionOfHealing, stub.PotionOfHealing,
    stub.BerserkPotion, stub.BerserkPotion, stub.BerserkPotion, stub.BerserkPotion,
    stub.StoneOfInfusion,
    [[stub.WandOfFirebolt, stub.WandOfFrost, stub.WandOfLightning, stub.WandOfBlast],
     [stub.RingOfAccuracy, stub.RingOfEvasion, stub.RingOfElements, stub.RingOfHaste, stub.RingOfMight]],
    [[stub.WandOfFirebolt, stub.WandOfFrost, stub.WandOfLightning, stub.WandOfBlast],
     [stub.RingOfAccuracy, stub.RingOfEvasion, stub.RingOfElements, stub.RingOfHaste, stub.RingOfMight]],
  ]);
  const mimic = new kinds.Mimic({ floor: 5 });
  assert.equal(mimic.gold, 15, 'mimic purse matches a real chest at this depth');
  assert.equal(mimic.guaranteedDrop, true, 'a mimic always drops something');
  assert.equal(new kinds.Mimic({ floor: 25 }).gold, 35, 'mimic purse scales to the deepest band');
  assert.deepEqual(loot('Brute'), [false, false, false, false, false, false, false, stub.BerserkPotion]);
  assert.deepEqual(loot('Skeleton'),
    [false, false, false, false, false, false, false, false, false, false, false, stub.BerserkPotion]);
  assert.deepEqual(loot('Goblin'), []);
}
console.log('Rogue0 gem upgrades, scroll targeting, cancellation, cleansing, turn costs and retired Cursed Gem checks passed');
