import type { Registry } from './saveCodec';
import BasicHero from './classes/basicHero';
import Warrior from './classes/warrior';
import Dwarf from './classes/dwarf';
import Cleric from './classes/cleric';
import Elf from './classes/elf';
import Wizard from './classes/wizard';
import BerserkPotion from './items/berserkPotion';
import ChaliceOfNutrition from './items/ChaliceOfNutrition';
import Chest from './items/chest';
import SkeletalRemains from './items/skeletalRemains';
import FangOfTheBeast from './items/FangOfTheBeast';
import Gold from './items/gold';
import PotionOfExperience from './items/PotionOfExperience';
import PotionOfFrost from './items/PotionOfFrost';
import PotionOfHaste from './items/PotionOfHaste';
import PotionOfHealing from './items/PotionOfHealing';
import PotionOfInvisibility from './items/PotionOfInvisibility';
import PotionOfLevitation from './items/PotionOfLevitation';
import PotionOfLiquidFlame from './items/PotionOfLiquidFlame';
import PotionOfMonsterDetection from './items/PotionOfMonsterDetection';
import PotionOfStrength from './items/PotionOfStrength';
import PotionOfToxicGas from './items/PotionOfToxicGas';
import Antidote from './items/antidote';
import Ring from './items/ring';
import RingOfAccuracy from './items/RingOfAccuracy';
import RingOfElements from './items/RingOfElements';
import RingOfEvasion from './items/RingOfEvasion';
import RingOfHaste from './items/RingOfHaste';
import RingOfMight from './items/RingOfMight';
import ScrollOfFireball from './items/scrolloffireball';
import ScrollOfIdentify from './items/ScrollOfIdentify';
import ScrollOfMapping from './items/ScrollOfMapping';
import ScrollOfLightning from './items/scrolloflightning';
import ScrollOfRage from './items/ScrollOfRage';
import ScrollOfBeckoning from './items/ScrollOfBeckoning';
import ScrollOfRecharging from './items/ScrollOfRecharging';
import ScrollOfRemoveCurse from './items/ScrollOfRemoveCurse';
import ScrollOfTeleport from './items/ScrollOfTeleport';
import ScrollOfTerror from './items/ScrollOfTerror';
import ScrollOfUpgrade from './items/ScrollOfUpgrade';
import Shoe from './items/Shoe';
import BlessedShoe from './items/BlessedShoe';
import DroppedBackpack from './items/droppedBackpack';
import StoneOfBlink from './items/stoneOfBlink';
import StoneOfDetectCurse from './items/stoneOfDetectCurse';
import StoneOfInfusion from './items/stoneOfInfusion';
import StoneOfSwap from './items/stoneOfSwap';
import { TieredWeapon, TieredArmor } from './items/tieredEquipment';
import Wand from './items/wand';
import WandOfFirebolt from './items/WandOfFirebolt';
import WandOfFrost from './items/WandOfFrost';
import WandOfLightning from './items/WandOfLightning';
import WandOfBlast from './items/WandOfBlast';
import Boss from './monsters/boss';
import Brute from './monsters/brute';
import Cultist from './monsters/cultist';
import DeadlyFrog from './monsters/deadlyFrog';
import { FireElemental, IceElemental, ShockElemental } from './monsters/elemental';
import FirePotionThrower from './monsters/firePotionThrower';
import UndeadDog from './monsters/undeadDog';
import Ghoul from './monsters/ghoul';
import Goblin from './monsters/goblin';
import Mimic from './monsters/mimic';
import MirrorImage from './monsters/mirrorImage';
import Monster from './monsters/monster';
import Quloptsh from './monsters/quloptsh';
import Skeleton from './monsters/skelaton';
import SwarmOfFlies from './monsters/swarmOfFlies';
import Wraith from './monsters/wraith';

// Permanent wire IDs, NOT paths computed from the current module layout.
// Historical strings deliberately stay unchanged so existing v1 saves (including
// loot constructor references) need no rewrite. When moving/renaming a class,
// change only its import above. Never rename/remove a key without a migration.
// New classes should use semantic IDs such as "item:new-item", not source paths.
export const saveRegistry: Registry = {
  './classes/basicHero.ts:default': BasicHero,
  './classes/cleric.ts:default': Cleric,
  './classes/dwarf.ts:default': Dwarf,
  './classes/elf.ts:default': Elf,
  './classes/warrior.ts:default': Warrior,
  './classes/wizard.ts:default': Wizard,
  './items/berserkPotion.ts:default': BerserkPotion,
  // Chalice of Blood was renamed to the Chalice of Nutrition. The historical
  // path-key stays as a decode alias for existing v1 saves; the semantic ID
  // listed after it is the canonical encoding for new saves.
  './items/ChaliceOfBlood.ts:default': ChaliceOfNutrition,
  'item:chalice-of-nutrition': ChaliceOfNutrition,
  './items/chest.ts:default': Chest,
  'item:skeletal-remains': SkeletalRemains,
  // The standalone Cursed Gem was retired. Its old wire ID stays as an alias
  // to gold so saved runs still decode; decodeRunSave migrates the fields.
  './items/cursedGem.ts:default': Gold,
  './items/FangOfTheBeast.ts:default': FangOfTheBeast,
  // The old Minor/Full Heal Potions were folded into the one Potion of
  // Healing. Their wire IDs stay and resolve to it so existing runs load.
  './items/fullHealPotion.ts:default': PotionOfHealing,
  './items/gold.ts:default': Gold,
  './items/minorHealPotion.ts:default': PotionOfHealing,
  './items/PotionOfExperience.ts:default': PotionOfExperience,
  './items/PotionOfFrost.ts:default': PotionOfFrost,
  'item:potion-of-haste': PotionOfHaste,
  './items/PotionOfHealing.ts:default': PotionOfHealing,
  './items/PotionOfInvisibility.ts:default': PotionOfInvisibility,
  './items/PotionOfLevitation.ts:default': PotionOfLevitation,
  './items/PotionOfLiquidFlame.ts:default': PotionOfLiquidFlame,
  'item:potion-of-monster-detection': PotionOfMonsterDetection,
  './items/PotionOfStrength.ts:default': PotionOfStrength,
  './items/PotionOfToxicGas.ts:default': PotionOfToxicGas,
  // Rations became Antidotes when food was replaced by the evil affliction.
  // The historical path-key stays as a decode alias for existing v1 saves;
  // the semantic ID after it is the canonical encoding for new saves.
  './items/ration.ts:default': Antidote,
  'item:antidote': Antidote,
  './items/ring.ts:default': Ring,
  './items/RingOfAccuracy.ts:default': RingOfAccuracy,
  './items/RingOfElements.ts:default': RingOfElements,
  './items/RingOfEvasion.ts:default': RingOfEvasion,
  './items/RingOfHaste.ts:default': RingOfHaste,
  './items/RingOfMight.ts:default': RingOfMight,
  './items/scrolloffireball.ts:default': ScrollOfFireball,
  './items/ScrollOfIdentify.ts:default': ScrollOfIdentify,
  'item:scroll-of-mapping': ScrollOfMapping,
  './items/scrolloflightning.ts:default': ScrollOfLightning,
  './items/ScrollOfRage.ts:default': ScrollOfRage,
  './items/ScrollOfBeckoning.ts:default': ScrollOfBeckoning,
  './items/ScrollOfRecharging.ts:default': ScrollOfRecharging,
  './items/ScrollOfRemoveCurse.ts:default': ScrollOfRemoveCurse,
  './items/ScrollOfTeleport.ts:default': ScrollOfTeleport,
  './items/ScrollOfTerror.ts:default': ScrollOfTerror,
  './items/ScrollOfUpgrade.ts:default': ScrollOfUpgrade,
  './items/Shoe.ts:default': Shoe,
  'item:blessed-shoe': BlessedShoe,
  'item:dropped-backpack': DroppedBackpack,
  'item:stone-of-blink': StoneOfBlink,
  'item:stone-of-detect-curse': StoneOfDetectCurse,
  'item:stone-of-infusion': StoneOfInfusion,
  'item:stone-of-swap': StoneOfSwap,
  './items/tieredEquipment.ts:TieredArmor': TieredArmor,
  './items/tieredEquipment.ts:TieredWeapon': TieredWeapon,
  './items/wand.ts:default': Wand,
  './items/WandOfFirebolt.ts:default': WandOfFirebolt,
  './items/WandOfFrost.ts:default': WandOfFrost,
  './items/WandOfLightning.ts:default': WandOfLightning,
  './items/WandOfBlast.ts:default': WandOfBlast,
  './monsters/boss.ts:default': Boss,
  './monsters/brute.ts:default': Brute,
  './monsters/cultist.ts:default': Cultist,
  './monsters/deadlyFrog.ts:default': DeadlyFrog,
  './monsters/elemental.ts:FireElemental': FireElemental,
  './monsters/elemental.ts:IceElemental': IceElemental,
  './monsters/elemental.ts:ShockElemental': ShockElemental,
  // Retain BOTH historical aliases; the last is the canonical encoding ID.
  './monsters/elemental.ts:default': FireElemental,
  'monster:fire-potion-thrower': FirePotionThrower,
  './monsters/undeadDog.ts:default': UndeadDog,
  './monsters/ghoul.ts:default': Ghoul,
  './monsters/goblin.ts:default': Goblin,
  './monsters/mimic.ts:default': Mimic,
  './monsters/mirrorImage.ts:default': MirrorImage,
  './monsters/monster.ts:default': Monster,
  './monsters/quloptsh.ts:default': Quloptsh,
  './monsters/skelaton.ts:default': Skeleton,
  './monsters/swarmOfFlies.ts:default': SwarmOfFlies,
  './monsters/wraith.ts:default': Wraith,
};
