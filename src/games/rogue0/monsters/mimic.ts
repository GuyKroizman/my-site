import Monster from "./monster";
import type { GameContext } from "../context";
import type { Entity } from '../entity';
import { CHEST_TEXTURE, MIMIC_TEXTURE } from '../chestTextures';
import PotionOfHealing from "../items/PotionOfHealing";
import BerserkPotion from "../items/berserkPotion";
// Kept only to recognise antidote-era saved tables in restoreLegacyLoot.
import Antidote from "../items/antidote";
import StoneOfInfusion from "../items/stoneOfInfusion";
import WandOfFirebolt from "../items/WandOfFirebolt";
import WandOfFrost from "../items/WandOfFrost";
import WandOfLightning from "../items/WandOfLightning";
import WandOfBlast from "../items/WandOfBlast";
import RingOfAccuracy from "../items/RingOfAccuracy";
import RingOfEvasion from "../items/RingOfEvasion";
import RingOfElements from "../items/RingOfElements";
import RingOfHaste from "../items/RingOfHaste";
import RingOfMight from "../items/RingOfMight";

// Mimics scale across the same five region bands as the real chests.
const tierForFloor = (floor: number | undefined): number =>
  Math.max(1, Math.min(5, Math.ceil((floor ?? 1) / 5)));

// The purse inside a real chest at this depth (see items/chest.ts).
const mimicPurse = (floor: number | undefined): number => 10 + tierForFloor(floor) * 5;

// Twenty slots, rolled uniformly. The nine empty slots pay the purse instead:
// guaranteedDrop makes the gold fallback unconditional, so no slot drops
// nothing. The last two slots are a nested group (see Monster.onDestroy): a
// wand or a ring, chosen by category first, then by kind within the category.
const mimicLoot = (): any[] => [
  false, false, false, false, false, false, false, false, false, // 45% purse
  PotionOfHealing, PotionOfHealing, PotionOfHealing, PotionOfHealing, // 20%
  BerserkPotion, BerserkPotion, BerserkPotion, BerserkPotion, // 20%
  StoneOfInfusion, // 5% enchantment stone
  [[WandOfFirebolt, WandOfFrost, WandOfLightning, WandOfBlast],
   [RingOfAccuracy, RingOfEvasion, RingOfElements, RingOfHaste, RingOfMight]], // 5% a wand or a ring
  [[WandOfFirebolt, WandOfFrost, WandOfLightning, WandOfBlast],
   [RingOfAccuracy, RingOfEvasion, RingOfElements, RingOfHaste, RingOfMight]], // 5% a wand or a ring
];

export default class Mimic extends Monster {
  private provoked = false;

  // A dormant mimic is drawn with the exact chest texture, so the disguise is
  // visual as well as behavioural. Provoking it swaps in the open-jawed art.
  get spriteTextureKey(): string {
    return this.provoked ? MIMIC_TEXTURE : CHEST_TEXTURE;
  }

  // Chest-shaped while disguised and a large creature once roused: either way
  // it stands above the grass it occupies and stays visible across a clearing.
  get visibleAboveGrass(): boolean { return true; }

  // Disguised as a chest until provoked. Navigation treats that disguise as a
  // chest-shaped obstacle and walks around it rather than waking the mimic.
  get isDormantMimic(): boolean {
    return !this.provoked;
  }

  // The fake chest always pays out: an empty item roll still drops its purse.
  get guaranteedDrop(): boolean {
    return true;
  }

  private provoke(): void {
    if (this.provoked) return;
    this.provoked = true;
    this.sprite?.setTexture(MIMIC_TEXTURE);
  }

  turn(): void {
    if (!this.provoked) {
      this.awareOfPlayer = false;
      this.spendTime('wait');
      return;
    }
    super.turn();
  }

  beckon(x: number, y: number): void {
    this.provoke();
    super.beckon(x, y);
  }

  onAttacked(attacker: Entity): void {
    this.provoke();
    this.wakeUp();
    if (attacker.x !== undefined && attacker.y !== undefined) {
      this.lastSeenX = attacker.x;
      this.lastSeenY = attacker.y;
    }
  }

  takeDamage(amount: number, interruptNavigation = true): void {
    super.takeDamage(amount, interruptNavigation);
    if (amount > 0) this.provoke();
  }

  // Saves from before the guaranteed payout stored the old no-item table
  // ([false, false]) and the default 3-gold purse; the first guaranteed
  // table then paid Antidotes. Upgrade either legacy table in place, priced
  // for the floor the mimic is stored on; mimics already carrying the
  // current table are untouched.
  restoreLegacyLoot(floor: number): void {
    if (!Array.isArray(this.loot)) return;
    const noItemTable = this.loot.length === 2 && !this.loot.some(Boolean);
    // Ration-era tables decode to Antidote through the save-registry alias.
    const rationEraTable = this.loot.length === 8 && this.loot.includes(Antidote);
    if (!noItemTable && !rationEraTable) return;
    this.loot = mimicLoot();
    this.gold = mimicPurse(floor);
  }

  restoreLegacyStrength(floor: number): void {
    if (this.maxHealthPoints !== 4) return;
    const tier = tierForFloor(floor);
    this.maxHealthPoints = 24 + tier * 8;
    if (this.healthPoints > 0) this.healthPoints += this.maxHealthPoints - 4;
    this.attackDamage = 10 + tier * 4;
    this.protectionValue = 1 + Math.floor(tier / 2);
    this.visionRadius = 6;
    this.xpValue = 8 + tier * 4;
  }

  constructor(context: GameContext, x?: number, y?: number) {
    const tier = tierForFloor(context.floor);
    super(context, {
      name: "Mimic",
      musicCue: 'mimic',
      description: "A motionless treasure chest. It awakens when attacked, damaged, or called by a Scroll of Beckoning.",
      initiallyAwake: true, // Dormancy is not timed sleep and has no sleeping Zs.
      textureKey: CHEST_TEXTURE, // Disguised as the generated chest art.
      healthPoints: 24 + tier * 8,
      movementSpeed: 1,
      attackDelay: 1,
      visionRadius: 6,
      attackDamage: 10 + tier * 4,
      protection: 1 + Math.floor(tier / 2),
      xp: 8 + tier * 4,
      range: 0,
      // Improved treasure, guaranteed (see guaranteedDrop): empty slots pay
      // a chest-sized purse instead of nothing, the rest roll healing,
      // berserk, an enchantment stone, or a wand or ring — the reward for
      // fighting the chest itself. No antidotes.
      gold: mimicPurse(context.floor),
      loot: mimicLoot()
    }, x, y);
  }
}
