import Wand from "./wand";
import type { GameContext } from "../context";
import { createWeakenedEffect } from "../effects";
import { SHOCKBOLT_TEXTURE } from '../projectileTextures';

export default class WandOfLightning extends Wand {
  constructor(context: GameContext, x?: number, y?: number) {
    super(
      context,
      {
        name: "Wand of Lightning",
        description: "Unleashes a crackling bolt of lightning that leaps between nearby foes.",
        attackTile: 1,
        projectileTexture: SHOCKBOLT_TEXTURE,
        damageType: "shock",
        charges: 3
      },
      x,
      y
    );
  }

  get damageBounds(): readonly [number, number] {
    return [2, 6];
  }

  wandEffect() {
    return createWeakenedEffect(3);
  }

  arcsToAdjacent(): boolean {
    return true;
  }
}
