import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('shop-stock');
import assert from 'node:assert/strict';
import { planShopStock, SHOP_POOLS } from '../src/games/rogue0/store/shopStock.ts';

function cappedCounts(plan) {
  return {
    artifacts: plan.filter(({ kind }) => kind === 'chalice-of-nutrition' || kind === 'fang-of-the-beast').length,
    rings: plan.filter(({ kind }) => kind.startsWith('ring-')).length,
    wands: plan.filter(({ kind }) => kind.startsWith('wand-')).length,
  };
}

let calls = 0;
const low = planShopStock(6, () => { calls++; return 0; });
assert.equal(calls, 15, 'one random selection per slot, no hidden guarantees');
const high = planShopStock(6, () => 1 - Number.EPSILON);
assert.equal(low.length, 15);
assert.equal(high.length, 15);
assert.notDeepEqual(low, high);
assert.ok(low.slice(10).every(slot => slot.kind === 'weapon'), 'ordinary gear can repeat');
assert.equal(high[10].kind, 'fang-of-the-beast');
assert.deepEqual(cappedCounts(high), { artifacts: 1, rings: 1, wands: 0 });
assert.deepEqual(cappedCounts(planShopStock(6, () => 0.5)), { artifacts: 0, rings: 0, wands: 0 },
  'no capped category is guaranteed');

// Only the Boot slot rolls a ring on the tools shelf. Gear can still stock one.
const bootRolls = Array(15).fill(0.5);
bootRolls[6] = 0.3;
bootRolls[10] = 0.6;
const bootPlan = planShopStock(6, () => bootRolls.shift());
assert.ok(bootPlan[10].kind.startsWith('ring-'), 'the Boot does not consume the ring allowance');
// Every store always stocks a normal Boot in the tools row (row 2).
assert.equal(low.filter(slot => slot.kind === 'boot').length, 1, 'low roll store stocks one boot');
assert.equal(high.filter(slot => slot.kind === 'boot').length, 1, 'high roll store stocks one boot');
assert.equal(low[5 + (6 % 5)].kind, 'boot', 'boot replaces a deterministic tools-row slot');
assert.equal(high[5 + (6 % 5)].kind, 'boot', 'boot replaces a deterministic tools-row slot');
// Strength potions are a bounded dungeon supply, never shop stock.
assert.ok(SHOP_POOLS.every(pool => pool.every(entry => entry.kind !== 'potion-strength')),
  'no shop pool offers a Strength potion');
assert.ok(low.every(slot => slot.kind !== 'potion-strength'), 'low-roll store has no Strength potion');
assert.ok(high.every(slot => slot.kind !== 'potion-strength'), 'high-roll store has no Strength potion');
// Sweep weighted intervals deterministically rather than using a flaky sample.
const seen = SHOP_POOLS.map(() => new Set());
for (let roll = 0; roll < 1000; roll++) {
  const plan = planShopStock(6, () => roll / 1000);
  assert.equal(plan.filter(slot => slot.kind === 'boot').length, 1, 'every store stocks one boot');
  for (const [category, count] of Object.entries(cappedCounts(plan))) {
    assert.ok(count <= 1, `roll ${roll} stocked ${count} ${category}`);
  }
  plan.forEach((slot, i) => {
    const row = Math.floor(i / 5);
    if (slot.kind === 'boot') {
      assert.equal(row, 1, 'boot occupies tools row');
      assert.equal(slot.count, 1);
      assert.equal(slot.level, 0);
      assert.equal(slot.tier, 1);
      return;
    }
    assert.ok(SHOP_POOLS[row].some(entry => entry.kind === slot.kind));
    assert.equal(slot.count, 1);
    assert.equal(slot.level, 0);
    assert.equal(slot.tier, /^(weapon|armor|wand-|ring-)/.test(slot.kind) ? 2 : 1);
    seen[row].add(slot.kind);
  });
}
SHOP_POOLS.forEach((pool, row) => assert.deepEqual([...seen[row]].sort(), pool.map(entry => entry.kind).sort()));
// Blink, Infusion and Swap are stocked at one third of Detect Curse's weight;
// the other stones keep their former weights.
const rowTools = SHOP_POOLS[1];
const weightOf = kind => rowTools.find(entry => entry.kind === kind)?.weight;
assert.equal(weightOf('stone-infuse'), 1);
assert.equal(weightOf('stone-swap'), 1);
assert.equal(weightOf('stone-blink'), 1, 'blink is cut from weight 3 to 1');
assert.equal(weightOf('stone-detect-curse'), 3);
assert.equal(rowTools.filter(entry => entry.kind === 'stone-infuse').length, 1,
  'the charm occupies exactly one weighted pool entry');
assert.equal(rowTools.filter(entry => entry.kind === 'stone-swap').length, 1,
  'the swap stone occupies exactly one weighted pool entry');
for (const [floor, tier] of [[6, 2], [11, 3], [16, 4], [21, 5]]) {
  // Low tools rolls pick a wand then a ring. High gear rolls would pick
  // repeated artifacts and another ring if the caps didn't span the store.
  let slot = 0;
  const mixed = planShopStock(floor, () => slot++ < 10 ? 0 : 1 - Number.EPSILON);
  assert.equal(slot, 15, 'caps never reroll');
  assert.deepEqual(cappedCounts(mixed), { artifacts: 1, rings: 1, wands: 1 }, `floor ${floor} caps each category`);
  assert.ok(mixed.slice(5, 10).some(item => item.kind.startsWith('ring-')), 'tools ring uses the shop-wide cap');

  const plan = planShopStock(floor, () => 0);
  assert.equal(plan.filter(slot => slot.kind === 'boot').length, 1, `floor ${floor} stocks one boot`);
  assert.ok(plan.slice(10).every(slot => slot.kind === 'weapon' && slot.tier === tier),
    `floor ${floor} sells tier ${tier} gear`);
  assert.ok(plan.slice(0, 5).every(slot => slot.tier === 1), 'consumables stay tier 1');
}
for (const bad of [NaN, -1, 1, Infinity]) assert.throws(() => planShopStock(6, () => bad), RangeError);
assert.throws(() => planShopStock(0), RangeError);
console.log('Shop stock passed: weighted shelves, one guaranteed Boot, and shop-wide artifact, ring and wand caps.');
