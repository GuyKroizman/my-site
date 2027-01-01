import Monster from "./monster";
import type { GameContext } from "../context";
import { enemyCanSeePlayer, wanderStep } from "../ai";
import { fleeStep, hasEffect } from "../effects";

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

  turn() {
    const moved = !hasEffect(this, "rooted") &&
      (enemyCanSeePlayer(this) ? fleeStep(this, this.context) : wanderStep(this));
    this.spendTime(moved ? "move" : "wait");
  }
}
