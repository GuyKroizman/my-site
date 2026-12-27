// TypeScript errors after site migration - ignoring for game functionality
import type { GameContext } from "../context";
import type { EntityType } from "../entity";
import { Entity, removeEntity } from "../entity";
import dungeon from "../dungeon";

export default class Antidote extends Entity {
  type: EntityType = "item";
  tier = 1;
  textureKey = "antidote";
  equipSlot: "consumable" = "consumable";

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.name = "Antidote";
    this.description = "A special antidote for your affliction. It does not cure the evil affliction — nothing does — but it restores your suppression, holding the affliction in check for a while.";
    this.consumable = true;
    this.identified = true;

    this.init(context, x, y);
  }

  get displayName(): string {
    return this.identified ? this.name : "?antidote";
  }

  equip() {
    if (!this.context.player) {
      return;
    }

    this.context.player.restoreSuppression(this.context.player.maxSuppression);
    dungeon.log(this.context, `You drink the ${this.name}. The evil recedes… for now.`);
    this.context.player.removeItem(this);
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
