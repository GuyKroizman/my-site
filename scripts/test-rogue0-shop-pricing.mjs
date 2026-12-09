import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('shop-pricing');
import assert from 'node:assert/strict';
import { baseValue, buyPrice, sellPrice } from '../src/games/rogue0/store/shopPricing.ts';

const item = overrides => ({ name: 'Unknown junk', equipSlot: 'junk', tier: 1,
  level: 0, charges: 0, cursed: false, ...overrides });
for (const [fields, base, buy, sell] of [
  [{ name: 'Ration of Food' }, 8, 10, 3],
  [{ name: 'Potion of Healing' }, 18, 25, 7],
  [{ name: 'Potion of Strength' }, 30, 45, 12],
  [{ name: 'Potion of Experience' }, 45, 70, 18],
  [{ name: 'Scroll of Upgrade' }, 38, 55, 15],
  [{ name: 'Scroll of Identify' }, 20, 30, 8],
  [{ name: 'Scroll of Remove Curse' }, 26, 40, 10],
  [{ name: 'Scroll of Lightning' }, 18, 25, 7],
  [{ textureKey: 'glyph-stone-blink' }, 18, 25, 7],
  // The rare infuse charm is worth far more than the utility stones, but
  // still less than an uncursed tier-2 weapon at the counter.
  [{ name: 'Stone of Infusion', textureKey: 'glyph-stone-infuse' }, 60, 90, 24],
  // Identified gear keeps the full formula (level/charges included); the
  // unidentified rows below it quote blind, by tier alone.
  [{ equipSlot: 'weapon', tier: 2, identified: true }, 52, 80, 20],
  [{ equipSlot: 'armor', tier: 2, level: 2, identified: true }, 68, 100, 27],
  [{ equipSlot: 'ring', tier: 2, identified: true }, 60, 90, 24],
  [{ equipSlot: 'artifact', identified: true }, 80, 120, 32],
  [{ textureKey: 'wand-ice', tier: 2, charges: 3, identified: true }, 77, 115, 30],
  [{ equipSlot: 'weapon', tier: 2, level: 7, identified: false }, 52, 80, 20],
  [{ equipSlot: 'armor', tier: 2, level: 2, identified: false }, 52, 80, 20],
  [{ equipSlot: 'ring', tier: 2, level: 3, identified: false }, 60, 90, 24],
  [{ equipSlot: 'artifact', level: 4, identified: false }, 80, 120, 32],
  [{ textureKey: 'wand-ice', tier: 2, charges: 9, identified: false }, 68, 100, 27],
  [{}, 5, 10, 2],
]) {
  const original = item(fields);
  assert.deepEqual([baseValue(original), buyPrice(original), sellPrice(original)], [base, buy, sell]);
  // A known curse (identified or curse-scanned) halves the sell quote for
  // whatever basis the item is quoted on (full formula or blind tier-only)...
  assert.equal(sellPrice({ ...original, cursed: true, identified: true }),
    Math.max(1, Math.floor(sellPrice({ ...original, identified: true }) / 2)));
  assert.equal(sellPrice({ ...original, cursed: true, curseScanned: true }), Math.max(1, Math.floor(sell / 2)));
  // ...but an unknown curse must not move either quote, or the price itself
  // would identify the item as cursed. Unknown gear quotes blind (tier only).
  const blind = { ...original, identified: false, curseScanned: false, cursed: false };
  const unknownCursed = { ...blind, cursed: true };
  assert.equal(sellPrice(unknownCursed), sellPrice(blind), 'unknown curse never discounts the sell quote');
  assert.equal(buyPrice(unknownCursed), buyPrice(blind), 'curse never discounts the buy quote');
  assert.equal(sellPrice({ ...original, count: 99, identified: false }), sellPrice(blind), 'quote per unit, no stack effect');
  assert.deepEqual(original, item(fields), 'quoting has no side effects');
}
for (let tier = 1; tier <= 5; tier++) for (let level = 0; level < 20; level++) {
  for (const equipSlot of ['weapon', 'armor', 'ring', 'artifact']) {
    for (const cursed of [false, true]) for (const identified of [false, true]) {
      const value = item({ equipSlot, tier, level, cursed, identified });
      assert.ok(Number.isSafeInteger(buyPrice(value)) && buyPrice(value) > sellPrice(value));
    }
  }
}
// Blind pricing: unidentified gear quotes by tier alone at any level (and any
// wand charge count), so the quote cannot reveal hidden upgrades. Identified
// gear keeps the level/charge bonuses from the table above.
for (const [equipSlot, perTier] of [['weapon', 26], ['armor', 26], ['ring', 30]]) {
  for (let tier = 1; tier <= 5; tier++) {
    for (const level of [0, 1, 5, 19]) {
      const blindItem = item({ equipSlot, tier, level, identified: false });
      assert.equal(baseValue(blindItem), perTier * tier, `blind ${equipSlot} tier ${tier} ignores level ${level}`);
      assert.equal(buyPrice(blindItem), buyPrice(item({ equipSlot, tier, level: 0, identified: false })));
      assert.equal(sellPrice(blindItem), sellPrice(item({ equipSlot, tier, level: 0, identified: false })));
    }
    assert.equal(baseValue(item({ equipSlot, tier, level: 2, identified: true })), perTier * tier + 16);
  }
}
for (const tier of [1, 5]) for (const level of [0, 9]) {
  assert.equal(baseValue(item({ equipSlot: 'artifact', tier, level, identified: false })), 80, 'blind artifact ignores level and tier');
}
assert.equal(baseValue(item({ equipSlot: 'artifact', level: 2, identified: true })), 96);
for (const charges of [0, 3, 12]) {
  assert.equal(baseValue(item({ textureKey: 'wand-frost', tier: 2, charges, identified: false })), 68, 'blind wand ignores charges');
}
assert.equal(baseValue(item({ textureKey: 'wand-frost', tier: 2, charges: 3, identified: true })), 77);
// Regression: unidentified, unscanned cursed armor quotes identically to
// uncursed armor of the same tier on both sides of the counter (blind,
// tier-only while unidentified), so the player cannot use the price to detect
// the curse. Once the curse is known (scanned here), the half-price sell
// quote applies to that blind basis as before.
for (let tier = 1; tier <= 5; tier++) for (let level = 0; level < 10; level++) {
  const clean = item({ equipSlot: 'armor', tier, level, cursed: false, identified: false, curseScanned: false });
  assert.equal(sellPrice({ ...clean, cursed: true }), sellPrice(clean), `unknown curse hidden in armor quote (tier ${tier}, level ${level})`);
  assert.equal(buyPrice({ ...clean, cursed: true }), buyPrice(clean));
  assert.equal(sellPrice({ ...clean, cursed: true, curseScanned: true }),
    Math.max(1, Math.floor(sellPrice(clean) / 2)));
}
assert.ok(Number.isFinite(buyPrice(item({ equipSlot: 'weapon', tier: NaN, level: Infinity }))));
assert.equal(baseValue(item({ name: '__proto__' })), 5);
assert.ok(buyPrice(item({ name: 'Stone of Infusion' })) >
  buyPrice(item({ textureKey: 'glyph-stone-blink' })), 'infusion outvalues ordinary glyph stones');
assert.ok(buyPrice(item({ name: 'Stone of Infusion' })) >
  buyPrice(item({ equipSlot: 'weapon', tier: 2 })), 'a charm costs more than tier-2 gear');
assert.ok(buyPrice(item({ name: 'Stone of Infusion' })) <
  buyPrice(item({ equipSlot: 'weapon', tier: 3 })), 'but less than tier-3 gear');
console.log('Shop pricing passed: categories, per-unit quotes, blind tier-only gear pricing, known-curse half-price, unknown curse hidden from quotes and no buy/sell arbitrage.');
