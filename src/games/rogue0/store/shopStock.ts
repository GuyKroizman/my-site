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
  'liquid-flame', 'frost', 'haste', 'levitation', 'monster-detection'].map(kind => `potion-${kind}`);
const SCROLLS = ['identify', 'upgrade', 'remove-curse', 'teleport', 'rage', 'terror',
  'recharging', 'beckoning', 'mapping'].map(kind => `scroll-${kind}`);
const WANDS = ['firebolt', 'frost', 'lightning', 'blast'].map(kind => `wand-${kind}`);
const RINGS = ['accuracy', 'evasion', 'elements', 'haste', 'might'].map(kind => `ring-${kind}`);
const ARTIFACTS = ['chalice-of-nutrition', 'fang-of-the-beast'];
const ONE_PER_SHOP = [WANDS, RINGS, ARTIFACTS];

type WeightedKind = { kind: string; weight: number };
const weighted = (kinds: string[], weight = 1): WeightedKind[] => kinds.map(kind => ({ kind, weight }));

// Berserk sits outside the ordinary potion list at half weight: it is a
// stronger, longer buff than the other potions, so shops offer it less often.
const SHOP_POTIONS: readonly WeightedKind[] = [...weighted(POTIONS), ...weighted(['potion-berserk'], 0.5)];

export const SHOP_POOLS: readonly (readonly WeightedKind[])[] = [
  [...SHOP_POTIONS, ...weighted(SCROLLS), ...weighted(['antidote'], 4)],
  [...weighted(WANDS, 3), ...weighted(RINGS, 2),
    // Blink, Infusion and Swap each have one third of Detect Curse's weight.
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

// Generate once per shop. Remove a capped category from all remaining rolls
// (rings span two shelves), preserving relative weights without retries.
export function planShopStock(floor: number = SHOP_FLOOR, random: () => number = Math.random, includeBoot = true): StockSlot[] {
  if (!Number.isInteger(floor) || floor < 1 || floor > 25) throw new RangeError('Invalid stock floor');
  const bandTier = floorProgression(floor).tier;
  const bootIndex = includeBoot ? STORE_COLUMNS + (floor % STORE_COLUMNS) : -1;
  const excluded = new Set<string>();
  return Array.from({ length: STORE_SLOTS }, (_, index) => {
    const pool = SHOP_POOLS[Math.floor(index / STORE_COLUMNS)];
    const rolled = choose(pool.filter(entry => !excluded.has(entry.kind)), random);
    // Consume one roll per slot, but never count the item replaced by the Boot.
    const kind = index === bootIndex ? 'boot' : rolled;
    const group = ONE_PER_SHOP.find(kinds => kinds.includes(kind));
    group?.forEach(member => excluded.add(member));
    const gear = kind === 'weapon' || kind === 'armor' || kind.startsWith('wand-') || kind.startsWith('ring-');
    return { kind, tier: gear ? bandTier : 1, level: 0, count: 1 };
  });
}
