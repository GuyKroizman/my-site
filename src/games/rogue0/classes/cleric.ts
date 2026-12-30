// TypeScript errors after site migration - ignoring for game functionality
import BasicHero from "./basicHero";
import type { GameContext } from "../context";

export default class Cleric extends BasicHero {

  constructor(context : GameContext, x: number, y: number) {
    super(context)

    this.name = "Cleric"
    this.talentClass = "Cleric"
    this.description =
      "A holy healer. Passive (Divine Mending): heal 1 HP each turn unless the evil affliction is Critical."
    this.healthPoints = 40
    this.maxHealthPoints = 40

    this.resistance = { magic: 1 };

    this.init(context, x, y)
  }

  // Passive: Divine Mending — 1 HP each turn (+1 per talent rank via regen),
  // paid inside the base upkeep settlement. Silent, like other passive healing.
  protected passiveRegenPerTick(): number {
    return this.suppression > 0 ? 1 : 0;
  }
}
