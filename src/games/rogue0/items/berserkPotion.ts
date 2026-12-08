// TypeScript errors after site migration - ignoring for game functionality
import { Entity } from "../entity";
import type { EntityType } from "../entity";
import type { GameContext } from "../context";
import dungeon from "../dungeon";
import { removeEntity } from "../entity";
import { applyEffect, createStrengthenedEffect, berserkDamageBonusForLevel, BERSERK_CRIT_BONUS } from "../effects";

// Longer than the old 10 turns: the potion is rarer now, so a flask should
// carry through a proper fight instead of expiring mid-swing.
export const BERSERK_POTION_DURATION = 25;

export default class BerserkPotion extends Entity {
  name: string = "Berserk Potion";
  description: string = "Feel as strong as a bear for 25 turns: bonus attack damage that grows with your level, and a higher critical chance.";
  moving: boolean = false;
  type: EntityType = "item";
  textureKey = "potion-purple";
  tier = 1;
  equipSlot: "consumable" = "consumable";

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.consumable = true;
    this.init(context, x, y);
  }

  equip() {
    const player = this.context.player;
    if (!player) {
      return;
    }
    const damageBonus = berserkDamageBonusForLevel(player.level);
    dungeon.log(this.context, `You drink the potion and feel as strong as a bear! (+${damageBonus} damage)`);
    applyEffect(player, createStrengthenedEffect(BERSERK_POTION_DURATION, damageBonus, BERSERK_CRIT_BONUS));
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
