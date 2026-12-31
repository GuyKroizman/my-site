import type Phaser from "phaser";
import Monster from "./monster";
import { playSkeletonDeath } from "./skeletonDeathVisuals";
import type { GameContext } from "../context";
import BerserkPotion from "../items/berserkPotion";

export default class Skeleton extends Monster {
  get poisonGasImmune(): boolean { return true; }

  // Brittle bones: a wall slam deals double damage to a skeleton.
  get wallSlamDamageMultiplier(): number { return 2; }

  playDeathAnimation(sprite: Phaser.GameObjects.Sprite): boolean {
    return playSkeletonDeath(this.context, sprite);
  }

  constructor(context: GameContext, x?: number, y?: number) {
    super(context, {
      name: "Skeleton",
      description: "A brittle skeleton animated by dark magic. It has no lungs, so poison gas cannot harm it.",
      textureKey: 'skeleton',
      musicCue: 'skeleton',
      deathSfxKey: 'skeleton-death',
      healthPoints: 8,
      movementSpeed: 1,
      attackDelay: 1,
      visionRadius: 7,
      attackDamage: 2,
      protection: 0,
      xp: 2,
      range: 0,
      // No gems: skeletons are the most common enemy, so their loot is
      // potions only. Gems come from rare treasures (see scene0/chest/mimic).
      // Berserk is a 1-in-12 roll (halved from 1-in-6): it is a stronger,
      // longer buff now, so it should turn up less often.
      loot: [false, false, false, false, false, false, false, false, false, false, false, BerserkPotion]
    }, x, y);
  }
}
