import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('store-glyph');
import assert from 'node:assert/strict';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
import { createShopState, buyShopItem } from '../src/games/rogue0/store/shopModel.ts';
import { isShopFloor, planShopStock, SHOP_POOLS } from '../src/games/rogue0/store/shopStock.ts';
import { buyPrice } from '../src/games/rogue0/store/shopPricing.ts';
import { createInventoryActions } from '../src/games/rogue0/inventory.ts';
import { STORE_SLOTS } from '../src/games/rogue0/store/storeLayout.ts';

const { Entity, identify, removeEntity } = load('src/games/rogue0/entity.ts');
const GLYPH_STONE_TEXTURES = { blink: 'glyph-stone-blink', detectCurse: 'glyph-stone-detect-curse', infuse: 'glyph-stone-infuse' };
const GlyphStone = load('src/games/rogue0/items/glyphStone.ts', { Entity }).default;
const StoneOfInfusion = load('src/games/rogue0/items/stoneOfInfusion.ts', {
  Entity, GlyphStone, removeEntity, GLYPH_STONE_TEXTURES,
  dungeon: { log: (context, text) => context.messages.push(text) },
}).default;
const { TieredWeapon } = load('src/games/rogue0/items/tieredEquipment.ts', {
  Entity, Phaser: { Math: { Between: min => min } },
});
const Antidote = load('src/games/rogue0/items/antidote.ts', {
  Entity, removeEntity, dungeon: { log() {} },
}).default;

// Shared save registry is the single source of stock constructors.
const { SHOP_ITEM_IDS, ensureShopState } = load('src/games/rogue0/store/shopItems.ts', {
  saveRegistry: {
    'item:antidote': Antidote,
    'item:stone-of-infusion': StoneOfInfusion,
  },
  Wand: class {},
  SHOP_FLOORS: [6, 11, 16, 21],
  createShopState, isShopFloor, planShopStock,
});
assert.equal(SHOP_ITEM_IDS['stone-infuse'], 'item:stone-of-infusion');
// Strength potions are never stocked for sale, so they have no shop factory
// entry and an injected strength plan cannot be shelved.
assert.equal(SHOP_ITEM_IDS['potion-strength'], undefined, 'no shop factory entry for Strength potions');
// Every kind a store can roll needs a factory binding, or opening that store
// throws and leaves the scene stranded at the portal.
for (const pool of SHOP_POOLS) {
  for (const { kind } of pool) {
    assert.ok(SHOP_ITEM_IDS[kind], `shop pool kind ${kind} has a factory entry`);
  }
}
const strengthPlan = Array.from({ length: STORE_SLOTS }, () => ({ kind: 'antidote', tier: 1, level: 0, count: 1 }));
strengthPlan[0] = { kind: 'potion-strength', tier: 1, level: 0, count: 1 };
assert.throws(() => ensureShopState({ floor: 6, messages: [], entities: [] }, strengthPlan),
  /Unknown shop item: potion-strength/, 'a Strength potion cannot be shelved');

// Fixed plan: the charm is built through the real shop factory, not a stub.
const plan = Array.from({ length: STORE_SLOTS }, () => ({ kind: 'antidote', tier: 1, level: 0, count: 1 }));
plan[4] = { kind: 'stone-infuse', tier: 1, level: 0, count: 1 };
const context = { floor: 6, messages: [], entities: [] };
ensureShopState(context, plan);
const slot = context.shop.stock[4];
assert.deepEqual(context.shop.stock.length, 15);
assert.ok(slot.item instanceof StoneOfInfusion, 'the shelf holds a real infuse charm');
assert.equal(slot.item.name, 'Stone of Infusion');
assert.equal(slot.item.identified, true, 'shelf stock is openly identified');
assert.equal(slot.item.cursed, false);
assert.equal(slot.item.x, undefined);
assert.equal(slot.item.sprite, undefined);
assert.equal(slot.sold, false);
assert.equal(slot.price, buyPrice({ name: 'Stone of Infusion', equipSlot: 'consumable',
  textureKey: GLYPH_STONE_TEXTURES.infuse, tier: 1, level: 0, charges: 0, cursed: false }));
assert.equal(slot.price, 90);
assert.equal(context.shop.stock[0].item.name, 'Antidote');
const shop = context.shop;
ensureShopState(context, []); // A generated store is never replaced.
assert.equal(context.shop, shop);
assert.equal(shop.stock[4].item, slot.item);

// Buying the charm costs gold and stock but never uses/identifies it.
const inventory = createInventoryActions({
  log() {}, clearFloorSprite() {}, clearItemUI() {},
  equipSound() {}, removeEntity() {}, removeEffect() {}, placeFloorItem() {},
});
const buffered = [];
const player = {
  context, backpack: [], capacity: 20, gold: 150, quickslots: [],
  addItem(item) { return inventory.addItem(this, item); },
  getAllItems() { return inventory.allItems(this); },
  removeItem(item) { inventory.removeItem(this, item); },
  canAct: () => true,
  spendTurn(action) { buffered.push(action); },
};
context.player = player;
const charm = slot.item;
assert.equal(buyShopItem(player, context.shop, 4, charm).ok, true);
assert.equal(player.gold, 60);
assert.equal(slot.sold, true);
assert.ok(player.backpack.includes(charm));
assert.equal(charm.identified, true);
assert.equal(charm.equipSlot, 'consumable', 'the charm stays a consumable, not gear');
assert.equal(buffered.length, 0, 'buying spends no turn');

// The store-bought charm engraves gear through the normal target flow.
const weapon = new TieredWeapon({ messages: [] }, undefined, undefined, 2);
weapon.identified = false;
player.backpack.push(weapon);
assert.equal(charm.canTargetItem(weapon), true);
const originalRandom = Math.random;
Math.random = () => 0.999; // Last weapon glyph: push.
try {
  assert.equal(charm.useOnItem(weapon), true);
} finally {
  Math.random = originalRandom;
}
assert.equal(weapon.glyph, 'push');
assert.equal(weapon.identified, false, 'infusion does not identify hidden gear');
assert.ok(player.backpack.includes(charm), 'the charm is not spent');
assert.ok(context.entities.includes(charm));
assert.deepEqual(buffered, ['use']);

// Stacked charms sell and split correctly; the shelf price is per unit.
const stacked = Array.from({ length: STORE_SLOTS }, () => ({ kind: 'antidote', tier: 1, level: 0, count: 1 }));
stacked[0] = { kind: 'stone-infuse', tier: 1, level: 0, count: 3 };
const stackedContext = { floor: 6, messages: [], entities: [] };
ensureShopState(stackedContext, stacked);
const stackedSlot = stackedContext.shop.stock[0];
assert.equal(stackedSlot.item.count, 3);
assert.equal(stackedSlot.price, 90, 'price is for one charm');
assert.doesNotThrow(() => planShopStock(6, () => 0.5), 'normal weighted stock still plans');
// Each later floor owns fresh stock; revisits (even sold-out ones) do not
// construct anything or consume RNG. Floor 6 retains the purchase above.
for (const floor of [11, 16, 21]) {
  context.floor = floor;
  ensureShopState(context, plan);
  assert.equal(context.shop.floor, floor);
  assert.notEqual(context.shop, shop);
  assert.equal(context.shop.stock[4].sold, false);
  assert.notEqual(context.shop.stock[0].item, shop.stock[0].item);
}
assert.equal(context.shops.size, 4);
const floor21 = context.shop;
for (const slot of floor21.stock) { slot.sold = true; slot.item = undefined; }
const beforeRevisitRandom = Math.random;
Math.random = () => { throw new Error('Revisiting a shop must not roll stock'); };
try {
  for (const floor of [6, 11, 16, 21, 6]) {
    context.floor = floor;
    ensureShopState(context);
    assert.equal(context.shop, context.shops.get(floor));
    assert.equal(context.shop.floor, floor);
  }
} finally { Math.random = beforeRevisitRandom; }
assert.equal(context.shop, shop);
assert.equal(shop.stock[4].sold, true, 'floor 6 purchase survives other store visits');
assert.ok(floor21.stock.every(slot => slot.sold), 'sold-out stores stay sold out');
context.floor = 7;
assert.throws(() => ensureShopState(context, plan), /Invalid store floor/);

// Shelf stock follows shared identification knowledge instead of being
// force-identified: a ring kind learned in the dungeon is known in the store,
// while an unknown kind stays unknown until the hero identifies it.
{
  const Ring = load('src/games/rogue0/items/ring.ts', { Entity, identify }).default;
  const RingOfHaste = load('src/games/rogue0/items/RingOfHaste.ts', { Ring }).default;
  const RingOfMight = load('src/games/rogue0/items/RingOfMight.ts', { Ring }).default;
  const ringContext = { floor: 6, messages: [], entities: [] };
  identify(new RingOfHaste(ringContext));
  const ringPlan = Array.from({ length: STORE_SLOTS }, () => ({ kind: 'ring-haste', tier: 1, level: 0, count: 1 }));
  ringPlan[0] = { kind: 'ring-might', tier: 1, level: 0, count: 1 };
  const ringShop = createShopState(ringPlan, spec => spec.kind === 'ring-might'
    ? new RingOfMight(ringContext) : new RingOfHaste(ringContext));
  assert.equal(ringShop.stock[0].item.identified, false, 'unknown ring stays unidentified on the shelf');
  assert.equal(ringShop.stock[1].item.identified, true, 'identified ring kind is known on the shelf');
  assert.equal(new RingOfMight(ringContext).identified, false, 'stocking never teaches the hero a ring type');
}
console.log('Store glyph: real stock, purchase/use, stacking and independent persistent stores on 6/11/16/21 passed');
