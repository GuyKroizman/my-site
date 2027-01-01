import type { GameContext } from "../context";
import type { EntityType } from "../entity";
import { Entity, removeEntity } from "../entity";
import { applyEffect, createTerrifiedEffect } from "../effects";
import dungeon from "../dungeon";
import { bodyDistance } from "../actorBodies.ts";

const RADIUS = 15;
const DURATION = 12;
const DESCRIPTION = `Frightens all susceptible monsters within ${RADIUS} tiles for ${DURATION} turns, even through walls.`;

export default class ScrollOfTerror extends Entity {
  textureKey = "scroll";
  type: EntityType = "item";
  tier = 1;
  equipSlot: "consumable" = "consumable";
  protected locallyIdentified = false;

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.name = "Scroll of Terror";
    this.description = DESCRIPTION;
    this.consumable = true;

    this.init(context, x, y);
  }

  // Older saves carry the original single-target description.
  get baseDescription() { return DESCRIPTION; }

  equip() {
    const player = this.context.player;
    if (!player) return;

    let visibleTarget = false;
    for (const target of this.context.entities) {
      if (target.type !== "enemy" || target.isDecoy || target.healthPoints <= 0 ||
          bodyDistance(player, target) > RADIUS) continue;

      const visible = this.context.visibleTiles.has(`${target.x},${target.y}`);
      if (visible) visibleTarget = true;
      if (target.terrorImmune) {
        if (visible) dungeon.log(this.context, `${target.name} is immune to terror!`);
        continue;
      }

      // Sleeping monsters and disguised mimics should flee on their next action.
      if ("wakeUp" in target && typeof target.wakeUp === "function") target.wakeUp();
      if (target.isDormantMimic) target.onAttacked(player);
      applyEffect(target, createTerrifiedEffect(DURATION));
      if (visible) dungeon.log(this.context, `${target.name} is struck with terror!`);
    }
    if (!visibleTarget) dungeon.log(this.context, "A wave of terror spreads into the darkness.");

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
