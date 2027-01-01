import type { GameContext, PoisonCloud } from './context';
import type { Entity } from './entity';
import { restoreConsumableKnowledge, rememberIdentifiedWandTypes } from './entity';
import type { FeaturePlacement } from './tiles';
import type { RunSave } from './saveStorage';
import type { Registry } from './saveCodec';
import { decodeGraph } from './saveCodec';
import { retireGemsFromSave } from './saveRetiredGems.ts';
import { saveRegistry } from './saveRegistry';
import { restoreEffects } from './saveEffects';
import BasicHero from './classes/basicHero';
import classes from './classes';
import ScrollOfUpgrade from './items/ScrollOfUpgrade';
import ScrollOfRemoveCurse from './items/ScrollOfRemoveCurse';
import Ring from './items/ring';
import Wand from './items/wand';
import Chest from './items/chest';
import { TieredWeapon, WEAPON_TEXTURES } from './items/tieredEquipment';
import Shoe from './items/Shoe';
import ChaliceOfNutrition from './items/ChaliceOfNutrition';
import Antidote from './items/antidote';
import Skeleton from './monsters/skelaton';
import { CHEST_TEXTURE } from './chestTextures';
import Mimic from './monsters/mimic';
import Ghoul from './monsters/ghoul';
import Brute from './monsters/brute';
import Quloptsh from './monsters/quloptsh';
import SwarmOfFlies from './monsters/swarmOfFlies';
import { IceElemental } from './monsters/elemental';
import { ICE_ELEMENTAL_TEXTURE } from './monsters/iceElementalTexture';
import { isChasmRoomFloor, pickChasmRoomFloor, type Room } from './mapgen';
import { isShopFloor } from './store/shopStock';
import type { ShopState } from './store/shopModel';

export type SavedFloor = {
  rooms?: Room[];
  savedAt: number;
  poisonClouds?: PoisonCloud[];
  map: number[][];
  seen: boolean[][];
  features: FeaturePlacement[];
  entities: Entity[];
  up: { x: number; y: number };
  down: { x: number; y: number };
};

export type RunState = {
  shops?: Map<number, ShopState>;
  // Legacy single floor-6 store; migrated into shops during decode.
  shop?: ShopState;
  // Legacy: previously selected which store stocked the revival boot.
  shoeShopFloor?: number;
  player: BasicHero;
  floors: Map<number, SavedFloor>;
  floor: number;
  kills: number;
  // Boss floors cleared by their own win condition. Optional so v1 saves
  // written before boss floors were sealed still load.
  bossesSlain?: Set<number>;
  // The floor this run gave its chasm room to. Optional so saves written while
  // every early floor carried one still load; the scene rolls a fresh value for
  // them, which only matters for floors not yet built.
  chasmRoomFloor?: number;
  dogsFetchedHero?: boolean;
  dogReturnPending?: boolean;
  messages: string[];
  time: number;
  nextTick: number;
  knowledge: Parameters<typeof restoreConsumableKnowledge>[1];
  // Items swallowed by a chasm, keyed by the floor they will land on. They are
  // not on any floor yet, so they ride in the run save beside the floors.
  chasmFallen?: Map<number, Entity[]>;
};

// The standalone Cursed Gem is retired. Old saves decode its wire ID through
// the Gold alias in saveRegistry; repair the decoded fields into a harmless
// pile of gold so no gem (and no curse-reroll ability) survives a load.
function retireLegacyCursedGem(entity: Entity): void {
  if (entity.type !== 'item') return;
  if (entity.name !== 'Cursed Gem' && entity.textureKey !== 'cursed-gem') return;
  const amount = Number.isFinite(entity.goldAmount)
    ? Math.max(1, Math.floor(entity.goldAmount)) : 1;
  entity.goldAmount = amount;
  entity.name = `${amount} gold`;
  entity.description = 'A pile of gold coins.';
  entity.textureKey = 'gold-pile';
  entity.consumable = false;
  entity.requiresItemTarget = false;
  entity.equipSlot = 'junk';
  entity.tier = 1;
  delete (entity as any).itemTargetTitle;
  delete (entity as any).noItemTargetsMessage;
}

// v1 hydration and compatibility repairs live here, not in scene creation.
// Constructors must not be rerun for restored actors: they roll starting gear
// and attach input. Effects reattach behavior without reapplying their bonuses.
export function decodeRunSave(save: RunSave, context: GameContext, registry: Registry = saveRegistry): RunState {
  const run: RunState = decodeGraph(retireGemsFromSave(save.graph), registry, (entity: Entity) => {
    entity.context = context;
    // Old saves carry talent ranks but no earned-point counter.
    if (entity instanceof BasicHero) {
      entity.migrateTalentPoints?.();
      // Hunger became suppression when the evil affliction replaced food.
      // The meter falls the same way, so the value carries across directly;
      // only the warning flag needs its new name.
      const legacyHero = entity as any;
      if (legacyHero.suppression === undefined) {
        const max = Number.isFinite(legacyHero.maxHunger) ? legacyHero.maxHunger : 100;
        legacyHero.maxSuppression = max;
        legacyHero.suppression = Number.isFinite(legacyHero.hunger)
          ? Math.min(max, Math.max(0, legacyHero.hunger)) : max;
        legacyHero.suppressionWarned = legacyHero.hungerWarned ?? false;
      }
      delete legacyHero.hunger;
      delete legacyHero.maxHunger;
      delete legacyHero.hungerWarned;
    }
    // Friendly was retired. Cleanse old items rather than leaving an invisible
    // equipment lock or replacing it with a different, harmful curse.
    if (entity.type === 'item' && entity.curseId === 'friendly') {
      entity.cursed = false;
      entity.curseId = '';
    }
    // Hydration bypasses constructors. Upgrade artwork on every decoded actor,
    // including inactive floors, without rerolling stats, loot or sleep state.
    const monsterArt = entity instanceof Ghoul ? 'ghoul'
      : entity instanceof Brute ? 'brute'
      : entity instanceof Quloptsh ? 'quloptsh'
      : entity instanceof Skeleton ? 'skeleton' : undefined;
    if (monsterArt) {
      entity.textureKey = monsterArt;
    }
    // Decode visits every item, including equipped/carried weapons, container
    // contents, shop stock and pending chasm drops, not only floor entities.
    if (entity instanceof TieredWeapon) {
      entity.textureKey = WEAPON_TEXTURES[entity.tier - 1];
      // Tier-3 rename migration: old saves still carry 'Broadsword'.
      if (entity.tier === 3 && entity.name === 'Broadsword') entity.name = 'Falchion';
    }
    // Boss rename migration: old saves still carry 'Bone Lord' or
    // 'The Unblinking Coil'. Both name the creature now called the Writhing Maw.
    if ((entity as any)?.name === 'Bone Lord' ||
        (entity as any)?.name === 'The Unblinking Coil') {
      entity.name = 'The Writhing Maw';
    }
    // The Writhing Maw floats and hovers slowly: restore both on old saves, whose
    // serialized fields predate the change. Only the old speed is replaced so
    // later balance tweaks are not overwritten on load.
    if ((entity as any)?.name === 'The Writhing Maw') {
      entity.flying = true;
      if (entity.movementSpeed === 1) entity.movementSpeed = 0.8;
    }
    // Boot rename migration (keeps old saves readable).
    if (entity instanceof Shoe) entity.textureKey = 'junk-boot';
    // Chalice of Blood → Chalice of Nutrition: old saves decode through the
    // historical wire alias in saveRegistry but still carry the old name,
    // description, art and private counter field names. Adopt the current
    // identity from a fresh instance and carry the counters across.
    if (entity instanceof ChaliceOfNutrition) {
      const defaults = new ChaliceOfNutrition(context);
      entity.name = defaults.name;
      entity.description = defaults.description;
      entity.textureKey = defaults.textureKey;
      const legacy = entity as any;
      if (legacy.killProgress === undefined) legacy.killProgress = legacy.bloodProgress ?? 0;
      if (legacy.feedingTurns === undefined) legacy.feedingTurns = legacy.healingTurns ?? 0;
      delete legacy.bloodProgress;
      delete legacy.healingTurns;
    }
    // Ration → Antidote: old saves decode through the historical wire alias
    // in saveRegistry but still carry the ration name, description and art.
    // Adopt the current identity from a fresh instance (Chalice precedent).
    if (entity instanceof Antidote) {
      const defaults = new Antidote(context);
      entity.name = defaults.name;
      entity.description = defaults.description;
      entity.textureKey = defaults.textureKey;
    }
    // Scroll classes now carry the generic 'scroll' marker; older saves stored
    // a type-named texture (scroll-teleport, …). Normalise it — the visible
    // glyph comes from the per-run scroll_1…scroll_11 appearance assignment,
    // whose legacy names are migrated in restoreConsumableKnowledge.
    if (entity.textureKey?.startsWith('scroll-')) entity.textureKey = 'scroll';
    if ((entity as any)?.name === 'Blessed Shoe' || (entity as any)?.textureKey === 'blessed-shoe') {
      if (entity.textureKey === 'blessed-shoe') entity.textureKey = 'blessed-boot';
      if (entity.name === 'Blessed Shoe') entity.name = 'Blessed Boot';
    }
    retireLegacyCursedGem(entity);
    if (entity instanceof ScrollOfUpgrade) {
      const defaults = new ScrollOfUpgrade(context);
      Object.assign(entity, {
        requiresItemTarget: defaults.requiresItemTarget,
        itemTargetTitle: defaults.itemTargetTitle,
        noItemTargetsMessage: defaults.noItemTargetsMessage,
        description: defaults.description,
      });
    }
    // Saves written while the scroll cleansed the whole pack carry no target
    // fields (constructors do not rerun on load), so restore the single-item
    // targeting defaults here.
    if (entity instanceof ScrollOfRemoveCurse) {
      const defaults = new ScrollOfRemoveCurse(context);
      Object.assign(entity, {
        requiresItemTarget: defaults.requiresItemTarget,
        itemTargetTitle: defaults.itemTargetTitle,
        noItemTargetsMessage: defaults.noItemTargetsMessage,
        description: defaults.description,
      });
    }
    entity.effects = restoreEffects(entity.effects ?? [], entity instanceof BasicHero ? entity.artifact : undefined);
    // Older saves can contain a Maw waiting to lose its next action.
    if (entity.freezeImmune) entity.effects = entity.effects.filter(effect => effect.id !== 'frozen');
    entity.moving = false;
    entity.tweens = 0;
    if (entity instanceof BasicHero) entity.resetTransientState();
  });
  const Hero = Object.prototype.hasOwnProperty.call(classes, save.heroClass)
    ? classes[save.heroClass as keyof typeof classes] : undefined;
  if (save.version !== 2 || !Hero || !run || !(run.player instanceof Hero) || run.player.healthPoints <= 0 ||
      !(run.floors instanceof Map) || !run.floors.has(save.floor) || run.floor !== save.floor ||
      !Number.isFinite(run.time) || run.time < 0 || !Number.isFinite(run.nextTick) ||
      !Array.isArray(run.messages) || !Array.isArray(run.knowledge?.appearances) ||
      !Array.isArray(run.knowledge?.known)) throw new Error('Invalid saved run');
  if (run.bossesSlain !== undefined) {
    if (!(run.bossesSlain instanceof Set)) throw new Error('Invalid saved run');
    for (const floor of run.bossesSlain) {
      if (!Number.isInteger(floor) || floor < 1 || floor > 25) throw new Error('Invalid saved run');
    }
  }
  // A saved chasm floor must be one the generator would have rolled itself.
  if (run.chasmRoomFloor !== undefined && !isChasmRoomFloor(run.chasmRoomFloor)) {
    throw new Error('Invalid saved run');
  }
  for (const [floor, data] of run.floors) {
    if (!Number.isInteger(floor) || floor < 0 || floor > 25 || !data ||
        !Array.isArray(data.map) || !data.map.length || data.map.length > 256 ||
        !data.map.every((row: unknown) => Array.isArray(row) && row.length === data.map[0].length && row.length > 0 && row.length <= 256 && row.every(Number.isFinite)) ||
        !Array.isArray(data.features) || !Array.isArray(data.entities) || !Array.isArray(data.seen) ||
        !Number.isFinite(data.savedAt) || !data.up || !data.down) throw new Error('Invalid saved floor');
    for (const entity of data.entities) {
      if (entity instanceof Mimic) {
        entity.restoreLegacyStrength(floor);
        entity.restoreLegacyLoot(floor);
      }
      if (entity instanceof SwarmOfFlies) entity.flying = true;
      // Older saves stored the flat tilesheet chest for both containers and
      // dormant mimics; point them at the generated chest art.
      if ((entity instanceof Chest || entity instanceof Mimic) && entity.textureKey !== CHEST_TEXTURE) {
        entity.textureKey = CHEST_TEXTURE;
      }
      // Older saves stored the ice elemental as a chest atlas frame; point it
      // back at the generated crystal art when its sprite is rebuilt.
      if (entity instanceof IceElemental && entity.textureKey !== ICE_ELEMENTAL_TEXTURE) {
        entity.textureKey = ICE_ELEMENTAL_TEXTURE;
      }
    }
  }
  // Pending chasm drops are optional: saves written before the chasm chute
  // existed simply have no queue.
  if (run.chasmFallen !== undefined) {
    if (!(run.chasmFallen instanceof Map)) throw new Error('Invalid saved run');
    for (const [floor, items] of run.chasmFallen) {
      if (!Number.isInteger(floor) || floor < 2 || floor > 25 || !Array.isArray(items)) {
        throw new Error('Invalid saved chasm drop');
      }
      for (const item of items) {
        if (!item || item.type !== 'item') throw new Error('Invalid saved chasm drop');
      }
    }
  }
  // Reject corruption rather than silently replenishing purchased stock.
  const validateShop = (shop: ShopState, floor: number) => {
    if (!isShopFloor(floor) || !shop || shop.version !== 1 || shop.floor !== floor ||
        !Array.isArray(shop.stock) || shop.stock.length !== 15 || shop.stock.some(slot => !slot ||
          !Number.isSafeInteger(slot.price) || slot.price <= 0 || typeof slot.sold !== 'boolean' ||
          (slot.sold ? slot.item !== undefined : !slot.item || slot.item.type !== 'item' ||
            !Number.isSafeInteger(slot.item.count) || slot.item.count < 1))) throw new Error('Invalid saved store');
  };
  if (run.shops !== undefined && !(run.shops instanceof Map)) throw new Error('Invalid saved store');
  const shops = run.shops ?? new Map<number, ShopState>();
  for (const [floor, shop] of shops) validateShop(shop, floor);
  if (run.shop !== undefined) {
    validateShop(run.shop, 6);
    if (shops.has(6) && shops.get(6) !== run.shop) throw new Error('Conflicting saved stores');
    shops.set(6, run.shop);
  }
  run.shops = shops;
  delete run.shop;
  // Stores generated before Strength potions left the shop pools may still
  // hold one for sale. Empty those slots as sold (never restocked) so a
  // legacy save cannot sell what new stores never stock. Strength potions
  // carried or lying on floors are untouched.
  for (const shop of shops.values()) {
    for (const slot of shop.stock) {
      if (slot.item?.name === 'Potion of Strength') { slot.item = undefined; slot.sold = true; }
    }
  }
  if (run.shoeShopFloor !== undefined && !isShopFloor(run.shoeShopFloor)) throw new Error('Invalid saved store');
  const active = run.floors.get(run.floor)!;
  if (!Number.isInteger(run.player.x) || !Number.isInteger(run.player.y) ||
      active.map[run.player.y!]?.[run.player.x!] === undefined) throw new Error('Invalid saved position');
  return run;
}

// Install only after the decoded run has been validated. The scene remains
// responsible for maps, sprites, input binding and scheduler deadlines.
export function restoreRunState(context: GameContext, run: RunState): void {
  context.player = run.player;
  context.floor = run.floor;
  context.kills = run.kills;
  context.bossesSlain = run.bossesSlain ?? new Set();
  context.dogsFetchedHero = run.dogsFetchedHero === true;
  context.chasmRoomFloor = run.chasmRoomFloor ?? pickChasmRoomFloor();
  context.messages = run.messages;
  context.simulationTime = run.time;
  restoreConsumableKnowledge(context, run.knowledge);
  context.chasmFallenItems = run.chasmFallen;
  context.shops = run.shops ?? new Map();
  context.shoeShopFloor = run.shoeShopFloor;
  context.shop = context.shops.get(run.floor);
  context.storeOpen = false;
  // Store stock saved before identification was knowledge-aware was forced
  // identified. Reopen it so an old save cannot reveal an unknown kind; shared
  // knowledge still identifies what the hero has already learned. Antidotes,
  // boots and glyph stones are recognizable on sight and keep their own state.
  for (const shop of context.shops.values()) {
    for (const slot of shop.stock) {
      const item = slot.item;
      if (!item) continue;
      const knowledgeTracked = item.textureKey?.startsWith('potion-') ||
        item.textureKey?.startsWith('scroll') || item.textureKey?.startsWith('wand-') ||
        item.equipSlot === 'ring' || item.equipSlot === 'weapon' ||
        item.equipSlot === 'armor' || item.equipSlot === 'artifact';
      if (knowledgeTracked) item.identified = false;
    }
  }
  const items = [...run.player.getAllItems(), ...[...run.floors.values()].flatMap(floor => floor.entities),
    ...(run.chasmFallen ? [...run.chasmFallen.values()].flat() : [])];
  rememberIdentifiedWandTypes(context, items);
  for (const ring of [run.player.ring1, run.player.ring2]) {
    if (ring instanceof Ring) ring.onUpgrade();
  }
  const stockItems = [...context.shops.values()].flatMap(shop =>
    shop.stock.flatMap(slot => slot.item ? [slot.item] : []));
  for (const item of [...items, ...stockItems]) {
    if (item instanceof Wand) item.reconcileChargeScaling();
  }
}
