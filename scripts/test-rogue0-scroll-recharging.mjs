import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('scroll-recharging');
import assert from 'node:assert/strict';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';

const load = (name, bindings) => loadLogic(`src/games/rogue0/${name}.ts`, bindings);
const { Entity, removeEntity } = load('entity');
const dungeon = { log(ctx, message) { ctx.messages.push(message); } };
const Wand = load('items/wand', {
  Entity, dungeon, identify: item => { item.identified = true; },
  Phaser: { Math: { Between: () => 1 } },
}).default;
const WandOfFirebolt = load('items/WandOfFirebolt', {
  Wand, createBurningEffect: () => ({ id: 'burning' }),
}).default;
const ScrollOfRecharging = load('items/ScrollOfRecharging', { Entity, removeEntity, dungeon, Wand }).default;
assert.doesNotMatch(new ScrollOfRecharging({ messages: [] }).description, /equipped/i,
  'description must not mention a weapon slot');

function setup(wands) {
  const ctx = { messages: [], entities: [] };
  const scroll = new ScrollOfRecharging(ctx);
  const owned = [scroll, ...wands];
  const hero = {
    context: ctx,
    // Wands are backpack tools, not weapons. Reproduces the reported case.
    weapon: undefined,
    backpack: owned,
    getAllItems: () => owned,
    removeItem(item) {
      const index = owned.indexOf(item);
      if (index >= 0) owned.splice(index, 1);
    },
  };
  ctx.player = hero;
  ctx.entities = [...owned];
  return { ctx, hero, scroll, owned };
}

const drain = (wand, spent) => {
  wand.charges = Math.max(0, wand.maxCharges - spent);
  wand.rechargeProgress = 17; // partial passive progress must be cleared too
};

// The actual bug: with two backpack wands (one cursed) and no wand in the
// weapon slot, the scroll used to log "You have no wand equipped." and waste
// itself. Both carried wands must be refilled instead.
{
  const plain = new WandOfFirebolt({ messages: [] });
  const cursed = new WandOfFirebolt({ messages: [] });
  cursed.cursed = true;
  drain(plain, 2);
  drain(cursed, 3);
  const { ctx, scroll, owned } = setup([plain, cursed]);

  scroll.equip();

  assert.equal(plain.charges, plain.maxCharges, 'uncursed wand refilled');
  assert.equal(cursed.charges, cursed.maxCharges, 'cursed wand refilled too');
  assert.equal(plain.rechargeProgress, 0, 'partial recharge cleared');
  assert.equal(cursed.rechargeProgress, 0);
  assert.equal(plain.boostedRechargeTicks, 100, 'scroll keeps recharging for 100 ticks');
  assert.equal(cursed.boostedRechargeTicks, 100);
  assert.deepEqual(ctx.messages, ['Your wands are fully recharged.']);
  assert.ok(!owned.includes(scroll), 'the scroll is consumed');
  assert.ok(!ctx.entities.includes(scroll), 'the scroll leaves the floor entities');
  assert.ok(owned.includes(plain) && owned.includes(cursed), 'wands stay in the backpack');
}

// A single wand gets the singular message, and quickslots (which only point at
// carried items) need no special handling.
{
  const wand = new WandOfFirebolt({ messages: [] });
  drain(wand, 1);
  const { ctx, scroll, hero, owned } = setup([wand]);
  hero.quickslots = [wand];
  scroll.equip();
  assert.equal(wand.charges, wand.maxCharges);
  assert.deepEqual(ctx.messages, ['Your wand is fully recharged.']);
  assert.ok(owned.includes(wand));
}

// After the instant refill the boost keeps recharging the wand at one
// charge per 10 ticks for 100 ticks, then passive recharge (one per 40)
// takes over again. Plain refill() (shop stock) grants no boost.
{
  const wand = new WandOfFirebolt({ messages: [] });
  wand.refillFromScroll();
  assert.equal(wand.charges, wand.maxCharges);
  assert.equal(wand.boostedRechargeTicks, 100);
  wand.refill();
  assert.equal(wand.boostedRechargeTicks, 0, 'plain refill grants no boost');

  drain(wand, 2);
  const { scroll } = setup([wand]);
  scroll.equip();
  assert.equal(wand.charges, wand.maxCharges, 'scroll refills instantly');

  wand.charges--;
  for (let i = 0; i < 9; i++) wand.refresh();
  assert.equal(wand.charges, wand.maxCharges - 1, 'boosted recharge needs 10 ticks');
  wand.refresh();
  assert.equal(wand.charges, wand.maxCharges, 'boosted recharge lands on tick 10');
  wand.charges--;
  for (let i = 0; i < 10; i++) wand.refresh();
  assert.equal(wand.charges, wand.maxCharges, 'boost keeps recharging spent charges');
  assert.equal(wand.boostedRechargeTicks, 80);

  // The window expires on schedule even while the wand sits full.
  for (let i = 0; i < 80; i++) wand.refresh();
  assert.equal(wand.boostedRechargeTicks, 0, 'boost expires after 100 ticks');
  assert.equal(wand.charges, wand.maxCharges, 'full wands do not bank boost progress');
  wand.charges--;
  for (let i = 0; i < 10; i++) wand.refresh();
  assert.equal(wand.charges, wand.maxCharges - 1, 'expired boost no longer recharges fast');
  for (let i = 0; i < 30; i++) wand.refresh();
  assert.equal(wand.charges, wand.maxCharges, 'passive recharge (40 ticks) still applies');
}

// No wands at all: the scroll is still spent, with an accurate reason.
{
  const { ctx, scroll, owned } = setup([]);
  scroll.equip();
  assert.deepEqual(ctx.messages, ['You have no wand to recharge.']);
  assert.ok(!owned.includes(scroll), 'the scroll is consumed even with no wand');
  assert.ok(!ctx.entities.includes(scroll));
}

console.log('Rogue0 scroll recharging: every carried wand (including cursed ones) refills, clears partial progress, keeps recharging boosted for 100 ticks, and no-wand runs report accurately passed');
