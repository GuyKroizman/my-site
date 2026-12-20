import type { GameContext } from "../context";
import type { EntityType } from "../entity";
import { Entity, removeEntity } from "../entity";
import dungeon from "../dungeon";

export default class ScrollOfMapping extends Entity {
  textureKey = "scroll";
  type: EntityType = "item";
  tier = 1;
  equipSlot: "consumable" = "consumable";
  protected locallyIdentified = false;

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.name = "Scroll of Mapping";
    this.description = "Reveals the layout of the current floor, including hidden walls: secret doors appear as closed doors. Hidden traps stay hidden.";
    this.consumable = true;
    this.init(context, x, y);
  }

  equip() {
    const player = this.context.player;
    if (!player) return;

    if (!this.context.currentLevel && !dungeon.getCurrentLevel()?.length) {
      dungeon.log(this.context, "The scroll fizzles.");
    } else {
      const secrets = dungeon.revealSecretDoors(this.context);
      this.context.onRevealFloorLayout?.();
      dungeon.log(this.context, secrets > 0
        ? `The scroll reveals this floor and ${secrets === 1 ? "a hidden wall" : `${secrets} hidden walls`} — secret doors stand revealed as closed doors.`
        : "The scroll reveals the layout of this floor.");
    }

    const lastScroll = this.count === 1;
    player.removeItem(this);
    if (lastScroll) removeEntity(this.context, this);
  }

  damage() { return 0; }
  turn() {}
  refresh() {}
  isOver() { return true; }
  attack(): number { return 0; }
  protection(): number { return 0; }
  range(): number { return 0; }
  onDestroy() {}
}
