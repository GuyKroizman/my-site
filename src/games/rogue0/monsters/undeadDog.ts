import { animateDog } from "../dogFetch";
import Monster from "./monster";
import type { GameContext } from "../context";
import { dogEscapeStep, enemyCanSeePlayer, wanderStep } from "../ai";
import { applyEffect, createTerrifiedEffect, hasEffect } from "../effects";

export default class UndeadDog extends Monster {
  friendly = true;

  constructor(context: GameContext, x?: number, y?: number) {
    super(context, {
      name: "Undead dog", textureKey: "undead-dog",
      description: "Pale ribs jut through its black hide. Blood drips from its jaws. Its red eyes follow you, but it backs away while you still breathe.",
      healthPoints: 8, movementSpeed: 3, attackDelay: 1, attackDamage: 0,
      protection: 0, range: 0, visionRadius: 9, initiallyAwake: true,
      poisonImmune: true, xp: 0, gold: 0, loot: []
    }, x, y);
  }

  init(context: GameContext, x?: number, y?: number) {
    super.init(context, x, y);
    if (this.sprite) animateDog(this.sprite);
  }

  turn() {
    if (this.moving) return;
    // Sight renews fear. Once out of sight, the normal status clock counts
    // down even if a door or wall now separates the dog from the hero.
    if (enemyCanSeePlayer(this)) applyEffect(this, createTerrifiedEffect());
    if (hasEffect(this, "rooted")) {
      this.spendTime("wait");
      return;
    }

    const oldX = this.x;
    const action = hasEffect(this, "terrified") ? dogEscapeStep(this)
      : wanderStep(this) ? "move" : null;
    if (oldX !== undefined && this.x !== undefined && this.x !== oldX) {
      this.sprite?.setFlipX(this.x < oldX);
    }
    this.spendTime(action ?? "wait");
  }
}
