import { itemTextureDensity } from '../rendering';
import { xpForHeroLevel } from '../progression';
import type { EntityType } from "../entity";
import { Entity, removeEntity, identify } from "../entity";
import type { GameContext } from "../context";
import dungeon from "../dungeon";
import Wand from "../items/wand";
import { terrainFor } from '../terrain';
import { hasClearProjectilePath, projectileLandingTile } from "../fov";
import { sfx } from "../audio";
import {
  applyEffect,
  createBurningEffect,
  createChilledEffect,
  createFrozenEffect,
  createPoisonedEffect,
  removeEffect,
  hasEffect
} from "../effects";
import { resolveAttack } from "../combat";
import { announceHit, isEnemyVisible } from '../combatFeedback';
import { applyAttackResult } from '../combatApplication';
import { heroInventory } from '../heroInventory';
import { tryReviveHero } from '../shoeRevival';
import { splitStackItem, type EquipSlotKey } from '../inventory';
import { placeFloorItem } from '../itemPresentation';
import { stashChasmFallen } from '../chasmDrops';
import { tryFuseWands } from '../wandFusion';
import { gateZapRaises, nextGateDecayAfterHit, GATE_MAX_HEIGHT } from '../factoryGate';
import { potionSplashCells } from '../potionSplash';
import { heroStatsText } from '../heroViewModel';
import {
  TALENT_TREE,
  talentNodesFor,
  talentNodeById,
  talentRankOf,
  spentTalentRanks,
  isTalentUnlocked,
  talentBonus,
  type HeroClassName,
  type TalentNode,
} from '../talents/talentTree';

import { heroControlsFor } from '../heroControls';
import { hostileAtTile, isHostile } from '../heroControlRules';
import { actorFootprint } from '../actorBodies.ts';
import { footprintContains } from '../footprint.ts';
import type { HeroControlHost, PointerPosition } from '../heroControlTypes';
import { showFireAbsorption, spawnEntityFloatingText } from "../floatingText";
import type { ActionKind } from "../timing";

// A thrown Potion of Frost is especially dangerous to fire elementals: the
// flask's cold payload hits them directly before the normal frozen splash.
const FROST_POTION_FIRE_DAMAGE = 4;

// Every talent is a passive: the game has no active class abilities.
// Legacy view of each class's tier-1 root, kept for the scenario panel and old
// callers; the full tree lives in talents/talentTree.ts and is used for ranks.
export const CLASS_TALENTS = Object.fromEntries(
  (Object.keys(TALENT_TREE) as HeroClassName[]).map(cls => [cls, [talentNodesFor(cls)[0]]])
) as Record<HeroClassName, TalentNode[]>;

/** Rank cap for every talent. */
export const MAX_TALENT_RANK = 2;

export default class BasicHero extends Entity implements HeroControlHost {
  private get controls() { return heroControlsFor(this.context); }

  name: string = "The Hero";
  description: string = "A brave adventurer";
  actionReady: boolean = true;
  healthPoints: number = 30;
  maxHealthPoints: number = 30;
  heroNumber: number;
  receivedLabDagger = false;
  suppression: number = 30;
  maxSuppression: number = 100;
  gold: number = 0;
  private suppressionWarned: boolean = false;
  private regenerationTicks: number = 0;
  xp: number = 0;
  level: number = 1;
  talentClass?: HeroClassName;
  talentRanks: Record<string, number> = {};
  talentPointsEarned = 0;

  get availableTalents() {
    return this.talentClass ? CLASS_TALENTS[this.talentClass] : [];
  }

  get talentTreeNodes(): TalentNode[] {
    return talentNodesFor(this.talentClass);
  }

  talentRank(id: string): number {
    return this.talentTreeNodes.some(entry => entry.id === id)
      ? talentRankOf(this.talentRanks ?? {}, id) : 0;
  }

  spentTalentRankCount(): number {
    return spentTalentRanks(this.talentRanks ?? {}, this.talentClass);
  }

  get talentPoints(): number {
    // Fixtures and very old saves may lack the counter; derive it once.
    const earned = Number.isFinite(this.talentPointsEarned)
      ? this.talentPointsEarned : Math.max(0, this.level - 1);
    return Math.max(0, earned - this.spentTalentRankCount());
  }

  talentBonusValue(kind: Parameters<typeof talentBonus>[0]): number {
    return talentBonus(kind, this.talentRanks ?? {}, this.talentClass);
  }

  learnTalent(id: string): boolean {
    const entry = talentNodeById(id);
    if (this.healthPoints <= 0 || !entry || !this.talentTreeNodes.some(node => node.id === id) ||
        this.talentPoints <= 0 || this.talentRank(id) >= entry.maxRank ||
        !isTalentUnlocked(entry, this.talentRanks ?? {}, this.level)) return false;
    this.talentRanks[id] = this.talentRank(id) + 1;
    if (entry.bonus?.kind === "maxHealth") {
      this.maxHealthPoints += entry.bonus.amount;
      this.healthPoints += entry.bonus.amount;
    }
    dungeon.log(this.context, `Learned ${entry.name} (${this.talentRank(id)}/${entry.maxRank}).`);
    return true;
  }

  awardTalentPoint(): void {
    this.talentPointsEarned = (Number.isFinite(this.talentPointsEarned) ? this.talentPointsEarned : 0) + 1;
    dungeon.log(this.context, "Talent point earned! Open the talent tree (T) to spend it.");
  }

  // Old saves have ranks but no explicit earned counter. Keep their ranks,
  // grant the new level-based entitlement, and drop foreign/retired ids so
  // they cannot consume points they never earned.
  migrateTalentPoints(): void {
    if (this.talentPointsEarned == null || !Number.isFinite(this.talentPointsEarned)) {
      this.talentPointsEarned = Math.max(this.spentTalentRankCount(), this.level - 1);
    }
    const valid = new Set(this.talentTreeNodes.map(entry => entry.id));
    for (const id of Object.keys(this.talentRanks ?? {})) {
      if (!valid.has(id)) delete this.talentRanks[id];
    }
  }
  baseAttack: number = 0;
  strength: number = 10;
  textureKey = 'hero-color';
  moving: boolean = false;
  type: EntityType = "player";

  // Equipment slots + backpack (G6). One item per slot; the backpack holds
  // everything else up to `capacity`.
  weapon: Entity | undefined;
  armor: Entity | undefined;
  ring1: Entity | undefined;
  ring2: Entity | undefined;
  artifact: Entity | undefined;
  backpack: Entity[] = [];
  quickslots: (Entity | undefined)[] = Array(4).fill(undefined);
  // Runtime control state shared with the input/targeting facade; reset on load.
  zapping = false;

  canQuickslot(item: Entity): boolean {
    return item instanceof Wand || item.consumable;
  }

  quickslotItem(index: number): Entity | undefined {
    const item = this.quickslots[index];
    if (item && !this.getAllItems().includes(item)) this.quickslots[index] = undefined;
    return this.quickslots[index];
  }

  assignQuickslot(index: number, item: Entity): boolean {
    if (index < 0 || index >= this.quickslots.length || !Number.isInteger(index) ||
        !this.getAllItems().includes(item) || !this.canQuickslot(item)) return false;
    this.quickslots[index] = item;
    return true;
  }

  activateQuickslot(index: number): void {
    const item = this.quickslotItem(index);
    if (item) this.useItem(item);
  }
  capacity: number = 20;

  inputBuffer: string[] = [];
  walkPath: Array<{ x: number; y: number }> = [];
  acknowledgedWalkEnemies = new Set<Entity>();
  walkTargetEntity?: Entity;

  constructor(context: GameContext) {
    super();

    // Make the context available before init() so subclasses can add their
    // starting gear in their constructors.
    this.context = context;
    this.heroNumber = context.heroNumber ?? 1;

    this.bindInput();
  }

  /** Runtime-only control state is never resumed from a browser checkpoint. */
  resetTransientState(): void {
    this.inputBuffer = [];
    this.walkPath = [];
    this.acknowledgedWalkEnemies = new Set();
    this.walkTargetEntity = undefined;
    this.zapping = false;
  }

  /** Also used after restoring the hero without rerolling its starting gear. */
  bindInput(): void {
    this.controls.bindInput(this);
  }

  turn() {
    if (!this.sprite) {
      throw new Error("Error in PlayerCharacter sprite is undefined");
    }
    if (this.healthPoints <= 6) {
      this.sprite.tint = Phaser.Display.Color.GetColor(255, 0, 0);
    } else {
      this.sprite.clearTint();
    }

    // Execute buffered input as soon as the player can act.
    this.drainInputBuffer();

    // Continue an auto-walk started by a tap, one step per turn.
    this.stepAutoWalk();
  }

  canAct(): boolean {
    return this.actionReady && !this.moving && !this.context.cellOpening && !hasEffect(this, "frozen") && !hasEffect(this, "stunned");
  }

  spendTurn(action: ActionKind = "wait"): void {
    this.spendTime(action, this.currentWeapon()?.attackDelay ?? this.attackDelay);
  }

  bufferKey(key: string): void {
    this.controls.bufferKey(this, key);
  }

  drainInputBuffer(): void {
    this.controls.drainInputBuffer(this);
  }

  // Compatibility facade: callers and saved fields stay on the hero, while
  // storage/equipment rules live in the independently testable inventory core.
  slotFor(item: Entity): EquipSlotKey | undefined {
    return heroInventory.slotFor(this, item);
  }

  slotOf(item: Entity): EquipSlotKey | undefined {
    return heroInventory.slotOf(this, item);
  }

  getAllItems(): Entity[] {
    return heroInventory.allItems(this);
  }

  addItem(item: Entity): boolean {
    return heroInventory.addItem(this, item);
  }

  recoverItems(items: Entity[]): Entity[] {
    return heroInventory.recoverItems(this, items);
  }

  sortBackpack(): void {
    heroInventory.sortBackpack(this);
  }

  equipItem(item: Entity): void {
    heroInventory.equipItem(this, item);
  }

  unequipItem(item: Entity): void {
    heroInventory.unequipItem(this, item);
  }

  dropItem(item: Entity): void {
    heroInventory.dropItem(this, item);
  }

  // Use a consumable. Identifies it (if needed) and runs its consume effect.
  useItem(item: Entity): boolean {
    if (!this.getAllItems().includes(item)) return false;
    // Tapping the wand that is already aiming fires at the highlighted enemy.
    // Changing your mind means opening the backpack, which cancels targeting.
    // With nothing hostile under the cursor the tap only deselects, so a stray
    // second tap never spends a charge or a turn.
    if (item instanceof Wand && this.zapping && this.context.throwMode &&
        this.context.throwItem === item) {
      const { cursorX, cursorY } = this.context;
      const target = cursorX !== undefined && cursorY !== undefined
        ? hostileAtTile(this.context, cursorX, cursorY) : undefined;
      if (target && isEnemyVisible(this.context, target)) {
        this.throwAt(target.x!, target.y!);
      } else {
        this.cancelThrow();
      }
      return false;
    }
    if (!this.canAct()) return false;
    if (item instanceof Wand) {
      if (item.charges <= 0) {
        return false;
      }
      this.beginThrow(item, true);
      return false;
    }
    if (!item.consumable) return false;

    if (item.requiresItemTarget) {
      if (!this.getAllItems().some(target => item.canTargetItem(target))) {
        dungeon.log(this.context, item.noItemTargetsMessage);
        return false;
      }
      this.context.onChooseItemTarget?.(item);
      return false; // Selecting/cancelling is free; confirmation consumes it.
    }
    // Glyph stones are thrown, not consumed in place. "Use" is a shortcut to
    // the same targeting flow as the Throw inventory action.
    if (item.throwToUse) {
      this.beginThrow(item);
      return false;
    }
    if (!item.identified) {
      identify(item);
    }
    const previousMessages = this.context.messages.join("\n");
    item.equip();
    if (this.context.messages.join("\n") === previousMessages) {
      dungeon.log(this.context, `You use ${item.name}.`);
    }
    // Teleport has its own success cue; a failed scroll should not sound like a drink.
    if (item.name !== 'Scroll of Teleport') sfx.potion();
    this.spendTurn("use");
    return true;
  }

  // Numbered key / click action for a backpack cell: consume if consumable,
  // otherwise try to equip it.
  useOrEquipBackpackSlot(index: number): void {
    if (!this.canAct()) return;
    const item = this.backpack[index];
    if (!item) return;

    if (item.consumable || item instanceof Wand) {
      this.useItem(item);
    } else {
      this.equipItem(item);
    }
  }

  removeItem(item: Entity): void {
    heroInventory.removeItem(this, item);
  }

  removeItemsByProperty<K extends keyof Entity>(property: K, value: Entity[K]): void {
    heroInventory.removeItemsByProperty(this, property, value);
  }

  removeCurse(target?: Entity): void {
    heroInventory.removeCurse(this, target);
  }

  equippedItems(): Entity[] {
    return heroInventory.equippedItems(this);
  }

  currentWeapon() {
    return this.weapon;
  }

  strengthDeficit(item?: Entity): number {
    return item ? Math.max(0, item.requiredStrength - this.strength) : 0;
  }

  get effectiveAccuracy(): number {
    const base = this.accuracy / Math.pow(1.2, this.strengthDeficit(this.weapon));
    // Wayward curse halves accuracy while the cursed weapon stays equipped.
    return this.weapon?.cursed && this.weapon?.curseId === "wayward" ? base * 0.5 : base;
  }

  get effectiveEvasion(): number {
    return (this.evasion + this.talentBonusValue("evasion")) / Math.pow(1.2, this.strengthDeficit(this.armor));
  }

  movementCostMultiplier(): number {
    const bulk = this.armor?.cursed && this.armor?.curseId === "bulk" ? 2 : 1;
    return bulk * Math.pow(1.2, this.strengthDeficit(this.armor));
  }

  attackCostMultiplier(): number {
    const haste = typeof this.talentBonusValue === "function"
      ? Math.max(0, 1 - this.talentBonusValue("haste")) : 1;
    return Math.pow(1.2, this.strengthDeficit(this.weapon)) * Math.max(0.5, haste);
  }

  attack() {
    let total = this.baseAttack;
    if (this.weapon) {
      total += this.weapon.damage();
    }
    for (const item of [this.ring1, this.ring2, this.artifact]) {
      if (item) total += item.damage();
    }
    if (this.healthPoints <= this.maxHealthPoints / 2) {
      total += this.talentBonusValue("lowHpDamage");
    }
    const type = this.weapon?.damageType;
    if (type === "fire" || type === "shock" || type === "magic") {
      total += this.talentBonusValue("typedDamage");
    }
    total += typeof this.suppressionDamageBonus === "function" ? this.suppressionDamageBonus() : 0;
    return total;
  }

  protection() {
    let total = this.talentBonusValue("armor");
    if (this.armor) {
      total += this.armor.protection();
    }
    for (const item of [this.ring1, this.ring2, this.artifact]) {
      if (item) total += item.protection();
    }
    return total;
  }

  // Second Wind: +1 damage per rank per 5 hero levels while the affliction
  // is Active, double while Critical. This replaces healing; the affliction
  // damage at Critical still applies.
  suppressionDamageBonus(): number {
    if (typeof this.talentBonusValue !== "function") return 0;
    const ranks = this.talentBonusValue("suppressionDamage");
    if (ranks <= 0) return 0;
    const level = Number.isFinite(this.level) && this.level > 0 ? this.level : 1;
    const perRank = Math.max(1, Math.floor(level / 5));
    const multiplier = this.suppressionState === "Critical" ? 2 : this.suppressionState === "Active" ? 1 : 0;
    return ranks * perRank * multiplier;
  }

  // Class passive healing paid in the same upkeep settlement as talent regen.
  protected passiveRegenPerTick(): number { return 0; }

  get suppressionState(): "Normal" | "Active" | "Critical" {
    if (this.suppression <= 0) return "Critical";
    return this.suppression < 30 ? "Active" : "Normal";
  }

  // Shared by upkeep and the auto-walk forecast. Metabolism doubles the drain.
  get suppressionDrain(): number {
    return this.armor?.cursed && this.armor?.curseId === "metabolism" ? 0.5 : 0.25;
  }

  refresh() {
    const wasCritical = this.suppression === 0;
    this.suppression = Math.max(0, this.suppression - this.suppressionDrain);

    // Warn once when the affliction first becomes Active, not every tick.
    if (this.suppression > 0 && this.suppression < 30 && !this.suppressionWarned) {
      this.suppressionWarned = true;
      dungeon.log(this.context, "The evil affliction is active. Natural healing has stopped.");
    }

    // Settle this tick's affliction damage and passive healing together,
    // before any death check.
    const critical = this.suppression === 0;
    const afflictionDamage = critical ? 1 : 0;

    // Normal: regain 1 HP every 3 world-time units; Active stops natural healing.
    let naturalHeal = 0;
    if (this.suppressionState === "Normal" && this.healthPoints < this.maxHealthPoints) {
      this.regenerationTicks = (this.regenerationTicks ?? 0) + 1;
      if (this.regenerationTicks >= 3) {
        naturalHeal = 1;
        this.regenerationTicks = 0;
      }
    } else {
      this.regenerationTicks = 0;
    }

    // Passive healing does not function while Critical: talent regen is
    // suppressed, and class passives (see Cleric) gate themselves the same
    // way. Finite magical healing is unaffected.
    const healing = naturalHeal
      + (critical ? 0 : this.talentBonusValue("regen"))
      + this.passiveRegenPerTick();

    if (afflictionDamage > 0) {
      // Stop once on entering Critical, not when knowingly resuming travel.
      this.takeDamage(1, !wasCritical);
      spawnEntityFloatingText(this, "-1");
    }
    if (healing > 0) {
      this.healthPoints = Math.min(this.maxHealthPoints, this.healthPoints + healing);
      if (naturalHeal > 0) spawnEntityFloatingText(this, "+1", "#6aff6a");
    }
    if (afflictionDamage > 0 && this.healthPoints <= 0 && !tryReviveHero(this.context)) {
      removeEntity(this.context, this);
    }
  }

  restoreSuppression(amount: number): void {
    this.suppression = Math.min(this.maxSuppression, this.suppression + amount);
    if (this.suppression >= 30) {
      this.suppressionWarned = false;
    }
  }

  xpForNextLevel(): number {
    return xpForHeroLevel(this.level);
  }

  gainXp(amount: number) {
    if (amount <= 0) return;
    this.xp += amount;
    while (this.xp >= this.xpForNextLevel()) {
      this.xp -= this.xpForNextLevel();
      this.level += 1;
      this.maxHealthPoints += 5;
      this.baseAttack += 1;
      sfx.levelUp();
      dungeon.log(this.context, `You leveled up! You are now level ${this.level} (+5 HP, +1 ATK).`);
      this.awardTalentPoint();
    }
  }

  // Control facade: public for the explicit HeroControlHost contract. The
  // factories own policy; actor methods/state and existing callers stay stable.
  processTouchInput(context: GameContext, event: PointerPosition): void {
    this.controls.processTouchInput(this, context, event);
  }

  cursorActive(): boolean {
    return this.controls.cursorActive(this);
  }

  isCursorKey(key: string): boolean {
    return this.controls.isCursorKey(this, key);
  }

  cursorDir(key: string): { dx: number; dy: number } | undefined {
    return this.controls.cursorDir(this, key);
  }

  inspectOrSearch(): void {
    this.controls.inspectOrSearch(this);
  }

  toggleInspectMode(): void {
    this.controls.toggleInspectMode(this);
  }

  // SPD-style search (looking glass): reveal hidden traps around the hero.
  // Costs a full turn.
  waitTurn(): void {
    if (!this.canAct()) return;
    this.walkPath = [];
    this.spendTurn("wait");
  }

  search(): void {
    if (!this.canAct()) return;
    if (this.x === undefined || this.y === undefined) return;

    const found = dungeon.searchAround(this.x, this.y);
    if (found > 0) {
      dungeon.log(
        this.context,
        found === 1
          ? "You search and uncover a secret!"
          : `You search and uncover ${found} secrets!`
      );
    } else {
      dungeon.log(this.context, "You search but find nothing.");
    }

    this.walkPath = [];
    this.spendTurn("search");
  }

  nextStepToward(tx: number, ty: number): { x: number; y: number } | null {
    return this.controls.nextStepToward(this, tx, ty);
  }

  setWalkTarget(tx: number, ty: number, target?: Entity): void {
    this.controls.setWalkTarget(this, tx, ty, target);
  }

  stepAutoWalk(): void {
    this.controls.stepAutoWalk(this);
  }

  tryStepIntoChasm(x: number, y: number): boolean {
    return this.controls.tryStepIntoChasm(this, x, y);
  }

  exitCursorModes(): void {
    this.controls.exitCursorModes(this);
  }

  moveCursor(dx: number, dy: number): void {
    this.controls.moveCursor(this, dx, dy);
  }

  updateInspectedFromCursor(): void {
    this.controls.updateInspectedFromCursor(this);
  }

  inspectTile(x: number, y: number): void {
    this.controls.inspectTile(this, x, y);
  }

  closestZapTarget(): Entity | undefined {
    return this.controls.closestZapTarget(this);
  }

  beginThrow(item: Entity, zap = false): void {
    this.controls.beginThrow(this, item, zap);
  }

  cancelThrow(): void {
    this.controls.cancelThrow(this);
  }

  throwAtCursor(): void {
    this.controls.throwAtCursor(this);
  }

  // Resolve a throw at a tile (reached from a pointer tap or the cursor).
  throwAt(tx: number, ty: number): void {
    const context = this.context;
    const item = context.throwItem;
    if (!item || !this.canAct()) return;
    // Target selection may outlive an inventory change. Never throw a stale
    // reference (or an item that became cursed while equipped).
    if (!this.getAllItems().includes(item) ||
        (!this.zapping && item.cursed && this.slotOf(item))) {
      this.cancelThrow();
      return;
    }
    if (this.x === undefined || this.y === undefined) {
      this.cancelThrow();
      return;
    }

    const level = dungeon.getCurrentLevel();
    const inBounds =
      ty >= 0 && tx >= 0 && ty < level.length && tx < level[0].length;
    const distance = Math.max(Math.abs(tx - this.x), Math.abs(ty - this.y));
    const isWall = inBounds && level[ty][tx] === 1;

    // Wands fire past the edge of sight: darkness, fog and an unlit room never
    // gate a zap. The bolt only needs a wall/door-free straight path to its
    // destination, where the first actor intercepts it.
    //
    // Ordinary thrown objects are physical too. They keep flying past the edge
    // of sight until they bump into solid terrain, landing in the last free
    // cell before a wall or disguised door (or on a closed door, which they
    // knock open). Darkness, fog and tall grass never stop a thrown object.
    const terrain = terrainFor(this.context);
    let blocked: boolean;
    if (this.zapping) {
      blocked = !inBounds || isWall || !hasClearProjectilePath(level, this.x, this.y, tx, ty, terrain);
    } else if (!inBounds) {
      blocked = true;
    } else {
      [tx, ty] = projectileLandingTile(level, this.x, this.y, tx, ty, terrain);
      blocked = false;
    }

    // Thrown items have no distance cap; only wands keep their own range
    // (which is already unlimited for every wand currently in the game).
    const outOfRange = this.zapping && item instanceof Wand && distance > item.range();
    if (blocked || outOfRange) {
      dungeon.log(context, this.zapping ? "You can't zap there." : "You can't throw there.");
      this.cancelThrow();
      return;
    }

    const intercepted = dungeon.firstActorInPath(context, this, tx, ty);
    if (intercepted) {
      tx = intercepted.x!;
      ty = intercepted.y!;
    }
    const gateGlyphState = terrain.getTileState?.(tx, ty);
    const isGateGlyph = gateGlyphState?.feature === 'glyph' && gateGlyphState.glyphKind === 'gate';
    const isStatueGlyph = gateGlyphState?.feature === 'glyph' && gateGlyphState.glyphKind === 'statue';

    if (this.zapping && item instanceof Wand) {
      if (!this.getAllItems().includes(item) || item.charges <= 0) {
        this.cancelThrow();
        return;
      }
      const enemy = intercepted ?? dungeon.entityAtTile(context, tx, ty);
      const damage = Math.round(item.damage() * (enemy ? item.wandDamageMultiplier(enemy) : 1));
      // A cursed wand may redirect its own magic onto the caster. The charge
      // is already spent by `damage()`; only the effect flips onto the hero.
      if (dungeon.procWandCurse(context, this, item)) {
        context.throwMode = false;
        context.throwItem = undefined;
        this.zapping = false;
        this.spendTurn("use");
        return;
      }
      // Resolve the hit when the bolt head reaches the target, not the frame
      // the zap is fired: otherwise a killed monster disappears before the
      // projectile animation arrives. The hero stays `moving` until then so
      // the turn scheduler waits for the projectile, exactly like a thrown item.
      const applyImpact = () => {
        if (enemy && isHostile(enemy)) {
          // The bolt has landed. Release its movement lock before recoil.
          this.moving = false;
          if (item.applySpecialImpact(this, enemy)) return;
          const result = resolveAttack(context, this, enemy, {
            baseDamage: damage, damageType: item.damageType,
            isRanged: true, onHitEffects: item.wandEffects()
          });
          applyAttackResult(context, this, enemy, result, {
            applyEffect: (target, effect) => applyEffect(target, effect),
            removeEffect: (target, id) => removeEffect(target, id),
            removeEntity: (ctx, target) => removeEntity(ctx, target),
            notifyVictim: false, applyZeroDamage: true,
            onShock: item.arcsToAdjacent()
              ? (target, damage) => dungeon.conductShockAdjacent(context, target, damage)
              : undefined,
            onHit: () => {
              if (result.fireHealing !== undefined) {
                showFireAbsorption(enemy, result.fireHealing);
                return;
              }
              // Wand hits show damage next to the monster like a melee blow.
              if (result.damage > 0) spawnEntityFloatingText(enemy, `-${result.damage}`);
              announceHit(context, enemy,
                `${item.displayName}: ${result.surprise ? "surprise, " : ""}${result.crit ? "critical, " : ""}${result.damage} damage.`,
                result.damage > 0);
            },
            afterEffects: () => {
              if (isEnemyVisible(context, enemy)) dungeon.applyHitEffects(context, enemy, result.surprise, result.damage > 0, result.crit);
            }
          });
        } else if (isGateGlyph && gateZapRaises(item.damageType, damage)) {
          // A counting fire hit raises the portcullis one step and resets its
          // sinking clock. Short or wrong-element hits change nothing here;
          // the sinking itself is handled by the scene's factory tick.
          const tiles = terrainFor(context);
          let height = 0;
          const gateTiles: Array<{ x: number; y: number }> = [];
          tiles.forEachFeature((x, y, state) => {
            if (state.feature === 'gate') {
              height = Math.max(height, state.gateHeight ?? 0);
              gateTiles.push({ x, y });
            }
          });
          const raised = Math.min(GATE_MAX_HEIGHT, height + 1);
          for (const tile of gateTiles) {
            tiles.setFeature(tile.x, tile.y, 'gate', { gateHeight: raised });
          }
          tiles.setFeature(tx, ty, 'glyph', {
            glyphKind: 'gate',
            nextDecayAt: raised >= GATE_MAX_HEIGHT
              ? undefined
              : nextGateDecayAfterHit(context.simulationTime ?? 0)
          });
          if (raised >= GATE_MAX_HEIGHT) {
            for (const tile of gateTiles) {
              dungeon.getPathGrid?.()?.setWalkableAt(tile.x, tile.y, true);
            }
            // A fully open gate ends distiller production for good.
            tiles.forEachFeature((x, y, state) => {
              if (state.feature === 'distillerTray') tiles.setFeature(x, y, 'distillerTray', {});
            });
          }
          if (raised >= GATE_MAX_HEIGHT) {
            sfx.gateLock();
            sfx.steamSigh();
          } else {
            sfx.gateRise(height);
          }
          context.onGateImpact?.(tx, ty, raised >= GATE_MAX_HEIGHT ? 'lock' : 'rise');
          dungeon.onTerrainChanged?.();
        } else if (isGateGlyph) {
          // No words for a short or wrong-element hit: a dull thud for weak
          // fire, a metallic ping for the wrong element. The sinking itself
          // sounds when the scene's decay tick drops the gate.
          if (item.damageType === 'fire') {
            sfx.gateThud();
            context.onGateImpact?.(tx, ty, 'short');
          } else {
            sfx.gatePing();
          }
        } else if (isStatueGlyph) {
          // Any firebolt hit wakes Dwij once he has spoken; before that the
          // stone only dulls the bolt. Damage dealt is irrelevant here.
          const tiles = terrainFor(context);
          let statueTile: { x: number; y: number; state: number } | undefined;
          tiles.forEachFeature((x, y, state) => {
            if (state.feature === 'statue') statueTile = { x, y, state: state.statueState ?? 0 };
          });
          if (statueTile && item.damageType === 'fire') {
            if (statueTile.state === 2) {
              tiles.setFeature(statueTile.x, statueTile.y, 'statue', { statueState: 3 });
              sfx.wakeStone();
              context.onGateImpact?.(tx, ty, 'wake');
              dungeon.onTerrainChanged?.();
            } else if (statueTile.state === 0 || statueTile.state === 1) {
              sfx.glyphSizzle();
              dungeon.log(context, 'The stone eyes are dull…');
            }
          }
        }
        this.moving = false;
      };

      context.throwMode = false;
      context.throwItem = undefined;
      this.zapping = false;
      this.spendTurn("use");

      // Launch sound belongs to the caster, even when the target is unseen.
      switch (item.damageType) {
        case 'shock': context.onSound?.('lightning'); break;
        case 'fire': context.onSound?.('firebolt'); break;
        case 'ice': context.onSound?.('frost'); break;
        case 'magic': context.onSound?.('blast'); break;
      }
      if (context.onWandZap) {
        this.moving = true;
        context.onWandZap({ fromX: this.x, fromY: this.y, toX: tx, toY: ty, damageType: item.damageType }, applyImpact);
      } else {
        // Headless/tests without a renderer have no bolt to wait for.
        applyImpact();
      }
      return;
    }

    const scene = context.scene;
    const map = context.map;
    if (!scene || !map) {
      this.cancelThrow();
      return;
    }

    // Split a single projectile from a stack without reusing the inventory
    // entity. Preserve upgrades/identification, but never share sprites/UI.
    const thrown: Entity = item.count > 1
      ? splitStackItem(item)
      : item;
    this.removeItem(item);
    if (!context.entities.includes(thrown)) context.entities.push(thrown);

    this.spendTurn("throw");
    this.moving = true;
    const projectile = scene.add
      .sprite(map.tileToWorldX(this.x)!, map.tileToWorldY(this.y)!, item.spriteTextureKey, item.spriteFrame)
      .setOrigin(0)
      .setDepth(250);
    const density = itemTextureDensity(item.spriteTextureKey);
    projectile.scale = 1 / density;
    if (item.tint) projectile.tint = item.tint;

    const targetX = map.tileToWorldX(tx)!;
    const targetY = map.tileToWorldY(ty)!;
    const landsInChasm = terrainFor(this.context).getFeature(tx, ty) === "chasm";

    const finishThrow = () => {
      projectile.destroy();
      this.resolveThrowLanding(thrown, tx, ty);
      this.moving = false;
    };

    if (landsInChasm) {
      // Fly to the chasm rim, then fall in: the item shrinks and fades into
      // the dark as it drops out of sight.
      scene.tweens.add({
        targets: projectile,
        x: targetX,
        y: targetY,
        duration: 130,
        ease: "Power2",
        onComplete: () => {
          scene.tweens.add({
            targets: projectile,
            y: targetY + 6,
            alpha: 0,
            scaleX: 0.2 / density,
            scaleY: 0.2 / density,
            duration: 160,
            ease: "Sine.easeIn",
            onComplete: finishThrow
          });
        }
      });
    } else {
      scene.tweens.add({
        targets: projectile,
        x: targetX,
        y: targetY,
        duration: 140,
        ease: "Power2",
        onComplete: finishThrow
      });
    }

    context.throwMode = false;
    context.throwItem = undefined;
  }

  // A landed object presses whatever trap it lands on, on that exact tile.
  // Test doubles may expose only the older arrow/fire probes, hence the
  // fallback. The flight direction travels along for geyser traps.
  private triggerTrapOnLanding(tx: number, ty: number, dirX = 0, dirY = 0): void {
    const context = this.context;
    if (typeof dungeon.triggerTrapOnLanding === "function") {
      dungeon.triggerTrapOnLanding(context, tx, ty, dirX, dirY);
      return;
    }
    dungeon.triggerArrowTrap(context, tx, ty);
    dungeon.triggerFireTrap?.(context, tx, ty);
  }

  private resolveThrowLanding(item: Entity, tx: number, ty: number): void {
    const context = this.context;
    // Captured before any landing hook moves the hero: a geyser on the
    // landing tile pushes its occupant along the object's flight direction.
    const dirX = Math.sign(tx - (this.x ?? tx));
    const dirY = Math.sign(ty - (this.y ?? ty));
    const potion = item.consumable && (item.textureKey?.startsWith('potion-') || /potion/i.test(item.name));
    // Stones such as Blink resolve themselves at the destination and never
    // rest on the floor. Their landing magic runs first, even on a closed
    // door: the stone lands on the door tile, so Blink carries the hero
    // there (opening it) instead of merely knocking it open. A hook that
    // declines (a Stone of Swap miss) falls through to the door handling.
    if (item.onThrownLand?.(tx, ty)) {
      removeEntity(context, item);
      this.triggerTrapOnLanding(tx, ty, dirX, dirY);
      return;
    }
    // Objects open ordinary doors and stop there.
    if (!potion && terrainFor(context).getDoorState?.(tx, ty) === 'closed' && dungeon.openDoor(tx, ty)) {
      dungeon.log(context, `${item.displayName} knocks the door open.`);
      this.placeItemOnGround(item, tx, ty, true);
      this.triggerTrapOnLanding(tx, ty, dirX, dirY);
      return;
    }
    // Loot can share an actor's tile; entity array order must not hide the
    // living target from the impact handler. Any cell inside a wide body is a
    // hit, not only the anchor cell.
    const target = context.entities.find(entity =>
      isHostile(entity) && entity.healthPoints > 0 &&
      entity.x !== undefined && entity.y !== undefined &&
      footprintContains(actorFootprint(entity), entity.x, entity.y, tx, ty)
    );

    if (target) {
      // Only potions shatter. Consumable scrolls, antidotes and stones are
      // still physical objects. A declined Swap already logged its fizzle.
      if (!potion) {
        if (item.landsOnGroundWhenThrown) target.onAttacked?.(this);
        else this.applyThrownItemToEnemy(item, target);
        this.placeItemOnGround(item, tx, ty, true);
        this.triggerTrapOnLanding(tx, ty, dirX, dirY);
        return;
      }
      this.shatterPotion(item, tx, ty, target);
      return;
    }

    // Items that land in a chasm drop through to the floor below. Checked
    // before the terrain potions so a flask can't splash the void from the rim.
    if (terrainFor(this.context).getFeature(tx, ty) === "chasm") {
      context.onSound?.('itemFall', { x: tx, y: ty });
      const landsBelow = stashChasmFallen(context, item);
      removeEntity(context, item);
      dungeon.log(context, landsBelow
        ? `${item.displayName} falls into the chasm and drops toward the floor below.`
        : `${item.displayName} falls into the chasm and is lost.`);
      return;
    }

    if (potion) {
      this.shatterPotion(item, tx, ty);
      return;
    }
    this.placeItemOnGround(item, tx, ty);
    this.triggerTrapOnLanding(tx, ty, dirX, dirY);
  }

  private shatterPotion(item: Entity, x: number, y: number, target?: Entity): void {
    const context = this.context;
    const terrain = terrainFor(context);
    const level = context.currentLevel?.length ? context.currentLevel : (dungeon.getCurrentLevel?.() ?? []);
    const { origin, cells } = potionSplashCells(level, terrain, x, y, this.x!, this.y!);
    context.onSound?.('shatter', origin);
    const fire = item.name === 'Potion of Liquid Flame';
    const frost = item.name === 'Potion of Frost';
    if (fire && !item.identified) identify(item);
    if (fire || frost) {
      // Damage can remove actors. Snapshot and affect each wide body only once.
      const victims = context.entities.filter(actor =>
        (actor.type === 'player' || actor.type === 'enemy') && actor.healthPoints > 0 &&
        actor.x !== undefined && actor.y !== undefined &&
        (actor === target || cells.some(cell => footprintContains(
          actorFootprint(actor), actor.x!, actor.y!, cell.x, cell.y))));
      for (const actor of victims) this.applyThrownPotion(item, actor, false, false);
      let changed = false;
      const burnedGrass: Array<{ x: number; y: number }> = [];
      for (const cell of cells) {
        const feature = terrain.getFeature(cell.x, cell.y);
        if (fire && feature === 'grass') {
          terrain.clearFeature(cell.x, cell.y);
          burnedGrass.push({ x: cell.x, y: cell.y });
          changed = true;
        } else if (frost && feature === 'water') {
          terrain.setFeature(cell.x, cell.y, 'ice', { iceFrozenAt: context.simulationTime ?? 0, iceMeltStage: 0 });
          changed = true;
        }
      }
      // Grass scorched by the splash seeds the usual tile-by-tile spread.
      if (burnedGrass.length) dungeon.scheduleGrassFireSpread?.(context, burnedGrass);
      if (changed) dungeon.onTerrainChanged?.();
      context.onPotionSplash?.({ cells, kind: fire ? 'fire' : 'frost' });
      if (fire) {
        const fusion = tryFuseWands(context, x, y);
        context.onLiquidFlameShatter?.({ x, y, fusion });
        if (!fusion) dungeon.log(context, `${item.displayName} shatters on the floor.`);
      } else {
        dungeon.log(context, `${item.displayName} shatters in a burst of frost.`);
      }
    } else if (item.name === 'Potion of Toxic Gas') {
      if (target && !target.poisonGasImmune) applyEffect(target, createPoisonedEffect(4));
      // The same expanding, dissipating cloud used by the Deadly Frog.
      context.onCreatePoisonGas?.(origin.x, origin.y);
      dungeon.log(context, `${item.displayName} shatters, releasing a cloud of poison gas.`);
    } else if (target) {
      this.applyThrownPotion(item, target);
    } else {
      dungeon.log(context, 'It splashes harmlessly.');
    }
    removeEntity(context, item);
    this.triggerTrapOnLanding(x, y, Math.sign(x - (this.x ?? x)), Math.sign(y - (this.y ?? y)));
  }

  // A thrown object is not a melee attack. Physical objects never damage the
  // target, so a thrown weapon cannot hurt a mimic or any other monster; the
  // target only notices the impact (which wakes a dormant mimic).
  private applyThrownItemToEnemy(item: Entity, enemy: Entity): void {
    const context = this.context;
    dungeon.log(
      context,
      `You throw ${item.displayName} at ${enemy.name} — it clatters to the ground.`
    );
    enemy.onAttacked?.(this);
  }

  private applyThrownPotion(
    item: Entity, enemy: Entity, affectTerrain = true, announce = true
  ): void {
    const context = this.context;
    if (announce) {
      dungeon.log(context, `You throw ${item.displayName} at ${enemy.name}.`);
    }

    const name = item.name.toLowerCase();
    if (name.includes("liquid flame")) {
      applyEffect(enemy, createBurningEffect(12));
    } else if (name.includes("toxic gas")) {
      if (!enemy.poisonGasImmune) applyEffect(enemy, createPoisonedEffect(4));
      if (enemy.x !== undefined && enemy.y !== undefined) context.onCreatePoisonGas?.(enemy.x, enemy.y);
    } else if (name.includes("frost")) {
      // Fire elementals are critically weak to cold: a frost potion deals
      // direct ice damage (respecting ice resistance/vulnerability) before
      // the usual frozen splash. Other targets are merely frozen. Either way
      // the splash chills, exactly like a frost trap or a frost wand.
      if (enemy.damageType === "fire") {
        const damage = Math.max(
          0,
          FROST_POTION_FIRE_DAMAGE - (enemy.resistance.ice ?? 0) + (enemy.vulnerability.ice ?? 0)
        );
        if (damage > 0) enemy.takeDamage(damage);
        announceHit(context, enemy,
          `The frost potion hits ${enemy.name} for ${damage} ice damage.`, damage > 0);
        if (enemy.healthPoints <= 0) {
          removeEntity(context, enemy);
        } else {
          applyEffect(enemy, createFrozenEffect(1), affectTerrain);
          applyEffect(enemy, createChilledEffect());
        }
      } else {
        applyEffect(enemy, createFrozenEffect(1), affectTerrain);
        applyEffect(enemy, createChilledEffect());
      }
    } else {
      dungeon.log(context, "It splashes harmlessly.");
    }
  }

  private placeItemOnGround(item: Entity, tx: number, ty: number, quiet = false): void {
    const context = this.context;
    const scene = context.scene;
    const map = context.map;
    if (!scene || !map) {
      removeEntity(context, item);
      return;
    }

    item.context = context;
    item.x = tx;
    item.y = ty;

    if (!context.entities.includes(item)) {
      context.entities.push(item);
    }

    placeFloorItem(item);

    if (!quiet) {
      dungeon.log(
        context,
        `You throw ${item.displayName} — it lands on the floor.`
      );
    }
  }

  processInput(key: string): void {
    this.controls.processInput(this, key);
  }

  stepManually(dx: number, dy: number): void {
    this.controls.stepManually(this, dx, dy);
  }

  isOver() {
    return !this.actionReady && !this.moving;
  }

  statsText(): string {
    return heroStatsText(this);
  }

  onDestroy() {
    this.context.scene?.events.emit("player-died");
  }

  // Shoe revival is intercepted in removeEntity before this runs, so reaching
  // here is a final death. Keep the body on the floor (darkened, slumped over
  // a blood pool) instead of the default fade, and keep this.sprite pointing
  // at it so the scene can centre the frozen death view on the corpse.
  playDeathAnimation(sprite: Phaser.GameObjects.Sprite): boolean {
    if (!sprite || typeof sprite.setTint !== 'function') return false;
    this.sprite = sprite;
    sprite.setVisible(true);
    sprite.setAlpha(0.92);
    sprite.clearTint?.();
    sprite.setTint(0x77675a);
    if (typeof sprite.setScale === 'function') {
      sprite.setScale(sprite.scaleX ?? 1, (sprite.scaleY ?? 1) * 0.55);
    }
    const add = sprite.scene?.add;
    if (add && typeof add.ellipse === 'function' &&
        this.x !== undefined && this.y !== undefined &&
        this.context.currentLevel?.[this.y]?.[this.x] === 0) {
      add.ellipse(sprite.x + 8, sprite.y + 13, 22, 9, 0x5f1220, 0.5)
        .setDepth(Math.max(0, (sprite.depth ?? 0) - 0.05));
    }
    return true;
  }

  tryRevive(): boolean {
    return tryReviveHero(this.context);
  }

  damage(): number {
    return 0;
  }

  equip(): void {
  }

  range(): number {
    return 0;
  }
}
