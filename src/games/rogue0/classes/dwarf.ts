// TypeScript errors after site migration - ignoring for game functionality
import type { GameContext } from "../context";
import { TieredWeapon, TieredArmor } from "../items/tieredEquipment";
import BasicHero from "./basicHero";

export default class Dwarf extends BasicHero {
  constructor(context: GameContext, x: number, y: number) {
    super(context);

    this.name = "Dwarf";
    this.talentClass = "Dwarf";
    this.description =
      "A stout defender. Passive (Dwarven Armor): +1 armor and physical resistance.";
    this.healthPoints = 35;
    this.maxHealthPoints = 35;

    const weapon = new TieredWeapon(context, undefined, undefined, 1);
    const armor = new TieredArmor(context, undefined, undefined, 1);
    this.addItem(weapon);
    this.addItem(armor);
    this.equipItem(weapon);
    this.equipItem(armor);

    this.resistance = { physical: 1 };

    this.init(context, x, y);
  }

  // Passive: Dwarven Armor — +1 armor (stacks with the equipped armor).
  protection() {
    return super.protection() + 1;
  }
}
