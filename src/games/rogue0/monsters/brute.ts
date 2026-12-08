import Monster from "./monster";
import { monsterStats, MONSTER_XP } from '../monsterBalance';
import type { GameContext } from "../context";
import BerserkPotion from "../items/berserkPotion";
import { applyEffect, createStrengthenedEffect } from "../effects";

export default class Brute extends Monster {
  private enraged = false;

  constructor(context: GameContext, x?: number, y?: number) {
    super(context, {
      name: "Brute",
      musicCue: 'brute',
      description: "A hulking brute. Slow, but hits very hard.",
      textureKey: 'brute',
      ...monsterStats('brute', context.floor),
      movementSpeed: 1,
      attackDelay: 1,
      visionRadius: 6,
      protection: 1,
      xp: MONSTER_XP.brute,
      range: 0,
      resistance: { physical: 2 },
      // 1-in-8 Berserk (halved from 1-in-4), matching its longer, stronger buff.
      loot: [false, false, false, false, false, false, false, BerserkPotion]
    }, x, y);
  }

  turn() {
    if (this.waitWhileSleeping()) return;
    if (!this.enraged && this.healthPoints < this.maxHealthPoints / 2) {
      this.enraged = true;
      applyEffect(this, createStrengthenedEffect());
    }
    super.turn();
  }
}
