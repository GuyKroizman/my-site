import type { GameContext } from "../context";
import type { EntityType } from "../entity";
import { Entity, removeEntity } from "../entity";
import dungeon from "../dungeon";

export default class ScrollOfTeleport extends Entity {
  textureKey = "scroll";
  type: EntityType = "item";
  tier = 1;
  equipSlot: "consumable" = "consumable";
  protected locallyIdentified = false;

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.name = "Scroll of Teleport";
    this.description = "Teleports you to a random walkable tile.";
    this.consumable = true;

    this.init(context, x, y);
  }

  equip() {
    const player = this.context.player;
    if (!player) return;

    const dest = player.x === undefined || player.y === undefined ? null
      : dungeon.randomWalkableTile(this.context, player.x, player.y, { avoidExit: true });
    if (!dest) {
      dungeon.log(this.context, "The scroll fizzles — nowhere to teleport to.");
    } else {
      this.context.onSound?.('teleport');
      player.x = dest.x;
      player.y = dest.y;
      if (player.sprite && this.context.map) {
        player.sprite.setPosition(
          this.context.map.tileToWorldX(dest.x)!,
          this.context.map.tileToWorldY(dest.y)!
        );
      }
      dungeon.log(this.context, "You are teleported elsewhere.");
    }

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
