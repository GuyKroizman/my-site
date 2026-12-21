// Runtime-only item construction. Pure stock planning remains usable in Node.
import type { GameContext } from '../context';
import type { Entity } from '../entity';
import { saveRegistry } from '../saveRegistry';
import Wand from '../items/wand';
import { createShopState } from './shopModel';
import { isShopFloor, planShopStock, type StockSlot } from './shopStock';

export const SHOP_ITEM_IDS: Record<string, string> = {
  'potion-healing': './items/PotionOfHealing.ts:default',
  // No 'potion-strength': Strength potions are never stocked for sale (see shopStock.ts).
  'potion-experience': './items/PotionOfExperience.ts:default',
  'potion-invisibility': './items/PotionOfInvisibility.ts:default',
  'potion-toxic-gas': './items/PotionOfToxicGas.ts:default',
  'potion-liquid-flame': './items/PotionOfLiquidFlame.ts:default',
  'potion-frost': './items/PotionOfFrost.ts:default',
  'potion-haste': 'item:potion-of-haste',
  'potion-levitation': './items/PotionOfLevitation.ts:default',
  'potion-monster-detection': 'item:potion-of-monster-detection',
  'potion-berserk': './items/berserkPotion.ts:default',
  'scroll-identify': './items/ScrollOfIdentify.ts:default',
  'scroll-upgrade': './items/ScrollOfUpgrade.ts:default',
  'scroll-remove-curse': './items/ScrollOfRemoveCurse.ts:default',
  'scroll-teleport': './items/ScrollOfTeleport.ts:default',
  'scroll-rage': './items/ScrollOfRage.ts:default',
  'scroll-beckoning': './items/ScrollOfBeckoning.ts:default',
  'scroll-terror': './items/ScrollOfTerror.ts:default',
  'scroll-recharging': './items/ScrollOfRecharging.ts:default',
  'scroll-mapping': 'item:scroll-of-mapping',
  'scroll-fireball': './items/scrolloffireball.ts:default',
  'scroll-lightning': './items/scrolloflightning.ts:default',
  'wand-firebolt': './items/WandOfFirebolt.ts:default',
  'wand-frost': './items/WandOfFrost.ts:default',
  'wand-lightning': './items/WandOfLightning.ts:default',
  'wand-blast': './items/WandOfBlast.ts:default',
  'ring-accuracy': './items/RingOfAccuracy.ts:default',
  'ring-evasion': './items/RingOfEvasion.ts:default',
  'ring-elements': './items/RingOfElements.ts:default',
  'ring-haste': './items/RingOfHaste.ts:default',
  'ring-might': './items/RingOfMight.ts:default',
  'stone-blink': 'item:stone-of-blink',
  'stone-detect-curse': 'item:stone-of-detect-curse',
  'stone-infuse': 'item:stone-of-infusion',
  'stone-swap': 'item:stone-of-swap',
  'weapon': './items/tieredEquipment.ts:TieredWeapon',
  'armor': './items/tieredEquipment.ts:TieredArmor',
  'ration': './items/ration.ts:default',
  'chalice-of-nutrition': 'item:chalice-of-nutrition',
  'fang-of-the-beast': './items/FangOfTheBeast.ts:default',
  'boot': './items/Shoe.ts:default',
};

// `plan` is injectable so deterministic tests can verify a specific shelf item
// without replacing global RNG. Production always uses the normal weighted plan.
export function ensureShopState(context: GameContext, plan?: readonly StockSlot[]): void {
  const floor = context.floor;
  if (!isShopFloor(floor)) throw new RangeError('Invalid store floor');
  const shops = context.shops ??= new Map();
  const existing = shops.get(floor);
  if (existing) {
    context.shop = existing; // including a completely sold-out store; never reroll
    return;
  }
  // The normal Boot is always stocked in every store (never the Blessed Boot).
  const shop = createShopState(plan ?? planShopStock(floor, Math.random, true), spec => {
    const Ctor = saveRegistry[SHOP_ITEM_IDS[spec.kind]] as unknown as
      new (context: GameContext, x?: number, y?: number, tier?: number) => Entity;
    if (!Ctor) throw new Error(`Unknown shop item: ${spec.kind}`);
    const item = new Ctor(context, undefined, undefined, spec.tier);
    item.tier = spec.tier;
    item.level = spec.level;
    if (item instanceof Wand) { item.reconcileChargeScaling(); item.refill(); }
    return item;
  }, floor);
  shops.set(floor, shop);
  context.shop = shop;
}
