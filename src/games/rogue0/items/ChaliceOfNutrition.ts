import type { GameContext } from "../context";
import type { EntityType } from "../entity";
import { Entity } from "../entity";
import type { StatusEffect } from "../effects";
import { applyEffect, removeEffect } from "../effects";
import dungeon from "../dungeon";

const KILLS_PER_LEVEL = 5;
export const CHALICE_NUTRITION_MAX_LEVEL = 10;

// Suppression lives on the hero, not on Entity: the suppression pulse slowly
// restores it and the cursed pulse lets the affliction gnaw at it faster.
type SuppressedEntity = Entity & {
  suppression?: number;
  maxSuppression?: number;
  restoreSuppression?: (amount: number) => void;
};

export default class ChaliceOfNutrition extends Entity {
  name: string = "Chalice of Suppression";
  description: string =
    "Slowly restores your suppression while equipped, growing stronger as you defeat monsters.";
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

  // Suppression falls 1 point every 4 turns, so even at level 10 (+1 suppression
  // every 6 turns) it still runs out slowly — about three times slower than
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
      ? "Slowly lets the evil affliction gnaw at your suppression while equipped."
      : "Slowly restores your suppression while equipped.";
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
      name: "Suppression",
      duration: Number.POSITIVE_INFINITY,
      manualExpiry: true,
      tick: (entity) => {
        const hero = entity as SuppressedEntity;
        if (typeof hero.suppression !== "number") return;
        const maxSuppression = typeof hero.maxSuppression === "number" ? hero.maxSuppression : 100;
        // Do not bank suppression at full or accelerate it by re-equipping.
        if (hero.suppression >= maxSuppression) {
          this.feedingTurns = 0;
          return;
        }
        this.feedingTurns = (this.feedingTurns ?? 0) + 1;
        if (this.feedingTurns < this.feedingInterval) return;
        this.feedingTurns = 0;

        if (typeof hero.restoreSuppression === "function") {
          hero.restoreSuppression(1);
        } else {
          hero.suppression = Math.min(maxSuppression, hero.suppression + 1);
        }
        // Routine restoration is reflected in the suppression display.
      }
    };
  }

  // Cursed chalices invert their pulse: instead of restoring suppression,
  // they let the affliction gnaw 1 point per interval.
  drainEffect(): StatusEffect {
    return {
      id: "chalice-drain",
      name: "Suppression Drain",
      duration: Number.POSITIVE_INFINITY,
      manualExpiry: true,
      tick: (entity) => {
        const hero = entity as SuppressedEntity;
        if (typeof hero.suppression !== "number") return;
        this.drainingTurns = (this.drainingTurns ?? 0) + 1;
        if (this.drainingTurns < this.feedingInterval) return;
        this.drainingTurns = 0;
        hero.suppression = Math.max(0, hero.suppression - 1);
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
