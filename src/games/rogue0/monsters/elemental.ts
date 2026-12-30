import Monster from "./monster";
import { monsterStats, MONSTER_XP } from '../monsterBalance';
import { LIGHTNING_ELEMENTAL_TEXTURE, generateLightningElementalTexture } from "./lightningElementalTexture";
import { FIRE_ELEMENTAL_TEXTURE, generateFireElementalTexture } from "./fireElementalTexture";
import { ICE_ELEMENTAL_TEXTURE, generateIceElementalTexture } from "./iceElementalTexture";
import type { GameContext } from "../context";
import {
  createBurningEffect,
  createFrozenEffect,
  createWeakenedEffect
} from "../effects";

export class FireElemental extends Monster {
  constructor(context: GameContext, x?: number, y?: number) {
    if (context.scene) generateFireElementalTexture(context.scene);
    super(context, {
      name: "Fire Elemental",
      musicCue: 'fireElemental',
      description: "A living flame that burns whatever it touches. Fire heals it, but ice deals extra damage.",
      textureKey: FIRE_ELEMENTAL_TEXTURE,
      ...monsterStats('elemental', context.floor),
      movementSpeed: 1,
      attackDelay: 1,
      visionRadius: 7,
      protection: 0,
      xp: MONSTER_XP.elemental,
      range: 0,
      vulnerability: { ice: 1 }
    }, x, y);

    this.damageType = "fire";
  }

  fireHealing(amount: number): number {
    if (this.healthPoints <= 0) return 0;
    return Math.max(0, Math.min(amount, this.maxHealthPoints - this.healthPoints));
  }

  onHitEffects() {
    return [createBurningEffect(9)];
  }
}

export class IceElemental extends Monster {
  constructor(context: GameContext, x?: number, y?: number) {
    if (context.scene) generateIceElementalTexture(context.scene);
    super(context, {
      name: "Ice Elemental",
      musicCue: 'iceElemental',
      description: "A frozen horror whose touch locks victims in place.",
      textureKey: ICE_ELEMENTAL_TEXTURE,
      ...monsterStats('elemental', context.floor),
      movementSpeed: 1,
      attackDelay: 1,
      visionRadius: 7,
      protection: 0,
      xp: MONSTER_XP.elemental,
      range: 0,
      resistance: { ice: 2 },
      vulnerability: { fire: 1 }
    }, x, y);

    this.damageType = "ice";
  }

  onHitEffects() {
    return [createFrozenEffect(1)];
  }
}

export class ShockElemental extends Monster {
  constructor(context: GameContext, x?: number, y?: number) {
    if (context.scene) generateLightningElementalTexture(context.scene);
    super(context, {
      name: "Lightning Elemental",
      musicCue: 'lightningElemental',
      description: "A living bolt of electricity whose crackling touch leaves victims weakened.",
      textureKey: LIGHTNING_ELEMENTAL_TEXTURE,
      ...monsterStats('elemental', context.floor),
      movementSpeed: 1,
      attackDelay: 1,
      visionRadius: 7,
      protection: 0,
      xp: MONSTER_XP.elemental,
      range: 0,
      resistance: { shock: 2 }
    }, x, y);

    this.damageType = "shock";
  }

  onHitEffects() {
    return [createWeakenedEffect(3)];
  }
}

export default FireElemental;
