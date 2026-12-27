import { floorProgression } from '../progression.ts';
import { STORE_COLUMNS, STORE_SLOTS } from './storeLayout.ts';

export const SHOP_FLOORS = [6, 11, 16, 21] as const;
export const SHOP_FLOOR = SHOP_FLOORS[0];
export const isShopFloor = (floor: number): boolean => SHOP_FLOORS.some(value => value === floor);

// Explicit content pools, not constructor names inferred at runtime. The
// renderer/item factory will resolve these ids; plans themselves need no DOM.
// Strength potions are deliberately absent: they are a bounded, guaranteed
// dungeon supply (two per five-floor band, see progression.ts), so the store
// must never offer them for sale.
const POTIONS = ['healing', 'experience', 'invisibility', 'toxic-gas',
  'liquid-flame', 'frost', 'haste', 'levitation', 'monster-detection', 'holy'].map(kind => `potion-${kind}`);
const SCROLLS = ['identify', 'upgrade', 'remove-curse', 'teleport', 'rage', 'terror',
  'recharging', 'beckoning', 'mapping'].map(kind => `scroll-${kind}`);
const WANDS = ['firebolt', 'frost', 'lightning', 'blast'].map(kind => `wand-${kind}`);
const RINGS = ['accuracy', 'evasion', 'elements', 'haste', 'might'].map(kind => `ring-${kind}`);
// Detect Curse is the common utility stone. Blink is now stocked at one
// third of its former weight — the same weight as Infusion and Swap, the
// rarer tricks — so shops offer it far less often. The other stones keep
// their weights.
const ARTIFACTS = ['chalice-of-nutrition', 'fang-of-the-beast'];

type WeightedKind = { kind: string; weight: number };
const weighted = (kinds: string[], weight = 1): WeightedKind[] => kinds.map(kind => ({ kind, weight }));

// Berserk sits outside the ordinary potion list at half weight: it is a
// stronger, longer buff than the other potions, so shops offer it less often.
const SHOP_POTIONS: readonly WeightedKind[] = [...weighted(POTIONS), ...weighted(['potion-berserk'], 0.5)];

export const SHOP_POOLS: readonly (readonly WeightedKind[])[] = [
  [...SHOP_POTIONS, ...weighted(SCROLLS), ...weighted(['antidote'], 4)],
  [...weighted(WANDS, 3), ...weighted(RINGS, 2),
    ...weighted(['stone-blink'], 1),
    ...weighted(['stone-detect-curse'], 3),
    ...weighted(['stone-infuse', 'stone-swap'], 1),
    ...SHOP_POTIONS, ...weighted(SCROLLS)],
  [...weighted(['weapon', 'armor'], 10), ...weighted(RINGS, 3), ...weighted(ARTIFACTS)],
];

export type StockSlot = {
  kind: string;
  tier: number;
  level: number;
  count: number;
};

function choose(pool: readonly WeightedKind[], random: () => number): string {
  const roll = random();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new RangeError('Stock RNG must return [0, 1)');
  let remainder = roll * pool.reduce((sum, entry) => sum + entry.weight, 0);
  for (const entry of pool) {
    remainder -= entry.weight;
    if (remainder < 0) return entry.kind;
  }
  return pool[pool.length - 1].kind;
}

// No guaranteed slot, no retries to force a particular item, no refresh on
// visits. Call only when creating a floor's shop. Duplicates are allowed.
// Injected RNG keeps tests deterministic without changing the dungeon RNG.
// The normal Boot is always stocked in every store (never the Blessed Boot).
export function planShopStock(floor: number = SHOP_FLOOR, random: () => number = Math.random, includeBoot = true): StockSlot[] {
  if (!Number.isInteger(floor) || floor < 1 || floor > 25) throw new RangeError('Invalid stock floor');
  const bandTier = floorProgression(floor).tier;
  const plan = Array.from({ length: STORE_SLOTS }, (_, index) => {
    const kind = choose(SHOP_POOLS[Math.floor(index / STORE_COLUMNS)], random);
    const gear = kind === 'weapon' || kind === 'armor' || kind.startsWith('wand-') || kind.startsWith('ring-');
    return { kind, tier: gear ? bandTier : 1, level: 0, count: 1 };
  });
  if (includeBoot) {
    // Replace a tools-row slot (row 2) so the boot sits with other utility
    // items in every store. Keep RNG consumption at one roll per slot.
    const start = STORE_COLUMNS;
    const index = start + (Math.max(0, floor) % STORE_COLUMNS);
    plan[index] = { kind: 'boot', tier: 1, level: 0, count: 1 };
  }
  return plan;
}
