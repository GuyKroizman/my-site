// TypeScript errors after site migration - ignoring for game functionality
import BasicHero from "./basicHero";
import type { GameContext } from "../context";
import scrollofFireball from "../items/scrolloffireball";
import scrollofLightning from "../items/scrolloflightning";
import PotionOfHealing from "../items/PotionOfHealing";

export default class Wizard extends BasicHero {
  constructor(context : GameContext, x: number, y: number) {
    super(context);

    this.name = "Wizard";
    this.talentClass = "Wizard";
    this.description =
      "A volatile spellcaster. Passive (Elemental Mastery): +1 damage with fire/shock/magic attacks.";
    this.healthPoints = 20;
    this.maxHealthPoints = 20;

    const fireball = new scrollofFireball(context);
    const lightning = new scrollofLightning(context);
    this.addItem(fireball);
    this.addItem(lightning);
    this.addItem(new PotionOfHealing(context));

    this.vulnerability = { physical: 1 };

    this.init(context, x, y);
  }

  // Passive: Elemental Mastery — +1 damage with fire/shock/magic attacks.
  attack() {
    let total = super.attack();
    const type = this.currentWeapon()?.damageType;
    if (type === "fire" || type === "shock" || type === "magic") {
      total += 1;
    }
    return total;
  }
}
