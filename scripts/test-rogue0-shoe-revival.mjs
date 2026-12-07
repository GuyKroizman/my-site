import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('shoe-revival');
import assert from 'node:assert/strict';
import fs from 'node:fs';

// --- Source/plan invariants ---
const scene0 = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
const uiSrc = fs.readFileSync('src/games/rogue0/ui.ts', 'utf8');
const contextSrc = fs.readFileSync('src/games/rogue0/context.ts', 'utf8');
const dungeonSrc = fs.readFileSync('src/games/rogue0/dungeon.ts', 'utf8');
const heroTargetingSrc = fs.readFileSync('src/games/rogue0/heroTargeting.ts', 'utf8');
const plan = fs.readFileSync('src/games/rogue0/PLAN.md', 'utf8');
const quloptsh = fs.readFileSync('src/games/rogue0/monsters/quloptsh.ts', 'utf8');
const shoeRevivalSrc = fs.readFileSync('src/games/rogue0/shoeRevival.ts', 'utf8');
const ritualSrc = fs.readFileSync('src/games/rogue0/shoeBlessingRitual.ts', 'utf8');
const shopItemsSrc = fs.readFileSync('src/games/rogue0/store/shopItems.ts', 'utf8');
const entitySrc = fs.readFileSync('src/games/rogue0/entity.ts', 'utf8');
const combatSrc = fs.readFileSync('src/games/rogue0/combatApplication.ts', 'utf8');
const heroSrc = fs.readFileSync('src/games/rogue0/classes/basicHero.ts', 'utf8');
const itemPresentationSrc = fs.readFileSync('src/games/rogue0/itemPresentation.ts', 'utf8');
import { applyInspectChoice } from '../src/games/rogue0/context.ts';
import { BOOT_RITUAL_ILLUSTRATION_TEXTURE } from '../src/games/rogue0/bootRitualIllustration.ts';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
import { createInventoryActions } from '../src/games/rogue0/inventory.ts';
import { clearFloorSprite, clearItemUI, placeFloorItem } from '../src/games/rogue0/itemPresentation.ts';
import { terrainFor } from '../src/games/rogue0/terrain.ts';

assert.ok(!/loot: \[false, Shoe\]/.test(quloptsh), 'Quloptsh must not drop revival boot');
assert.ok(!/\[Shoe, 1\]/.test(scene0), 'Boot must not be in LOOT_TABLE');
assert.ok(/BOOT_RITUAL_MURAL_FRAME|SHOE_RITUAL_MURAL_FRAME/.test(scene0), 'floor 7 ritual mural is wired in scene');
assert.ok(/BOOT_RITUAL_ILLUSTRATION_TEXTURE/.test(dungeonSrc), 'mural description carries the ceremony illustration key');
assert.ok(/illustration: info\.illustration/.test(heroTargetingSrc), 'inspect choice forwards the illustration key');
assert.ok(/inspectedTerrainIllustration/.test(contextSrc), 'illustration key travels through the inspect context');
assert.ok(/inspectIllustration/.test(uiSrc) && /generateBootRitualIllustration/.test(uiSrc), 'inspect modal draws the ceremony illustration');
assert.ok(/floor-7 mural/i.test(plan), 'plan documents the floor-7 ritual mural');
assert.ok(/find\(item => item instanceof BlessedShoe\)/.test(shoeRevivalSrc), 'blessed priority');
assert.ok(/onForgetFloorMemory/.test(shoeRevivalSrc), 'normal revive forgets floor memory');
assert.ok(/DroppedBackpack/.test(shoeRevivalSrc), 'normal revive drops backpack container');
assert.ok(/player\.ring1, player\.ring2, player\.artifact/.test(shoeRevivalSrc), 'rings/artifact dropped');
assert.ok(/container\.sprite[\s\S]{0,40}setDepth/.test(shoeRevivalSrc), 'dropped backpack kept above loose items');
assert.ok(/always stocked in every store/.test(shopItemsSrc), 'every store stocks a normal Boot');
assert.ok(/tryRevive/.test(entitySrc), 'entity removal guards player revive');
assert.ok(/tryRevive/.test(combatSrc), 'combat application guards player revive');
assert.ok(/tryReviveHero/.test(heroSrc), 'hero refresh/death paths use revive logic');
assert.ok(/onFloorItemPlaced/.test(scene0), 'ritual wired to floor item placement');
assert.ok(/import \{ tryBlessShoeRitual \} from '\.\/shoeBlessingRitual';/.test(scene0), 'ritual is statically imported by the scene');
assert.ok(!/import\('\.\/shoeBlessingRitual'\)/.test(scene0), 'ritual must not depend on a dynamic import whose failure is swallowed');
// shoeShopFloor may remain in saves for compatibility but is no longer required for stock selection.
assert.ok(/context\.onFloorItemPlaced\?\.\(item\)/.test(itemPresentationSrc), 'floor placement hook fires for placed/thrown items');
assert.ok(/shatterPotion/.test(heroSrc), 'thrown potions shatter path exists');

// --- Shop: every store stocks a normal Boot; Blessed Boot never sold ---
import { planShopStock, isShopFloor, SHOP_FLOORS } from '../src/games/rogue0/store/shopStock.ts';
import { buyPrice } from '../src/games/rogue0/store/shopPricing.ts';
{
  for (const floor of [6, 11, 16, 21]) {
    const planSlots = planShopStock(floor, () => 0.2);
    const boots = planSlots.filter(slot => slot.kind === 'boot');
    assert.equal(boots.length, 1, 'each store stocks exactly one normal Boot');
    assert.ok(planSlots.every(slot => slot.kind !== 'blessed-boot' && slot.kind !== 'blessed-shoe'), 'Blessed Boot never stocked');
  }
  assert.ok(SHOP_FLOORS.every(isShopFloor));
  assert.equal(buyPrice({ name: 'Boot', equipSlot: 'junk', textureKey: 'junk-boot', tier: 1, level: 0, charges: 0, cursed: false }), 180);
  assert.equal(buyPrice({ name: 'Blessed Boot', equipSlot: 'junk', textureKey: 'blessed-boot', tier: 1, level: 0, charges: 0, cursed: false }), 360);
}

// --- Ritual logic (structure checks) ---
assert.ok(/\[\[1, 0\], \[-1, 0\]\]/.test(ritualSrc) || /x - 1/.test(ritualSrc), 'ritual checks left/right');
assert.ok(/\[\[0, 1\], \[0, -1\]\]/.test(ritualSrc) || /y - 1/.test(ritualSrc), 'ritual checks above/below');
assert.ok(/BerserkPotion/.test(ritualSrc) && /PotionOfHealing/.test(ritualSrc), 'ritual requires berserk and healing potions');
assert.ok(/BlessedShoe/.test(ritualSrc) && /removeEntity/.test(ritualSrc), 'ritual transforms and consumes');
assert.ok(/sfx\.playerDeath|playerDeath/.test(shoeRevivalSrc), 'revival cues death sound');
assert.ok(/sfx\.revive|revive\(\)/.test(shoeRevivalSrc), 'revival plays revive sound/animation cues');
assert.ok(/playerDeath/.test(scene0) || /gameover/.test(scene0), 'death presentation wired in scene');

// --- Save/load persistence & registry shape checks ---
{
  const regSrc = fs.readFileSync('src/games/rogue0/saveRegistry.ts', 'utf8');
  assert.ok(/item:blessed-shoe/.test(regSrc), 'BlessedShoe registered for saves');
  assert.ok(/item:dropped-backpack/.test(regSrc), 'DroppedBackpack registered for saves');
}

// --- Mural inspection carries the illustration, and other inspections clear it ---
{
  const context = {
    visibleTiles: new Set(), entities: [], messages: [],
    inspectMode: false, throwMode: false, pinching: false, panning: false, mapGesture: false
  };
  applyInspectChoice(context, {
    kind: 'terrain', label: 'Ritual mural', description: 'A mural depicting a ritual.',
    illustration: BOOT_RITUAL_ILLUSTRATION_TEXTURE
  });
  assert.equal(context.inspectedTerrainIllustration, BOOT_RITUAL_ILLUSTRATION_TEXTURE);
  applyInspectChoice(context, { kind: 'entity', entity: { displayName: 'Rat' } });
  assert.equal(context.inspectedTerrainIllustration, undefined, 'entity inspection drops the illustration');
}

// --- Blessing ritual: real drop path (inventory drop -> placeFloorItem -> hook) ---
{
  const { Entity, removeEntity } = load('src/games/rogue0/entity.ts');
  Entity.prototype.init = function (context, x, y) { Object.assign(this, { context, x, y }); };
  const Shoe = load('src/games/rogue0/items/Shoe.ts', { Entity }).default;
  const BlessedShoe = load('src/games/rogue0/items/BlessedShoe.ts', { Entity }).default;
  const BerserkPotion = load('src/games/rogue0/items/berserkPotion.ts', {
    Entity, removeEntity, dungeon: { log() {} }, applyEffect() {}, createStrengthenedEffect() {}
  }).default;
  const PotionOfHealing = load('src/games/rogue0/items/PotionOfHealing.ts', {
    Entity, removeEntity, dungeon: { log() {} }, applyEffect() {}, createPotionHealingEffect() {},
    cureDebuffs: () => [], POTION_HEAL_TICKS: 5, spawnEntityFloatingText() {}
  }).default;
  const { tryBlessShoeRitual } = load('src/games/rogue0/shoeBlessingRitual.ts', {
    Entity, removeEntity, Shoe, BlessedShoe, BerserkPotion, PotionOfHealing,
    dungeon: { log: (context, message) => context.messages.push(message) },
    terrainFor,
  });

  // Mirrors scene0 wiring and the hero's real inventory drop (dropItem splits
  // stacks, commits the floor position, then placeFloorItem fires the hook).
  function ritualWorld() {
    const context = {
      entities: [], messages: [],
      currentLevel: Array.from({ length: 11 }, () => Array(11).fill(0)),
      scene: undefined, map: undefined, saveNow() {}
    };
    context.onFloorItemPlaced = (item) => tryBlessShoeRitual(context, item);
    const owner = {
      context, backpack: [], capacity: 20, gold: 0, x: 5, y: 5,
      canAct: () => true, spendTurn() {}
    };
    const inventory = createInventoryActions({
      log: (ctx, message) => ctx.messages.push(message),
      equipSound() {},
      removeEntity,
      removeEffect() {},
      clearFloorSprite, clearItemUI, placeFloorItem,
    });
    const boot = new Shoe(context);
    const healing = new PotionOfHealing(context); healing.count = 2;
    const berserk = new BerserkPotion(context); berserk.count = 2;
    for (const item of [boot, healing, berserk]) {
      owner.backpack.push(item);
      context.entities.push(item); // carried items live in the entity list with no floor tile
    }
    const dropAt = (ctor, x, y) => {
      const item = owner.backpack.find(candidate => candidate instanceof ctor);
      assert.ok(item, `backpack still holds a ${ctor.name} to drop`);
      owner.x = x; owner.y = y;
      inventory.dropItem(owner, item);
    };
    return { context, owner, boot, dropAt };
  }
  const floorItems = (context) => context.entities.filter(entity => entity.type === 'item');
  const blessedBoot = (context) => floorItems(context).find(item => item instanceof BlessedShoe);

  // Boot dropped first, potions around it (from stacks): the last drop completes it.
  {
    const { context, dropAt } = ritualWorld();
    const cx = 5, cy = 5;
    dropAt(Shoe, cx, cy);
    dropAt(PotionOfHealing, cx, cy - 1);
    dropAt(PotionOfHealing, cx, cy + 1);
    dropAt(BerserkPotion, cx - 1, cy);
    assert.equal(blessedBoot(context), undefined, 'no blessing before the cross is complete');
    dropAt(BerserkPotion, cx + 1, cy);
    const blessed = blessedBoot(context);
    assert.ok(blessed, 'completed cross blesses the boot');
    assert.deepEqual([blessed.x, blessed.y], [cx, cy], 'Blessed Boot stays at the center tile');
    assert.equal(floorItems(context).length, 1, 'ritual consumes the boot and all four potions');
    assert.ok(context.messages.includes('The ritual is complete. The Boot becomes a Blessed Boot!'));
  }

  // Boot dropped last into a waiting cross also completes it.
  {
    const { context, dropAt } = ritualWorld();
    const cx = 5, cy = 5;
    dropAt(PotionOfHealing, cx, cy - 1);
    dropAt(PotionOfHealing, cx, cy + 1);
    dropAt(BerserkPotion, cx - 1, cy);
    dropAt(BerserkPotion, cx + 1, cy);
    assert.equal(blessedBoot(context), undefined, 'no blessing without the boot');
    dropAt(Shoe, cx, cy);
    assert.ok(blessedBoot(context), 'boot dropped last completes the ritual');
    assert.equal(floorItems(context).length, 1, 'ritual consumes the boot and all four potions');
  }

  // Swapped axes (Berserk above/below, Healing left/right) must not trigger.
  {
    const { context, dropAt } = ritualWorld();
    const cx = 5, cy = 5;
    dropAt(Shoe, cx, cy);
    dropAt(BerserkPotion, cx, cy - 1);
    dropAt(BerserkPotion, cx, cy + 1);
    dropAt(PotionOfHealing, cx - 1, cy);
    dropAt(PotionOfHealing, cx + 1, cy);
    assert.equal(blessedBoot(context), undefined, 'swapped axes do not bless');
    assert.equal(floorItems(context).length, 5, 'failed ritual leaves the reagents on the floor');
  }

  // A blocking terrain feature on a reagent tile invalidates the cross.
  {
    const { context, dropAt } = ritualWorld();
    const cx = 5, cy = 5;
    terrainFor(context).setFeature(cx, cy - 1, 'chasm');
    dropAt(Shoe, cx, cy);
    dropAt(PotionOfHealing, cx, cy - 1);
    dropAt(PotionOfHealing, cx, cy + 1);
    dropAt(BerserkPotion, cx - 1, cy);
    dropAt(BerserkPotion, cx + 1, cy);
    assert.equal(blessedBoot(context), undefined, 'cross on a chasm tile does not bless');
  }
}

console.log('Boot revival tests passed.');
