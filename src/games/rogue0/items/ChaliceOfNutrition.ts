import type { GameContext } from "../context";
import type { EntityType } from "../entity";
import { Entity } from "../entity";
import type { StatusEffect } from "../effects";
import { applyEffect, removeEffect } from "../effects";
import dungeon from "../dungeon";

const KILLS_PER_LEVEL = 5;
export const CHALICE_NUTRITION_MAX_LEVEL = 10;

// Hunger lives on the hero, not on Entity: the nourishment pulse feeds the
// carrier and the cursed pulse drains the same meter.
type HungryEntity = Entity & {
  hunger?: number;
  maxHunger?: number;
  restoreHunger?: (amount: number) => void;
};

export default class ChaliceOfNutrition extends Entity {
  name: string = "Chalice of Nutrition";
  description: string =
    "Slowly nourishes you while equipped, growing stronger as you defeat monsters.";
  type: EntityType = "item";
  textureKey = "chalice-of-nutrition";
  level = 1;
  maxLevel = CHALICE_NUTRITION_MAX_LEVEL;
  tier = 1;
  equipSlot: "artifact" = "artifact";
  protected locallyIdentified = false;

  private killProgress = 0;
  private feedingTurns = 0;
  private drainingTurns = 0;

  get unidentifiedTextureKey(): string {
    return this.spriteTextureKey;
  }

  // Hunger drains 1 food every 4 turns, so even at level 10 (+1 food every
  // 6 turns) food still runs out slowly — about three times slower than
  // without the chalice, never forever.
  get feedingInterval(): number {
    return 16 - Math.max(1, Math.min(this.level, this.maxLevel));
  }

  get killsToNextLevel(): number {
    return KILLS_PER_LEVEL * this.level;
  }

  onMonsterKilled(): void {
    if (this.context.player?.artifact !== this || this.level >= this.maxLevel) return;
    this.killProgress += 1;
    if (this.killProgress >= this.killsToNextLevel) {
      this.killProgress = 0;
      this.level += 1;
      dungeon.log(this.context, this.identified
        ? `${this.name} grows stronger (level ${this.level}).`
        : 'The artifact pulses with power.');
    }
  }

  get baseDescription(): string {
    return this.cursed
      ? "Slowly drains food while equipped."
      : "Slowly nourishes you while equipped.";
  }

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.init(context, x, y);
  }

  equip() {
    const player = this.context.player;
    if (player) {
      applyEffect(player, this.cursed ? this.drainEffect() : this.nourishEffect());
    }
  }

  unequip() {
    const player = this.context.player;
    if (player) {
      removeEffect(player, "chalice-nourishment");
      // Legacy id from Chalice of Blood saves; restored effects are migrated
      // to the new id, but remove it too so no stale pulse survives.
      removeEffect(player, "chalice-regeneration");
      removeEffect(player, "chalice-drain");
    }
  }

  // Lifting the curse while the chalice is equipped swaps the active drain back
  // to its normal nourishment pulse.
  onUncursed(): void {
    if (this.context.player?.artifact !== this) return;
    removeEffect(this.context.player, "chalice-drain");
    removeEffect(this.context.player, "chalice-regeneration");
    applyEffect(this.context.player, this.nourishEffect());
  }

  // Rebuilt on browser resume so the tick callback targets the restored artifact.
  nourishEffect(): StatusEffect {
    return {
      id: "chalice-nourishment",
      name: "Nourishment",
      duration: Number.POSITIVE_INFINITY,
      manualExpiry: true,
      tick: (entity) => {
        const hero = entity as HungryEntity;
        if (typeof hero.hunger !== "number") return;
        const maxHunger = typeof hero.maxHunger === "number" ? hero.maxHunger : 100;
        // Do not bank food at full hunger or accelerate it by re-equipping.
        if (hero.hunger >= maxHunger) {
          this.feedingTurns = 0;
          return;
        }
        this.feedingTurns = (this.feedingTurns ?? 0) + 1;
        if (this.feedingTurns < this.feedingInterval) return;
        this.feedingTurns = 0;

        if (typeof hero.restoreHunger === "function") {
          hero.restoreHunger(1);
        } else {
          hero.hunger = Math.min(maxHunger, hero.hunger + 1);
        }
        // Routine feeding is reflected in the food display.
      }
    };
  }

  // Cursed chalices invert their pulse: instead of nourishing, they drain food.
  drainEffect(): StatusEffect {
    return {
      id: "chalice-drain",
      name: "Hunger Drain",
      duration: Number.POSITIVE_INFINITY,
      manualExpiry: true,
      tick: (entity) => {
        const hero = entity as HungryEntity;
        if (typeof hero.hunger !== "number") return;
        this.drainingTurns = (this.drainingTurns ?? 0) + 1;
        if (this.drainingTurns < this.feedingInterval) return;
        this.drainingTurns = 0;
        hero.hunger = Math.max(0, hero.hunger - 1);
      }
    };
  }

  attack() {
    return 0;
  }

  damage() {
    return 0;
  }

  protection() {
    return 0;
  }

  range() {
    return 0;
  }

  turn() {
  }

  refresh() {
    if (this.context?.player?.artifact === this) this.learnEquipmentFromUse?.();
  }

  isOver() {
    return true;
  }

  onDestroy() {
  }
}
