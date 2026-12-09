import type { Entity } from '../entity';

// Read intrinsic fields, not shuffled appearance textures or display names.
// Quoting/selling never invokes identify() or changes shared item knowledge.
export type PricedItem = Pick<Entity, 'name' | 'equipSlot' | 'textureKey' |
  'tier' | 'level' | 'charges' | 'cursed' | 'identified' | 'curseScanned'>;

const NAMED_VALUES: Readonly<Record<string, number>> = {
  'Ration of Food': 8,
  'Potion of Healing': 18,
  'Potion of Strength': 30,
  'Potion of Experience': 45,
  'Scroll of Identify': 20,
  'Scroll of Remove Curse': 26,
  'Scroll of Upgrade': 38,
  // The rare grass find that engraves a weapon or armor glyph. Named
  // explicitly so it outvalues the 18g utility stones.
  'Stone of Infusion': 60,
  // Revival item: store-only, stocked in every store.
  'Boot': 120,
  'Blessed Boot': 240,
};

function nonnegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

export function baseValue(item: PricedItem): number {
  const tier = Math.min(5, Math.max(1, nonnegative(item.tier)));
  const level = nonnegative(item.level);
  const wand = !!item.textureKey?.startsWith('wand-');
  // Blind pricing: unidentified gear quotes by tier alone. Upgrade level and
  // wand charges stay hidden until identification, so they must not move the
  // quote either — otherwise the price itself would reveal them. Artifacts
  // have no tier scaling in the formula, so their blind base is flat 80.
  if (!item.identified) {
    if (wand) return 34 * tier;
    if (item.equipSlot === 'weapon' || item.equipSlot === 'armor') return 26 * tier;
    if (item.equipSlot === 'ring') return 30 * tier;
    if (item.equipSlot === 'artifact') return 80;
  }
  if (wand) return 34 * tier + 3 * nonnegative(item.charges);
  if (item.equipSlot === 'weapon' || item.equipSlot === 'armor') return 26 * tier + 8 * level;
  if (item.equipSlot === 'ring') return 30 * tier + 8 * level;
  if (item.equipSlot === 'artifact') return 80 + 8 * level;
  if (Object.prototype.hasOwnProperty.call(NAMED_VALUES, item.name)) return NAMED_VALUES[item.name];
  if (item.textureKey?.startsWith('glyph-stone-')) return 18;
  if (item.textureKey?.startsWith('potion-') || /potion/i.test(item.name)) return 15;
  if (item.textureKey?.startsWith('scroll') || /scroll/i.test(item.name)) return 18;
  return 5; // Legacy/junk backpack items can still be sold.
}

// All quotes are per unit. Whole-stack totals are computed by the transaction.
// The buy quote never depends on curse status either (shelf stock is uncursed
// regardless), so a shelf price cannot reveal a curse.
export function buyPrice(item: PricedItem): number {
  return Math.max(5, Math.round(baseValue(item) * 1.5 / 5) * 5);
}

export function sellPrice(item: PricedItem): number {
  const ordinary = Math.max(1, Math.floor(baseValue(item) * 0.4));
  // Halve only a curse the player already knows about — identified or
  // curse-scanned, the same knowledge the store and inventory UI display.
  // An unknown curse must not move the quote: a lower price on unidentified
  // cursed armor (or any other gear) would itself reveal the curse.
  // Gold is integer-valued: halve the normal quote, round down, minimum 1g.
  const knownCursed = item.cursed && (item.identified || item.curseScanned);
  return knownCursed ? Math.max(1, Math.floor(ordinary / 2)) : ordinary;
}
