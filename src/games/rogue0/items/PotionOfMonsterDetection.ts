import type { GameContext } from "../context";
import type { EntityType } from "../entity";
import { Entity, removeEntity } from "../entity";
import { applyEffect, createMindVisionEffect } from "../effects";
import { mindVisionSenses } from "../actorVisibility";
import dungeon from "../dungeon";

// A drunk flask opens Mind Vision for seventy-five turns: every living
// monster on the floor shows through walls and fog, with the 3x3 around it
// cleared, following the monster as it moves each turn. Spectral wraiths
// have no living mind to sense and never appear (see
// `hiddenFromMindVision` and actorVisibility's mindVisionRevealTiles).
export const MONSTER_DETECTION_POTION_DURATION = 75;

export default class PotionOfMonsterDetection extends Entity {
  type: EntityType = "item";
  tier = 1;
  equipSlot: "consumable" = "consumable";
  protected locallyIdentified = false;

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.textureKey = "potion-blue";
    this.name = "Potion of Monster Detection";
    this.description = "Shows living monsters on this floor through fog, clearing the 3x3 around each one as it moves, for 75 turns. Wraiths cannot be sensed.";
    this.consumable = true;

    this.init(context, x, y);
  }

  equip() {
    const player = this.context.player;
    if (!player) return;

    applyEffect(player, createMindVisionEffect(MONSTER_DETECTION_POTION_DURATION));
    dungeon.log(this.context, "You drink the potion and sense minds stirring in the dark.");
    // Name the sensed count so drinking always confirms the sense took hold,
    // even when every sensed monster is currently off-screen.
    const sensed = (this.context.entities ?? []).filter(entity => mindVisionSenses(entity)).length;
    dungeon.log(this.context, sensed === 0
      ? "You sense no living monsters on this floor."
      : `You sense ${sensed} living monster${sensed === 1 ? "" : "s"} on this floor.`);

    player.removeItem(this);
    removeEntity(this.context, this);
  }

  damage() {
    return 0;
  }

  turn() {
  }

  refresh() {
  }

  isOver() {
    return true;
  }

  attack(): number {
    return 0;
  }

  protection(): number {
    return 0;
  }

  range(): number {
    return 0;
  }

  onDestroy() {
  }
}
