import { drawWeaponGlyph } from './weaponGlyphVisuals';
import Phaser from "phaser";
import { createDungeonLighting } from './dungeonLighting';
import shopArtUrl from './assets/scenes/shop.png';
import { placeStorePortal } from './store/portal';
import { generatePortalTexture, PORTAL_TEXTURE, portalFrame } from './portalVisuals';
import { showSurpriseVisual, updateSurpriseVisuals, clearSurpriseVisuals } from './surpriseVisuals';
// Vite emits content-hashed URLs, so deployed art cannot reuse an older file.
import stoneTilesUrl from './assets/terrain/stone-tiles.png';
import cryptTilesUrl from './assets/terrain/crypt-tiles.png';
import sandstoneTilesUrl from './assets/terrain/sandstone-tiles.png';
import crystalTilesUrl from './assets/terrain/crystal-tiles.png';
import volcanicTilesUrl from './assets/terrain/volcanic-tiles.png';
import { doorStyleName, doorTextureKeys, dungeonThemeName, THEME_TILE_SIZE, WALL_TILE } from './dungeonTheme';
import { isTouchFirstDevice, stairsHint } from './uiLabels';
import { dialogBubbleWrapWidth, layoutDialogBubble } from './dialogBubbleLayout';

// A normal chest holds 10 + tier * 5 gold. The chasm-locked chest is the room's
// whole reason to cross, so it pays out a much larger purse alongside the Stone
// of Infusion.
export const CHASM_CHEST_GOLD = 150;

import { generateHeroTexture, drawWarrior } from './heroAppearance';
import cultistArtUrl from './assets/monsters/cultist.png';
import goblinArtUrl from './assets/monsters/goblin.png';
import ghoulArtUrl from './assets/monsters/ghoul.png';
import bruteArtUrl from './assets/monsters/brute.png';
import quloptshArtUrl from './assets/monsters/quloptsh.png';
import skeletonArtUrl from './assets/monsters/skeleton.png';
import grass0Url from './assets/terrain/tall-grass-0.png';
import grass1Url from './assets/terrain/tall-grass-1.png';
import grass2Url from './assets/terrain/tall-grass-2.png';
import antidoteArtUrl from './assets/items/antidote.png';
import chaliceArtUrl from './assets/items/chalice-of-nutrition.png';
import fangArtUrl from './assets/items/fang-of-the-beast.png';
import clothArmorArtUrl from './assets/armor/cloth-armor.png';
import leatherArmorArtUrl from './assets/armor/leather-armor.png';
import mailArmorArtUrl from './assets/armor/mail-armor.png';
import scaleArmorArtUrl from './assets/armor/scale-armor.png';
import plateArmorArtUrl from './assets/armor/plate-armor.png';
import daggerArtUrl from './assets/weapons/dagger.png';
import shortswordArtUrl from './assets/weapons/shortsword.png';
import falchionArtUrl from './assets/weapons/falchion.png';
import greatswordArtUrl from './assets/weapons/greatsword.png';
import greataxeArtUrl from './assets/weapons/greataxe.png';

// Scroll glyphs are a numbered set (scroll_1…scroll_11 plus the plain
// unknown-scroll), imported explicitly like every other asset here —
// import.meta.glob would break the node test loader, which evaluates this
// file with its imports stripped. See assets/README.md for the full layout.
import unknownScrollArtUrl from './assets/items/scrolls/scroll.png';
import scroll1ArtUrl from './assets/items/scrolls/scroll_1.png';
import scroll2ArtUrl from './assets/items/scrolls/scroll_2.png';
import scroll3ArtUrl from './assets/items/scrolls/scroll_3.png';
import scroll4ArtUrl from './assets/items/scrolls/scroll_4.png';
import scroll5ArtUrl from './assets/items/scrolls/scroll_5.png';
import scroll6ArtUrl from './assets/items/scrolls/scroll_6.png';
import scroll7ArtUrl from './assets/items/scrolls/scroll_7.png';
import scroll8ArtUrl from './assets/items/scrolls/scroll_8.png';
import scroll9ArtUrl from './assets/items/scrolls/scroll_9.png';
import scroll10ArtUrl from './assets/items/scrolls/scroll_10.png';
import scroll11ArtUrl from './assets/items/scrolls/scroll_11.png';
import statusIconsUrl from './assets/icons/status-icons.png';
import statIconsUrl from './assets/icons/stat-icons.png';
import { updateGoblinAnimation } from './goblinAnimation';
import { updateHeroAnimation } from './heroAnimation';
import { updateHeroBurning, clearHeroBurning } from './heroBurningVisuals';
import { updateMonsterStatusVisuals, clearMonsterStatusVisuals } from './monsterStatusVisuals';
import { updateHeroChilled, clearHeroChilled } from './heroChilledVisuals';
import { updateHeroLevitating, clearHeroLevitating } from './heroLevitatingVisuals';
import { updateHeroHaste, clearHeroHaste } from './heroHasteVisuals';
import { updateHeroBerserk, clearHeroBerserk } from './heroBerserkVisuals';
import { showWandZap, showShockArc, updateWandZaps, clearWandZaps } from './wandZapVisuals';
import {
  showFirePotionThrown, clearFirePotionThrows, showFireBurstFlames, clearFireBurstFlames,
} from './firePotionThrowVisuals';
import { showGrassBurn, updateGrassBurns, clearGrassBurns } from './grassBurnVisuals';
import { showLiquidFlameShatter, clearWandFusionVisuals } from './wandFusionVisuals';
import { WATER_TEXTURE, generateWaterTexture, waterShoreMask, waterFrame } from './waterVisuals';
import { ICE_TEXTURE, generateIceTexture, iceShoreMask, iceFrame } from './iceVisuals';
import {
  CHASM_TEXTURE, CHASM_CELL, CHASM_DENSITY, CHASM_MARGIN, CHASM_SIZE, CHASM_DEEP_TEXTURE, CHASM_DEEP_DEPTH,
  CHASM_SURFACE_DEPTH, chasmParallaxOffset, generateChasmTexture, generateChasmDeepTexture,
  chasmMask, chasmFrame
} from './chasmVisuals';
import { TRAP_ALPHA, TRAP_TEXTURE, generateTrapTextures, trapFrame } from './trapVisuals';
import { createPoisonGas, exposeToGas, nextGasEvent, tickGas, restoreGas } from "./gas";
import { nextIceMeltEvent, shiftIceMeltTimers, tickIceMelt } from "./iceMelt";
import { updateGasVisuals, clearGasVisuals } from './gasVisuals';
import { identify, removeEntity } from './entity';
import { decodeRunSave, restoreRunState, type RunState, type SavedFloor } from './runPersistence';
import { foregroundEntities, UPRIGHT_LIFT, worldDepth, doorPassage, wallOverhang, actorOriginY, fogFeatherRects, floorItemFanOffset, floorItemInset } from './rendering';
import dungeon, { Sprites } from "./dungeon";
// Keep this after `dungeon`: saveRegistry loads the whole entity/item graph and
// must not be the first entry into the entity → effects → dungeon cycle.
import { ensureShopState } from './store/shopItems';
import { isModalOpen, type GameContext } from "./context";
import { TurnManager } from "./turnManager";
import Skeleton from "./monsters/skelaton";
import { TieredWeapon, TieredArmor } from "./items/tieredEquipment";
import { armorLootTier, bossSealsFloor, floorProgression, isBossFloor, lootTier, woundDamageForFloor } from "./progression";
import { createEquipmentFind, rollFloorEquipment, rollRemainsSpawn, NON_REMAINS_EQUIPMENT_SCALE } from './equipmentFinds';
import { generateRemainsTexture } from './remainsTexture';
import { generateChestTextures } from './chestTextures';
import Gold from './items/gold';
import type { Room } from './mapgen';
import ScrollOfIdentify from "./items/ScrollOfIdentify";
import ScrollOfUpgrade from "./items/ScrollOfUpgrade";
import ScrollOfRemoveCurse from "./items/ScrollOfRemoveCurse";
import PotionOfHealing from "./items/PotionOfHealing";
import PotionOfStrength from "./items/PotionOfStrength";
import PotionOfInvisibility from "./items/PotionOfInvisibility";
import PotionOfToxicGas from "./items/PotionOfToxicGas";
import PotionOfLiquidFlame from "./items/PotionOfLiquidFlame";
import PotionOfFrost from "./items/PotionOfFrost";
import PotionOfHaste from "./items/PotionOfHaste";
import PotionOfLevitation from "./items/PotionOfLevitation";
import PotionOfMonsterDetection from "./items/PotionOfMonsterDetection";
import StoneOfInfusion from "./items/stoneOfInfusion";
import PotionOfExperience from "./items/PotionOfExperience";
import ScrollOfTeleport from "./items/ScrollOfTeleport";
import ScrollOfRage from "./items/ScrollOfRage";
import ScrollOfBeckoning from "./items/ScrollOfBeckoning";
import ScrollOfTerror from "./items/ScrollOfTerror";
import ScrollOfRecharging from "./items/ScrollOfRecharging";
import ScrollOfMapping from "./items/ScrollOfMapping";
import WandOfFirebolt from "./items/WandOfFirebolt";
import WandOfFrost from "./items/WandOfFrost";
import WandOfLightning from "./items/WandOfLightning";
import WandOfBlast from "./items/WandOfBlast";
import RingOfAccuracy from "./items/RingOfAccuracy";
import RingOfEvasion from "./items/RingOfEvasion";
import RingOfElements from "./items/RingOfElements";
import RingOfHaste from "./items/RingOfHaste";
import RingOfMight from "./items/RingOfMight";
import ChaliceOfNutrition from "./items/ChaliceOfNutrition";
import FangOfTheBeast from "./items/FangOfTheBeast";
import Antidote from "./items/antidote";
import Quloptsh from "./monsters/quloptsh";
import Goblin from "./monsters/goblin";
import { animateDog, clearReturnArea, drawDog, LAB_PACK, planFetch, scatterMonsters, shouldFetch } from './dogFetch';
import UndeadDog from "./monsters/undeadDog";
import Ghoul from "./monsters/ghoul";
import Brute from "./monsters/brute";
import Boss from "./monsters/boss";
import { TILE_FOOTPRINT, footprintContains } from './footprint';
import type { Footprint } from './footprint';
import { actorFootprint } from './actorBodies';
import { mindVisionRevealTiles, resolveEntityVisibility } from './actorVisibility';
import {
  firstFreeFootprintAnchor, footprintIsFree, restoredActorAnchor,
  reserveFootprint, takeFootprintPlacement
} from './placement';
import Cultist from "./monsters/cultist";
import FireElemental, { IceElemental, ShockElemental } from "./monsters/elemental";
import Mimic from "./monsters/mimic";
import Chest from "./items/chest";
import SkeletalRemains from "./items/skeletalRemains";
import SwarmOfFlies from "./monsters/swarmOfFlies";
import DeadlyFrog from "./monsters/deadlyFrog";
import { updateMonsterSleepVisuals, clearMonsterSleepVisuals } from "./monsters/monsterSleepVisuals";
import Wraith from "./monsters/wraith";
import FirePotionThrower from "./monsters/firePotionThrower";
import { generateFirePotionThrowerTexture } from "./monsters/firePotionThrowerTexture";
import { hasLivingHostiles, isMawFloor, isWandFactoryFloor } from "./bossEncounters";
import {
  generateWandFactoryTextures, createWandFactoryVisuals,
  updateWandFactoryVisuals, clearWandFactoryVisuals
} from './wandFactoryVisuals';
import {
  generateFactoryGateTextures,
  FACTORY_GATE_TEXTURE, FACTORY_GLYPH_TEXTURE, FACTORY_STATUE_TEXTURE,
  FACTORY_GATE_MAX_HEIGHT
} from './factoryGateVisuals';
import {
  gateDecaySteps, distillerReadyAt, countLiquidFlameFlasks, stairsAccidentTriggers,
  factoryUpstairsLocked, LIQUID_FLAME_POTION_NAME, DISTILLER_REFILL_TURNS
} from './factoryGate';
import {
  startDialogue, advanceDialogue, scientistDialog, DWIJ_STORY_DIALOG, DWIJ_AWAKENING_DIALOG
} from './dialogue';
import { createLabBackdrop } from './labBackdrop';
import { generateLabTextures, labFrame } from './labVisuals';
import { updateTargetTelegraphs, clearTargetTelegraphs, holdTargetTelegraph } from './targetTelegraphVisuals';
import classes from "./classes";
import type Monster from "./monsters/monster";
import { reinforceFloor, type ReinforcementKind } from "./monsterReinforcements";
import { floorMonsterRoster, elementalKindsForFloor } from './monsterBalance';
import {
  generateMap,
  CELL_EXIT,
  bossArenaRoom,
  factoryGeometry,
  findFarthestWalkable,
  randomWalkableTiles,
  floorRollsLevitationLoot,
  pickChasmRoomFloor,
  CHASM_ROOM_FLOORS
} from "./mapgen";
import type { ChasmRoom } from "./mapgen";
import { computeFOV, resolveVision } from "./fov";
import { applyEffect, createBurningEffect, createWoundedEffect, createTerrifiedEffect, fleeDestination, hasEffect, removeEffect } from "./effects";
import { loadSfxBuffers, playCue, setMusicDucked, sfx, updateMusic } from "./audio";
import { sceneSounds } from './soundCues';
import { cueSamples } from './cueSamples';
import { DEATH_SOUNDS } from "./deathSounds";
import { selectMusicState, sameMusicState, type MusicState } from "./musicState.ts";
import { generatePotionTextures, generateDoorThresholdTexture, generateUnknownItemTextures } from "./potionTextures";
import { generateRingTextures } from "./ringTextures";
import { generateGlyphStoneTextures } from './glyphStoneTextures';
import { dropTrampledGlyphStone } from './glyphStoneDrop';
import { decalFrameFor, flatDecalFrameFor, generateWallDecalTextures, DECAL_TEXTURE, BOOT_RITUAL_MURAL_FRAME } from './wallDecals';
import { generateJunkTextures } from "./junkTextures";
import { prewarmConsumableAppearances, resetConsumableAppearances, saveConsumableKnowledge, SCROLL_APPEARANCES } from "./entity";
import type { Entity } from "./entity";
import { maybeCurse } from "./curses";
import { rollFoundUpgrade } from "./foundUpgrades";
import { rollEquipmentGlyph } from "./equipmentGlyphs";
import {
  applyScenarioHero,
  applyScenarioInventory,
  expandScenarioMonsters,
  finishScenarioInventory,
  scenarioReplacesPopulation,
  scenarioSummary,
} from './scenario';
import { encodeGraph } from './saveCodec';
import { saveRegistry } from './saveRegistry';
import { writeRunSave, clearRunSave } from './saveStorage';
import { generateFireElementalTexture } from './monsters/fireElementalTexture';
import { generateLightningElementalTexture } from './monsters/lightningElementalTexture';
import { generateIceElementalTexture } from './monsters/iceElementalTexture';
import { generateFlySwarmTexture } from './monsters/flySwarmTexture';
import { generateDeadlyFrogTexture } from './monsters/deadlyFrogTexture';
import { generateBossTexture } from './monsters/bossTexture';
import { generateWraithTexture } from './monsters/wraithTexture';
import { generateCultistBoltTexture, generateGoblinArrowTexture, generateTrapArrowTexture } from './projectileTextures';
import * as tiles from "./tiles";
import { terrainFor } from './terrain';
import { tryBlessShoeRitual } from './shoeBlessingRitual';
import { placeChasmFallen } from './chasmDrops';
import type { FeaturePlacement } from "./tiles";

// Keep the player spawn, stairs and procedural content out of the right-hand
// columns that sit underneath the UI sidebar.
const MAX_VISIBLE_X = 80;

// Map dimensions are read from the current floor so camera bounds follow its size.
// Empty margin added around the map so the camera can pan freely past the
// level edge (bringing the map clear of the bottom HUD) instead of stopping
// hard at the boundary.
const PAN_MARGIN = 16 * 16;

// A chasm fall costs 70% of the hero's maximum health on arrival and leaves
// wounds that keep bleeding on the floor below, harder on deeper floors.
const FALL_DAMAGE_FRACTION = 0.7;
const FALL_WOUND_DURATION = 7;

// Weighted SPD-style loot table: [item class, weight].
type LootClass = any;

// Resolve item constructors once per generated floor, not at scene import time.
function floorLootTable(floor: number): Array<[LootClass, number]> {
  const LOOT_TABLE: Array<[LootClass, number]> = [
    [Antidote, 16],
    // Potion of Healing is the dungeon's only healing potion and a rare floor
    // find: swarms of flies are its reliable source. Keep this weight low.
    [PotionOfHealing, 1],
    [ScrollOfIdentify, 4],
    // Bone piles are the main gear source; random armor and weapons are a third
    // as likely as before, and armor is rarer still than weapons.
    [TieredWeapon, 11 * NON_REMAINS_EQUIPMENT_SCALE],
    [TieredArmor, 2 * NON_REMAINS_EQUIPMENT_SCALE],
    // The scroll is the only way to lift a curse, and it now cleanses a single
    // chosen item rather than the whole pack, so it carries the weight the Holy
    // Potion used to contribute to the table.
    [ScrollOfRemoveCurse, 5],
    [PotionOfFrost, 3],
    [PotionOfHaste, 2],
    [PotionOfLiquidFlame, 3],
    [PotionOfToxicGas, 2],
    [PotionOfInvisibility, 2],
    [PotionOfMonsterDetection, 2],
    [PotionOfExperience, 2],
    [ScrollOfTeleport, 2],
    [ScrollOfRage, 2],
    [ScrollOfBeckoning, 2],
    [ScrollOfTerror, 2],
    [ScrollOfRecharging, 2],
    [ScrollOfMapping, 2],
    // Wands and rings are rare floor finds (weight 1 each); mimics, shops and
    // the Wand Factory are their more reliable sources.
    [WandOfFirebolt, 1],
    [WandOfFrost, 1],
    [WandOfLightning, 1],
    [WandOfBlast, 1],
    [RingOfAccuracy, 1],
    [RingOfEvasion, 1],
    [RingOfElements, 1],
    [RingOfHaste, 1],
    [RingOfMight, 1],
    [ChaliceOfNutrition, 1],
    [FangOfTheBeast, 1]
  ];
  // On floors 1–7 levitation is reserved for the chasm room reward.
  if (floorRollsLevitationLoot(floor)) LOOT_TABLE.push([PotionOfLevitation, 2]);
  return LOOT_TABLE;
}

function weightedPick(table: Array<[LootClass, number]>): LootClass {
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * total;
  for (const [cls, w] of table) {
    roll -= w;
    if (roll <= 0) return cls;
  }
  return table[0][0];
}

export class Scene0 extends Phaser.Scene {
  context: GameContext;
  private ended: boolean = false;
  private lastSaveCheck = 0;
  private lastSaveTime = -1;
  private lastSaveGraph = '';
  private lastMusicUpdate = -Infinity;
  private lastMusicState: MusicState | undefined;
  private stairsLabel?: Phaser.GameObjects.Graphics;
  private upstairsLabel?: Phaser.GameObjects.Graphics;
  private factoryUpstairsLockedShown = false;
  private floors = new Map<number, SavedFloor>();
  private readonly turnManager = new TurnManager({ hasEffect, removeEffect, pauseForStory: () => this.canFetch(),
    log: (context, message) => dungeon.log(context, message) });
  private dungeonLighting?: ReturnType<typeof createDungeonLighting>;
  private fog!: Phaser.GameObjects.Graphics;
  private seen: boolean[][] = [];
  private visible: Set<string> = new Set();
  private lastFovX?: number;
  private lastFovY?: number;

  private lastVisionState = "";
  // Fog-free tiles around Mind Vision-sensed monsters (their 3x3), refreshed
  // from current monster positions on every fog/visibility pass so the clear
  // window follows monsters as they move. Presentation only: never copied
  // into `seen` (exploration) or `visible`/`context.visibleTiles` (targeting).
  private mindVisionTiles: Set<string> = new Set();

  private getVision() {
    if (this.context.dogFetchActive) return resolveVision({ baseRadius: 5 });
    const player = this.context.player;
    const active = (id: string) => !!player && hasEffect(player, id);
    return resolveVision({
      dark: this.context.darkLevel ?? this.context.floor > 15,
      torch: active("torch"),
      magicalSight: active("magical-sight"),
      mindVision: active("mind-vision"),
      blinded: active("blinded")
    });
  }

  // Recompute the Mind Vision clear window from where sensed monsters stand
  // right now, so it moves with them turn by turn.
  private refreshMindVisionTiles(): void {
    this.mindVisionTiles = this.getVision().mindVision
      ? mindVisionRevealTiles(this.context.entities)
      : new Set();
  }
  private featureSprites: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private waterSprites = new Map<string, { sprite: Phaser.GameObjects.Sprite; x: number; y: number; mask: number }>();
  private lastWaterStep = -1;
  // Floor glimpsed at the bottom of chasms. It slides slower than the world
  // (parallax), so it is a sibling layer, not part of the rim sprites. Phaser 4
  // only supports geometry masks in Canvas mode, so each chasm cell gets its
  // own 16px window onto the same repeating texture instead of one mesh-wide
  // layer clipped by a mask (which drew over the whole floor).
  private deepCells?: Map<string, Phaser.GameObjects.TileSprite>;
  private chasmCellSignature = '';
  private wallSprites: Map<string, Phaser.GameObjects.Sprite> = new Map();
  // Sparse wall decoration, keyed like the raised wall sprites above. Raised
  // faces (corridor side) and flat wall tops share the map; the flag keeps
  // their different anchoring and depth in sync when terrain changes.
  private wallDecals = new Map<string, { sprite: Phaser.GameObjects.Sprite; raised: boolean }>();
  private floorRooms: Room[] = [];
  private secretRoom?: Room;
  private chasmRoom?: ChasmRoom;
  // Middle of a boss floor's arena. The Writhing Maw is placed here, asleep, so the
  // hall stays a single open fight instead of a loot scatter.
  private bossArena?: { x: number; y: number };
  private cursor!: Phaser.GameObjects.Graphics;
  private dungeonZoom = 2;
  private weaponGlyph?: Phaser.GameObjects.Graphics;
  private weaponGrip?: Phaser.GameObjects.Image;
  private labBackdrop?: ReturnType<typeof createLabBackdrop>;
  private labZoom?: number;
  private MIN_ZOOM = 0.2;
  private readonly MAX_ZOOM = 5;
  private activePointers = new Map<number, Phaser.Input.Pointer>();
  private lastPinchDist = 0;
  private stairsHinted = false;
  private portalHinted = false;
  private dialogBubble?: Phaser.GameObjects.Container;
  private dialogBubbleGraphics?: Phaser.GameObjects.Graphics;
  private dialogBubbleText?: Phaser.GameObjects.Text;
  private dialogBubbleHint?: Phaser.GameObjects.Text;
  private dialogBubbleBounds?: { x: number; y: number; w: number; h: number };
  private lastDistillerDrip = 0;
  private gateParticles: Array<{ x: number; y: number; vx: number; vy: number; age: number; life: number; color: number; size: number }> = [];
  private gateParticleGraphics?: Phaser.GameObjects.Graphics;
  private lastGateParticleTime = 0;
  private panStartX = 0;
  private panStartY = 0;
  private panning = false;

  constructor(context: GameContext) {
    super("scene0");

    this.context = context;
  }

  preload() {
    this.load.image('shop-background', shopArtUrl);
    this.load.image('cultist', cultistArtUrl);
    this.load.image('goblin', goblinArtUrl);
    this.load.image('ghoul', ghoulArtUrl);
    this.load.image('brute', bruteArtUrl);
    this.load.image('quloptsh', quloptshArtUrl);
    this.load.image('skeleton', skeletonArtUrl);
    [grass0Url, grass1Url, grass2Url].forEach((url, i) => this.load.image(`tall-grass-${i}`, url));
    // One sheet per theme holds both the floor tile and the wall face. Loading it
    // as a spritesheet keeps the frame index equal to the tilemap tile index, so
    // the raised wall sprites reuse the same art instead of a second PNG.
    const THEME_SHEET = { frameWidth: THEME_TILE_SIZE, frameHeight: THEME_TILE_SIZE, spacing: 1 };
    this.load.spritesheet('stone-tiles', stoneTilesUrl, THEME_SHEET);
    this.load.spritesheet('crypt-tiles', cryptTilesUrl, THEME_SHEET);
    this.load.spritesheet('sandstone-tiles', sandstoneTilesUrl, THEME_SHEET);
    this.load.spritesheet('crystal-tiles', crystalTilesUrl, THEME_SHEET);
    this.load.spritesheet('volcanic-tiles', volcanicTilesUrl, THEME_SHEET);
    // Icon sheets for the HUD/modal: 24px frames stacked top-to-bottom in
    // STATUS_ICON_IDS / STAT_ICON_IDS order (unknown-effect frame last).
    this.load.spritesheet('status-icons', statusIconsUrl, { frameWidth: 24, frameHeight: 24 });
    this.load.spritesheet('stat-icons', statIconsUrl, { frameWidth: 24, frameHeight: 24 });
    this.load.image("antidote", antidoteArtUrl);
    this.load.image("chalice-of-nutrition", chaliceArtUrl);
    this.load.image("fang-of-the-beast", fangArtUrl);
    // All weapon and armor tiers use editable 16×16 PNGs.
    this.load.image("armor-cloth", clothArmorArtUrl);
    this.load.image("armor-leather", leatherArmorArtUrl);
    this.load.image("armor-mail", mailArmorArtUrl);
    this.load.image("armor-scale", scaleArmorArtUrl);
    this.load.image("armor-plate", plateArmorArtUrl);
    this.load.image("weapon-dagger", daggerArtUrl);
    this.load.image("weapon-shortsword", shortswordArtUrl);
    this.load.image("weapon-falchion", falchionArtUrl);
    this.load.image("weapon-greatsword", greatswordArtUrl);
    this.load.image("weapon-greataxe", greataxeArtUrl);
    // Neutral numbered glyphs (scroll_1…scroll_11): shuffled per run, so the
    // file/texture names must not be tied to a scroll type. The key→URL map
    // is built here (not at module scope) because the node test loader
    // evaluates this file with its imports stripped.
    const scrollArtUrls: Record<string, string> = {
      scroll_1: scroll1ArtUrl,
      scroll_2: scroll2ArtUrl,
      scroll_3: scroll3ArtUrl,
      scroll_4: scroll4ArtUrl,
      scroll_5: scroll5ArtUrl,
      scroll_6: scroll6ArtUrl,
      scroll_7: scroll7ArtUrl,
      scroll_8: scroll8ArtUrl,
      scroll_9: scroll9ArtUrl,
      scroll_10: scroll10ArtUrl,
      scroll_11: scroll11ArtUrl,
    };
    for (const key of SCROLL_APPEARANCES) {
      const url = scrollArtUrls[key];
      if (!url) throw new Error(`Missing scroll artwork for ${key} (assets/items/scrolls/${key}.png)`);
      this.load.image(key, url);
    }
    this.load.image("unknown-scroll", unknownScrollArtUrl);
  }

  create() {
    generatePortalTexture(this);
    generateHeroTexture(this);
    this.weaponGlyph = this.add.graphics();
    this.weaponGrip = this.add.image(0, 0, 'hero-color', 'grip-0').setOrigin(27 / 32, 32 / 44).setVisible(false);
    // Short procedural fallbacks cover slow or unsupported OGG decoding.
    void loadSfxBuffers({ ...DEATH_SOUNDS, ...cueSamples }).catch((error) => {
      console.warn('Sound clips could not be preloaded:', error);
    });
    this.events.once("shutdown", () => {
      this.dungeonLighting?.destroy();
      this.dungeonLighting = undefined;
      clearMonsterSleepVisuals(this);
      clearMonsterStatusVisuals(this);
      clearSurpriseVisuals(this);
      clearGrassBurns(this);
      clearHeroBurning(this);
      clearHeroChilled(this);
      clearHeroLevitating(this);
      clearHeroHaste(this);
      clearHeroBerserk(this);
      clearWandZaps(this);
      clearWandFusionVisuals(this);
      clearWandFactoryVisuals(this);
      clearTargetTelegraphs(this);
      clearFirePotionThrows(this);
      clearFireBurstFlames(this);
      clearGasVisuals(this);
      this.dialogBubble?.destroy();
      this.dialogBubble = undefined;
      this.dialogBubbleGraphics = undefined;
      this.dialogBubbleText = undefined;
      this.dialogBubbleHint = undefined;
      this.dialogBubbleBounds = undefined;
      this.context.dialog = undefined;
      this.context.cellOpening = false;
      this.context.onCharacterBump = undefined;
      this.onDogDialogClosed = undefined;
      this.context.onDialogAdvance = undefined;
      this.context.onDialogSkip = undefined;
      this.gateParticleGraphics?.destroy();
      this.gateParticleGraphics = undefined;
      this.gateParticles = [];
      this.context.onGateImpact = undefined;
      this.context.onGrassBurn = undefined;
      this.context.onSound = undefined;
      this.context.onWandZap = undefined;
      this.context.onShockArc = undefined;
      this.context.onLiquidFlameShatter = undefined;
      this.context.onPotionSplash = undefined;
      this.context.onFirePotionThrown = undefined;
      this.context.onFirePotionTelegraph = undefined;
      this.context.onMonsterRemoved = undefined;
      this.clearDeepCells();
      this.chasmCellSignature = '';
    });
    this.context.scene = this;
    resetConsumableAppearances(this.context);
    // Fix every potion/scroll appearance before loot exists, so a found item's
    // label always matches the knowledge page (a resumed run restores its own
    // saved mapping over this).
    prewarmConsumableAppearances(this.context);
    // Phase 17 dev tooling: an authored start state. `context.scenario` is only
    // ever set by the dev-gated React panel; the shipped flow leaves it
    // undefined and every branch below is the normal one.
    const scenario = this.context.scenario;
    this.context.floor = scenario
      ? Math.max(1, Math.min(this.context.maxFloor, Math.floor(scenario.floor)))
      : 0;
    this.context.kills = 0;
    this.context.chasmFallenItems = undefined;
    this.ended = false;
    this.fetching = false;

    if (!this.textures.exists("gold-pile")) {
      const coins = this.make.graphics({ x: 0, y: 0 });
      for (const [x, y] of [[5, 10], [11, 10], [8, 6]]) {
        coins.fillStyle(0x805018).fillEllipse(x, y + 1, 7, 5);
        coins.fillStyle(0xf0b429).fillEllipse(x, y, 7, 4);
        coins.fillStyle(0xffe49a).fillRect(x - 1, y - 1, 2, 1);
      }
      coins.generateTexture("gold-pile", 16, 16);
      coins.destroy();
    }

    this.makeSparkTexture();
    this.makeArrowTexture();
    generateGoblinArrowTexture(this);
    generateCultistBoltTexture(this);
    generateFirePotionThrowerTexture(this);
    generateWandFactoryTextures(this);
    generateFactoryGateTextures(this);
    generateLabTextures(this);
    drawDog(this);
    generatePotionTextures(this);
    generateRingTextures(this);
    generateGlyphStoneTextures(this);
    generateJunkTextures(this);
    generateRemainsTexture(this);
    generateChestTextures(this);
    generateDoorThresholdTexture(this);
    generateWallDecalTextures(this);
    generateUnknownItemTextures(this);
    generateWaterTexture(this);
    generateIceTexture(this);
    generateChasmTexture(this);
    generateChasmDeepTexture(this);
    generateTrapTextures(this);

    // Restoring must not generate a floor or construct a hero: both reroll loot.
    let resumed: RunState | undefined;
    if (this.context.savedRun) {
      try {
        resumed = this.decodeRun();
      } catch (error) {
        console.error('Cannot restore Rogue0 run', error);
        this.context.onSaveStatus?.('This saved run could not be loaded. Start a new game to replace it.');
        this.context.onLoadError?.();
        return;
      }
    }
    const active: SavedFloor | undefined = resumed?.floors.get(resumed.floor);
    // A fresh run rolls the one floor that owns its chasm room; a resumed run
    // restores the floor its save already generated with, so floors built
    // later agree with the ones cached in the save.
    if (!resumed && this.context.chasmRoomFloor === undefined) {
      this.context.chasmRoomFloor = pickChasmRoomFloor();
    }
    const { levelArray, spawn, stairs } = active
      ? { levelArray: active.map, spawn: { x: resumed!.player.x!, y: resumed!.player.y! }, stairs: active.down }
      : this.generateLevel(this.context.floor);
    if (active) {
      this.context.floor = resumed!.floor;
      this.applyFeatures(active.features);
    }

    // Build the first map before creating the hero (its sprite needs the map).
    dungeon.initialize(this.context, levelArray);

    // Fog-of-war overlay drawn above tiles and entities.
    this.dungeonLighting = createDungeonLighting(this);
    this.fog = this.add.graphics().setDepth(100);

    // Inspect/throw cursor, drawn above entities and fog.
    this.cursor = this.add.graphics().setDepth(300);

    // Door opens / grass burns / trap reveals all need to re-sync the overlay.
    dungeon.onTerrainChanged = () => this.syncFeatures();
    // Trampled grass can hide a glyph stone. It is left lying on the flattened
    // tile rather than stowed: moving off and back onto that tile picks it up
    // through the normal walk-onto-item flow.
    this.context.onGrassTrampled = (entity, x, y) => {
      const player = this.context.player;
      if (!player || entity !== player) return;
      dropTrampledGlyphStone(this.context, x, y);
    };
    this.context.onSurpriseAttack = (target) => showSurpriseVisual(this, target);
    this.context.onSound = sceneSounds(this.context, playCue);
    this.context.onGrassBurn = cells => {
      if (cells.some(cell => this.context.visibleTiles.has(`${cell.x},${cell.y}`))) this.context.onSound?.('ignite');
      showGrassBurn(this, this.context, cells);
    };
    this.context.onWandZap = (zap, onImpact) => showWandZap(this, this.context, zap, onImpact);
    this.context.onShockArc = zap => showShockArc(this, this.context, zap);
    this.context.onPotionSplash = ({ cells, kind }) => {
      const map = this.context.map;
      if (!map) return;
      if (cells.some(cell => this.context.visibleTiles.has(`${cell.x},${cell.y}`))) {
        this.context.onSound?.(kind === 'fire' ? 'ignite' : 'freeze');
      }
      const splash = this.add.graphics().setDepth(249);
      splash.fillStyle(kind === 'fire' ? 0xff7722 : 0x99ddff, 0.55);
      for (const cell of cells) {
        if (!this.context.visibleTiles.has(`${cell.x},${cell.y}`)) continue;
        splash.fillRect(map.tileToWorldX(cell.x)!, map.tileToWorldY(cell.y)!, map.tileWidth, map.tileHeight);
      }
      this.tweens.add({ targets: splash, alpha: 0, duration: 450, onComplete: () => splash.destroy() });
      if (kind === 'fire') showFireBurstFlames(this, this.context, cells);
    };
    this.context.onFirePotionTelegraph = entity => holdTargetTelegraph(this, entity);
    this.context.onFirePotionThrown = (event) =>
      showFirePotionThrown(this, this.context, event.from, event.to, event.onArrived);
    this.context.onLiquidFlameShatter = event => {
      // Sound follows the drawn animation, so an off-screen shatter stays silent.
      if (showLiquidFlameShatter(this, this.context, event) && event.fusion) sfx.wandFusion();
    };

    const HeroClass = classes[this.context.heroClass as keyof typeof classes] ?? classes.Warrior;
    const player = resumed?.player ?? new HeroClass(this.context, spawn.x, spawn.y);
    this.context.player = player;
    // Scenario loadout is applied before setupFloor builds the floor: setupFloor
    // keeps `player` plus `player.getAllItems()` and drops everything else, and
    // its scheduler reset clears the equip action cost. A resumed run restores
    // its own hero instead, so a scenario never mixes with a saved run.
    if (scenario && !resumed) {
      // Explicit dungeon starts bypass the scientist, not the default kit.
      if (!scenario.inventory) this.giveStartingDagger();
      applyScenarioHero(player, scenario);
      for (const warning of applyScenarioInventory(player, scenario)) {
        dungeon.log(this.context, `Scenario: ${warning}`);
      }
      finishScenarioInventory(this.context, player);
    }
    if (resumed) {
      this.floors = resumed.floors;
      restoreRunState(this.context, resumed);
      generateFireElementalTexture(this);
      generateLightningElementalTexture(this);
      generateIceElementalTexture(this);
      generateFlySwarmTexture(this);
      generateWraithTexture(this);
      generateDeadlyFrogTexture(this);
      generateBossTexture(this);
      player.bindInput();
      player.init(this.context, spawn.x, spawn.y);
      this.turnManager.time = resumed.time;
      this.turnManager.nextTick = resumed.nextTick;
    }
    player.sprite!.setDepth(worldDepth(player.sprite!.y, 'actor'));
    // setupFloor resets scheduler readiness for stair travel; a browser resume
    // restores exact deadlines instead, including fractional-speed actions.
    const deadlines = resumed ? [player, ...active!.entities].map(entity =>
      [entity, entity.nextActionTime, entity.actionReady] as const) : [];
    this.dogReturnPending = resumed?.dogReturnPending === true;
    this.setupFloor(resumed?.floor ?? this.context.floor, levelArray, spawn, stairs, active);
    for (const [entity, time, ready] of deadlines) {
      entity.nextActionTime = time;
      entity.actionReady = ready;
    }
    if (scenario && !resumed) {
      // The scenario describes the starting floor only; descending from it
      // builds normal floors.
      this.context.scenario = undefined;
      dungeon.log(this.context, scenarioSummary(scenario,
        this.context.entities.filter(entity => entity.type === 'enemy').length));
    }
    for (const entity of this.context.entities) {
      if (hasEffect(entity, 'invisible')) entity.sprite?.setAlpha(0.4);
    }
    this.context.savedRun = undefined;
    this.installAutosave();
    this.events.emit("entities-created");

    this.events.on("player-died", () => this.endGame(false));
    this.events.on("player-won", () => this.endGame(true));

    // Full-screen camera with empty panning margin around the map.
    this.resizeCamera();
    this.resumeFollow();
    this.scale.on("resize", () => this.resizeCamera());

    // Enable multi-touch (two-finger pinch zoom).
    this.input.addPointer(2);

    this.setupZoomControls();

    // Mobile/tap descend hook.
    this.context.onPortalBump = (x, y) => this.tryStoreDoor(x, y);
    this.context.onCharacterBump = (x, y) => this.tryTalk(x, y);
    this.context.onDialogAdvance = () => this.advanceDialog();
    this.context.onDialogSkip = () => this.finishDialog();
    this.context.onGateImpact = (x, y, kind) => this.spawnGateImpact(x, y, kind);
    this.context.onDescend = () => this.tryDescend();
    this.context.onAscend = () => this.tryAscend();
    this.context.onOpenTalentTree = () => this.openTalentTree();
    this.context.onSummonTrap = (x, y) => this.summonFromTrap(x, y);
    // Boss state is always tracked; only the normal (non-scenario) flow adds
    // the empty-floor reinforcement wave.
    this.context.onMonsterRemoved = entity => this.handleMonsterRemoved(entity, !scenario);
    this.context.onFrostTerrain = (x, y) => dungeon.freezeWater(this.context, x, y);
    this.context.onShockWater = (target, damage) => dungeon.conductShock(this.context, target, damage);
    this.context.onCreatePoisonGas = (x, y, source) => createPoisonGas(this.context, dungeon.getCurrentLevel(), x, y, source);
    this.context.onGasContact = actor => exposeToGas(this.context, actor);
    this.context.nextTerrainEvent = () => Math.min(
      nextGasEvent(this.context), this.nextFactoryEvent(), nextIceMeltEvent(this.context),
      dungeon.nextGrassFireEvent?.(this.context) ?? Infinity);
    this.context.onTerrainEvent = () => {
      tickGas(this.context);
      this.tickFactory();
      if (tickIceMelt(this.context)) this.syncFeatures();
      dungeon.tickGrassFire?.(this.context);
    };
    // Re-center the camera on the player after a free pan.
    this.context.onResumeFollow = () => this.resumeFollow();
    this.context.onForgetFloorMemory = () => this.forgetFloorMemory();
    this.context.onRevealFloorLayout = () => this.revealFloorLayout();
    this.context.onFloorItemPlaced = (item) => tryBlessShoeRitual(this.context, item);
  }

  private setupZoomControls(): void {
    // Mouse wheel (desktop): scroll up zooms in, down zooms out.
    this.input.on(
      "wheel",
      (_p: Phaser.Input.Pointer, _o: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        this.zoomBy(dy > 0 ? 0.9 : 1.1);
      }
    );

    // Keyboard +/- as a convenience.
    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => {
      if (e.key === "+" || e.key === "=") this.zoomBy(1.1);
      else if (e.key === "-" || e.key === "_") this.zoomBy(0.9);
    });

    // "." / ">" descends (or escapes) only while standing on the stairs.
    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => {
      if (e.key === ">" || e.key === ".") this.tryDescend();
      if (e.key === "<" || e.key === ",") this.tryAscend();
    });

    // Pinch zoom + one-finger pan (mobile).
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      // Death view (and victory teardown): no pan, pinch or tap handling.
      if (this.ended) return;
      if (this.context.dialog) {
        // The release of a closing tap must not start a walk behind the bubble.
        this.context.mapGesture = true;
        const bounds = this.dialogBubbleBounds;
        if (bounds && p.worldX >= bounds.x && p.worldX <= bounds.x + bounds.w &&
            p.worldY >= bounds.y && p.worldY <= bounds.y + bounds.h) {
          this.advanceDialog();
        }
        return;
      }
      if (isModalOpen(this.context)) return;
      this.activePointers.set(p.id, p);
      if (this.activePointers.size === 1) {
        // A fresh gesture can end as a tap on a HUD control again.
        this.context.mapGesture = false;
        this.panStartX = p.x;
        this.panStartY = p.y;
      }
      this.context.pinching = this.activePointers.size >= 2;
      if (this.context.pinching) this.context.mapGesture = true;
      this.lastPinchDist = 0;
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (this.ended || isModalOpen(this.context) || !this.activePointers.has(p.id)) return;
      if (this.activePointers.size >= 2) {
        this.updatePinch();
        return;
      }
      // Single finger: pan the camera once the drag exceeds a threshold.
      const dx = p.x - this.panStartX;
      const dy = p.y - this.panStartY;
      if (!this.panning && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        this.panning = true;
        this.context.panning = true;
        // The finger may come up over the log or a toolbar button; that release
        // must not count as a tap.
        this.context.mapGesture = true;
        this.cameras.main.stopFollow();
      }
      if (this.panning) {
        this.cameras.main.scrollX -= dx / this.cameras.main.zoom;
        this.cameras.main.scrollY -= dy / this.cameras.main.zoom;
        this.panStartX = p.x;
        this.panStartY = p.y;
      }
    });
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      this.activePointers.delete(p.id);
      this.lastPinchDist = 0;
      if (this.activePointers.size < 2) {
        this.time.delayedCall(150, () => (this.context.pinching = false));
      }
      if (this.activePointers.size === 0 && this.panning) {
        this.panning = false;
        this.context.panning = false;
        // Leave the camera where the player panned it.
      }
    });
    this.input.on("pointerout", (p: Phaser.Input.Pointer) => {
      if (this.activePointers.delete(p.id)) {
        this.lastPinchDist = 0;
        if (this.activePointers.size < 2) {
          this.time.delayedCall(150, () => (this.context.pinching = false));
        }
        if (this.activePointers.size === 0 && this.panning) {
          this.panning = false;
          this.context.panning = false;
          // Leave the camera where the player panned it.
        }
      }
    });
  }

  private resumeFollow(): void {
    if (this.ended || this.panning) return;
    const sprite = this.context.player?.sprite;
    const camera = this.cameras.main;
    const map = this.context.map;
    // Frame the cell and the lab together when they fit. At higher zoom
    // follow the player as usual so the stairs can't scroll out of reach.
    if (this.context.floor === 0 && map && camera.width >= (map.widthInPixels - 64) * camera.zoom &&
        camera.height >= map.heightInPixels * camera.zoom) {
      camera.stopFollow();
      camera.centerOn(map.widthInPixels / 2, map.heightInPixels / 2);
    } else if (sprite) camera.startFollow(sprite);
  }

  private forgetFloorMemory(): void {
    const level = dungeon.getCurrentLevel();
    if (!level?.length) return;
    this.seen = level.map(row => row.map(() => false));
    this.visible = new Set();
    this.lastFovX = undefined;
    this.lastFovY = undefined;
    this.lastVisionState = '';
    this.redrawFog();
    this.refreshFovIfNeeded();
  }

  // Scroll of Mapping: the hero learns the whole floor. Marking every tile
  // seen lifts the fog to the remembered dimming everywhere (walls, stairs
  // and terrain features included) and persists in the per-floor save like
  // ordinary exploration. Monsters still only render inside live sight.
  private revealFloorLayout(): void {
    const level = dungeon.getCurrentLevel();
    if (!level?.length) return;
    this.seen = level.map(row => row.map(() => true));
    const player = this.context.player;
    if (player && player.x !== undefined && player.y !== undefined) {
      this.recomputeFOV();
    } else {
      this.redrawFog();
      this.applyEntityVisibility();
    }
  }

  private resizeCamera(): void {
    const w = this.scale.width;
    const h = this.scale.height;

    // Full-screen camera: the map renders underneath the HUD overlay.
    this.cameras.main.setViewport(0, 0, w, h);

    // Minimum zoom fits the whole floor (the margin is not required to fit).
    const map = dungeon.getCurrentLevel();
    const mapWidth = map[0].length * 16;
    const mapHeight = map.length * 16;
    this.cameras.main.setBounds(
      -PAN_MARGIN,
      -PAN_MARGIN,
      mapWidth + PAN_MARGIN * 2,
      mapHeight + PAN_MARGIN * 2
    );
    // The tiny lab shouldn't force a high minimum zoom onto the dungeon.
    this.MIN_ZOOM = this.context.floor === 0 ? 1 : Math.max(0.15, Math.min(w / mapWidth, h / mapHeight));
    const labDefault = w >= 650 && h >= 760 ? 3 : 2;
    this.setZoom(this.context.floor === 0 ? this.labZoom ?? labDefault : this.dungeonZoom);
  }

  private updatePinch(): void {
    const pts = [...this.activePointers.values()];
    if (pts.length < 2) return;
    const [a, b] = pts;
    const dist = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
    if (this.lastPinchDist > 0 && dist > 0) {
      this.zoomBy(dist / this.lastPinchDist);
    }
    this.lastPinchDist = dist;
  }

  private zoomBy(factor: number): void {
    if (this.ended || isModalOpen(this.context)) return;
    this.setZoom(this.cameras.main.zoom * factor);
    if (this.context.floor === 0) this.labZoom = this.cameras.main.zoom;
    else this.dungeonZoom = this.cameras.main.zoom;
  }

  private setZoom(value: number): void {
    this.cameras.main.setZoom(Phaser.Math.Clamp(value, this.MIN_ZOOM, this.MAX_ZOOM));
    if (this.context.floor === 0) this.resumeFollow();
  }

  private updateMusicState(): void {
    const now = this.time.now;
    if (now - this.lastMusicUpdate < 200) return;
    this.lastMusicUpdate = now;
    const state = selectMusicState(this.context);
    if (this.lastMusicState && sameMusicState(this.lastMusicState, state)) return;
    this.lastMusicState = state;
    updateMusic(state);
  }

  private fetching = false;
  private onDogDialogClosed?: () => void;
  private dogReturnPending = false;

  private finishDogReturn(): boolean {
    if (!this.dogReturnPending || this.context.floor === 0) return false;
    clearReturnArea(this.context, (actor, x, y) => dungeon.canFootprintOccupy(this.context, actor, x, y));
    for (const actor of this.context.entities) {
      if (actor.type === 'enemy') actor.sprite?.setPosition(actor.x! * 16, actor.y! * 16);
    }
    this.dogReturnPending = false;
    return true;
  }

  private canFetch() {
    return shouldFetch(this.context);
  }

  private fetchHero() {
    const c = this.context, hero = c.player!, sprite = hero.sprite!;
    const floor = c.floor, origin = { x: hero.x!, y: hero.y! };
    const stairs = { x: c.upstairsX!, y: c.upstairsY! };
    const terrain = terrainFor(c);
    // Play out the scroll's fear movement against the stationary fallen hero.
    // No world ticks elapse and no temporary debuff survives the cinematic.
    const rounds = createTerrifiedEffect().duration;
    const retreats = scatterMonsters(c, rounds,
      actor => !(actor instanceof UndeadDog) && !hasEffect(actor, 'rooted') &&
        !hasEffect(actor, 'frozen') && !hasEffect(actor, 'stunned'),
      actor => fleeDestination(actor, c, (x, y) =>
        Math.hypot(x - origin.x, y - origin.y) > Math.hypot(actor.x! - origin.x, actor.y! - origin.y) &&
        terrain.getTileState(x, y)?.trap !== 'visible' && dungeon.canMoveActor(c, actor, x, y)));
    const retreatTiles = new Set(retreats.flatMap(({ path }) => path.map(p => `${p.x},${p.y}`)));
    c.dogFetchActive = true;
    this.recomputeFOV();
    const plan = planFetch(origin, stairs, this.floorRooms, this.visible,
      (x, y) => c.currentLevel?.[y]?.[x] === 0 && terrain.getTileState(x, y)?.trap !== 'visible' &&
        dungeon.canFootprintOccupy(c, undefined, x, y, { throughClosedDoors: true }),
      (a, b) => dungeon.canStepBetween(a.x, a.y, b.x, b.y),
      p => !terrain.getTileState(p.x, p.y)?.trap && !terrain.isBlocking(p.x, p.y) &&
        !c.entities.some(e => e.x === p.x && e.y === p.y) &&
        !retreatTiles.has(`${p.x},${p.y}`));
    if (!plan) {
      // No walkable fog connects to the body. Never spawn in sight or
      // tunnel through blocked terrain to force the scene.
      for (const { actor, path } of retreats) Object.assign(actor, path[0]);
      c.dogFetchActive = false;
      c.dogsFetchedHero = true;
      this.recomputeFOV();
      return;
    }
    const { frames, gathered } = plan;
    // Commit the return before moving the hero. A reload and the live trip
    // both finish through setupFloor on the original dungeon floor.
    hero.inputBuffer = [];
    hero.walkPath = [];
    c.dogsFetchedHero = true;
    this.dogReturnPending = true;
    this.autosave(true);
    this.fetching = true;
    c.onCutsceneChange?.(true);
    this.input.enabled = false;
    if (this.input.keyboard) this.input.keyboard.enabled = false;
    this.scene.sleep('ui-scene');
    this.activePointers.clear();
    c.pinching = false;
    this.resetCameraToPlayer();
    this.cameras.main.setZoom(3);
    const deadlines = c.entities.map(actor => ({ actor, time: actor.nextActionTime, ready: actor.actionReady }));
    const ox = sprite.originX, oy = sprite.originY;
    sprite.setOrigin(0.5).setAngle(90).setDepth(201);
    sprite.setPosition(origin.x * 16 + 8, origin.y * 16 + 8);
    const dogs = frames[0].dogs.map(({ x, y }, index) => {
      const [dx, dy] = LAB_PACK[index];
      const dog = this.add.sprite(x * 16 + 8, y * 16 + 8, 'undead-dog')
        .setDepth(99).setVisible(false);
      animateDog(dog, index * 370);
      return { dog, dx, dy };
    });

    const visitLab = () => {
      this.saveFloor();
      let lab = this.floors.get(0);
      if (!lab) {
        // Scenarios can start underground without a saved laboratory.
        const layout = generateMap(0, c.chasmRoomFloor);
        lab = { map: layout.map, features: layout.features, up: layout.spawn!, down: layout.stairs!,
          savedAt: this.turnManager.time, seen: [], entities: [] };
      }
      const scientist = lab.features.find(tile => tile.feature === 'scientist')!;
      this.restoreFloor(0, lab, { x: scientist.x, y: scientist.y + 1 });
      sprite.setPosition(hero.x! * 16 + 8, hero.y! * 16 + 8);
      this.cameras.main.setZoom(Math.min(3, this.cameras.main.width / 180, this.cameras.main.height / 230));
      this.resetCameraToPlayer();
      for (const { dog, dx, dy } of dogs) dog.setPosition(sprite.x + dx * 16, sprite.y + dy * 16)
        .setVisible(true).setDepth(202).setFlipX(dx > 0);
      this.cameras.main.fadeIn(250);
      c.dialog = startDialogue({ id: 'dog-fetch', lines: [{ speaker: 'Scientist',
        text: 'STUPID DOGS, THIS ONE STILL ALIVE. NO TREAT FOR YOU!' }] });
      sfx.dialogPop();
      // The HUD normally handles dialogue keys, but stays asleep for this scene.
      // The active dialogue blocks gameplay while the bubble accepts taps.
      const keyboard = this.input.keyboard;
      const dismiss = (event: KeyboardEvent) => {
        if (event.repeat || !['Enter', ' ', 'Spacebar', 'Escape'].includes(event.key)) return;
        event.preventDefault();
        this.advanceDialog();
      };
      this.input.enabled = true;
      if (keyboard) {
        keyboard.enabled = true;
        keyboard.on('keydown', dismiss);
      }
      this.onDogDialogClosed = () => {
        this.input.enabled = false;
        if (keyboard) {
          keyboard.off('keydown', dismiss);
          keyboard.enabled = false;
        }
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8;
          const spark = this.add.circle(sprite.x + Math.cos(angle) * 36,
            sprite.y + Math.sin(angle) * 36, 1.5, i % 2 ? 0x66ffdb : 0xffffff).setDepth(210);
          this.tweens.add({ targets: spark, x: sprite.x, y: sprite.y, duration: 620,
            ease: 'Quad.easeIn', onComplete: () => spark.destroy() });
        }
        this.time.delayedCall(620, () => {
          this.cameras.main.flash(500, 174, 255, 236);
          dogs.forEach(({ dog }) => dog.destroy());
          sprite.setOrigin(ox, oy).setAngle(0);
          c.dogFetchActive = false;
          this.restoreFloor(floor, this.floors.get(floor)!, origin);
          for (const { actor, time, ready } of deadlines) {
            actor.nextActionTime = time;
            actor.actionReady = ready;
          }
          this.resetCameraToPlayer();
          this.fetching = false;
          this.input.enabled = true;
          if (this.input.keyboard) this.input.keyboard.enabled = true;
          this.scene.wake('ui-scene');
          c.onCutsceneChange?.(false);
          this.autosave(true);
        });
      };
    };

    const animate = (from: number, to: number, done: () => void) => {
      if (from === to) return done();
      let entered = from;
      this.tweens.addCounter({ from, to,
        duration: Phaser.Math.Clamp((to - from) * (from === 0 ? 85 : 105), 450, from === 0 ? 4500 : 9000),
        onUpdate: tween => {
          const progress = tween.getValue() ?? from;
          const i = Math.floor(progress), t = progress - i;
          const a = frames[i], b = frames[i + 1] ?? a;
          // Process every crossed threshold even when rendering skips frames.
          while (entered < Math.min(to, Math.ceil(progress))) {
            const frame = frames[++entered];
            let opened = false;
            for (const p of [frame.hero, ...frame.dogs]) {
              if (terrain.getDoorState(p.x, p.y) === 'closed') {
                opened = dungeon.openDoor(p.x, p.y) || opened;
              }
            }
            if (opened) this.recomputeFOV();
          }
          sprite.setPosition(8 + 16 * (a.hero.x + (b.hero.x - a.hero.x) * t),
            8 + 16 * (a.hero.y + (b.hero.y - a.hero.y) * t));
          if (hero.x !== a.hero.x || hero.y !== a.hero.y) {
            hero.x = a.hero.x;
            hero.y = a.hero.y;
            this.recomputeFOV();
          }
          dogs.forEach(({ dog }, index) => {
            const start = a.dogs[index], end = b.dogs[index];
            const x = start.x + (end.x - start.x) * t, y = start.y + (end.y - start.y) * t;
            dog.setPosition(x * 16 + 8, y * 16 + 8);
            dog.setVisible(this.visible.has(`${Math.round(x)},${Math.round(y)}`));
            dog.setFlipX(start.x === end.x ? x > a.hero.x : start.x > end.x);
          });
        },
        onComplete: done
      });
    };
    const retreatDuration = 170 * rounds;
    if (retreats.length) {
      const positionCrowd = (n: number) => {
        const i = Math.floor(n);
        for (const { actor, path } of retreats) {
          if (!actor.sprite) continue;
          const a = path[i], b = path[i + 1] ?? a;
          const x = a.x + (b.x - a.x) * (n - i), y = a.y + (b.y - a.y) * (n - i);
          actor.sprite.setPosition(x * 16, y * 16);
          actor.sprite.setVisible(this.visible.has(`${Math.round(x)},${Math.round(y)}`));
        }
      };
      positionCrowd(0);
      this.tweens.addCounter({ from: 0, to: rounds, duration: retreatDuration,
        onUpdate: tween => positionCrowd(tween.getValue() ?? 0) });
    }
    this.time.delayedCall(retreatDuration, () => animate(0, gathered, () => {
      this.time.delayedCall(450, () => animate(gathered, frames.length - 1, () => {
        this.time.delayedCall(700, () => {
          this.cameras.main.fadeOut(300);
          this.time.delayedCall(330, visitLab);
        });
      }));
    }));
  }

  update() {
    if (this.fetching) {
      this.dungeonLighting?.hide();
      if (this.context.dialog) this.syncDialogBubble();
      return;
    }
    if (this.ended) return;
    this.updateDeepParallax();
    const portal = this.context.portal;
    if (portal) {
      const sprite = this.featureSprites.get(`${portal.x},${portal.y}`);
      const player = this.context.player;
      const back = player !== undefined && player.y !== undefined && player.y < portal.y;
      sprite?.setFrame(portalFrame(terrainFor(this.context).getTileState(portal.x, portal.y)?.portal === 'open', this.time.now, back));
    }
    this.updateWater(this.time.now);
    updateWandZaps(this, this.context, this.time.now, isModalOpen(this.context));
    updateGrassBurns(this, this.context, this.time.now, isModalOpen(this.context));
    updateGasVisuals(this, this.context, this.time.now, isModalOpen(this.context));
    updateWandFactoryVisuals(this, this.time.now, isModalOpen(this.context), this.visible, this.factoryBottleFill());
    this.updateFactoryIdleVisuals();
    if (this.context.floor === 0 && !isModalOpen(this.context)) {
      this.labBackdrop?.cradle.setFrame(labFrame(this.time.now, 'labCradle'));
      for (const sprite of this.featureSprites.values()) {
        sprite.setFrame(labFrame(this.time.now, sprite.texture.key));
      }
    }
    this.updateDistillerDripSound();
    // Use interpolated sprite positions so walking/lunging actors swap order
    // smoothly, including monsters and items spawned after floor creation.
    // Stacked items are fanned inside their cell, so their depth follows the
    // tile anchor rather than the nudged artwork.
    // Overlapping actors stay opaque; alpha belongs to effects/animations.
    for (const entity of this.context.entities) {
      const sprite = entity.sprite;
      if (!sprite) continue;
      const isItem = entity.type === 'item';
      const footY = isItem && entity.y !== undefined
        ? (this.context.map?.tileToWorldY(entity.y) ?? entity.y * 16) : sprite.y;
      sprite.setDepth(worldDepth(footY, isItem ? 'item' : 'actor'));
    }
    // Animate the Warrior after sorting actors.
    const stride = updateHeroAnimation(this.context.player, this.time.now);
    drawWarrior(this.context.player, this.weaponGrip, stride);
    if (this.weaponGlyph) drawWeaponGlyph(this.weaponGlyph, this.context.player, this.weaponGrip, this.time.now);
    updateGoblinAnimation(this.context.entities, this.context.player);
    updateHeroBurning(this, this.context.player, this.time.now);
    updateHeroChilled(this, this.context.player, this.time.now);
    updateHeroLevitating(this, this.context.player, this.time.now);
    updateHeroHaste(this, this.context.player, this.time.now);
    updateHeroBerserk(this, this.context.player, this.time.now);
    // Music keeps playing (and reacting) while a modal is open, just quieter.
    setMusicDucked(isModalOpen(this.context));
    this.updateMusicState();
    if (isModalOpen(this.context)) {
      updateMonsterStatusVisuals(this, this.context.entities, this.time.now);
      this.paintDungeonLight(true);
      this.syncDialogBubble();
      this.autosave();
      if (this.context.player) {
        this.context.player.inputBuffer = [];
        this.context.player.walkPath = [];
      }
      this.activePointers.clear();
      this.lastPinchDist = 0;
      this.panning = false;
      this.context.panning = false;
      this.context.pinching = false;
      return;
    }

    this.turnManager.update(this.context.entities);
    if (this.context.pendingFall) {
      this.resolveFall();
      return;
    }
    if (this.canFetch()) return this.fetchHero();
    this.checkStairs();
    this.checkPortalHint();
    this.refreshFovIfNeeded();
    updateTargetTelegraphs(this, this.context.entities, this.context.map, this.visible);
    updateMonsterStatusVisuals(this, this.context.entities, this.time.now);
    this.paintDungeonLight(false);
    this.updateGateParticles();
    updateMonsterSleepVisuals(this, this.context.entities, this.time.now);
    updateSurpriseVisuals(this, this.context, this.time.now);

    // Fast-forward animations while the player is waiting on buffered input.
    const p = this.context.player;
    this.tweens.timeScale = p && p.inputBuffer && p.inputBuffer.length > 0 ? 2 : 1;

    this.updateCursor();
    this.autosave();
  }

  private paintDungeonLight(paused: boolean) {
    const hero = this.context.player;
    this.dungeonLighting?.update(this.context, dungeon.getCurrentLevel(), terrainFor(this.context),
      !!hero && hasEffect(hero, 'torch'), paused);
  }

  private decodeRun(): RunState {
    return decodeRunSave(this.context.savedRun!, this.context);
  }

  private installAutosave() {
    const flush = () => this.autosave(true);
    const hidden = () => { if (document.visibilityState === 'hidden') flush(); };
    this.context.saveNow = flush;
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hidden);
    this.events.once('shutdown', () => {
      flush();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hidden);
      this.context.saveNow = undefined;
    });
    flush();
  }

  private autosave(force = false) {
    const context = this.context;
    // Animation callbacks may still land attacks or drops. Keep the previous
    // complete checkpoint rather than persisting a half-applied action.
    if (this.fetching || this.ended || !context.player || context.player.healthPoints <= 0 || context.pendingFall ||
        (context.pendingTrapArrows ?? 0) > 0 ||
        context.entities.some(entity => entity.moving)) return;
    const now = performance.now();
    if (!force && this.lastSaveTime === context.simulationTime && now - this.lastSaveCheck < 250) return;
    this.lastSaveCheck = now;
    this.lastSaveTime = context.simulationTime ?? 0;
    try {
      this.saveFloor();
      const graph = encodeGraph({ player: context.player, floors: this.floors,
        floor: context.floor, kills: context.kills, messages: context.messages, shops: context.shops,
        shoeShopFloor: context.shoeShopFloor,
        time: this.turnManager.time, nextTick: this.turnManager.nextTick,
        knowledge: saveConsumableKnowledge(context),
        bossesSlain: context.bossesSlain ?? new Set(),
        // The run's one chasm floor rides in the save so a reload cannot roll a
        // second chasm room onto a floor that has not been built yet.
        dogsFetchedHero: context.dogsFetchedHero,
        dogReturnPending: this.dogReturnPending,
        chasmRoomFloor: context.chasmRoomFloor,
        // Items still falling toward a lower floor survive the checkpoint.
        chasmFallen: context.chasmFallenItems ?? new Map() }, saveRegistry);
      const serialized = JSON.stringify(graph);
      if (serialized === this.lastSaveGraph) return;
      if (!writeRunSave({ version: 2, heroClass: context.heroClass, floor: context.floor,
          savedAt: new Date().toISOString(), graph })) throw new Error('Browser storage unavailable');
      this.lastSaveGraph = serialized;
      context.onSaveStatus?.('Progress saved automatically on this browser.');
    } catch (error) {
      console.warn('Rogue0 autosave failed', error);
      context.onSaveStatus?.('Progress could not be saved. Browser storage may be full or blocked.');
    }
  }

  private updateCursor(): void {
    const ctx = this.context;
    if (!ctx.map) return;

    const active = ctx.inspectMode || ctx.throwMode || ctx.terrainActionMode;
    this.cursor.clear();
    if (!active) return;

    if (ctx.cursorX === undefined || ctx.cursorY === undefined) {
      ctx.cursorX = ctx.player?.x;
      ctx.cursorY = ctx.player?.y;
    }

    const x = ctx.cursorX;
    const y = ctx.cursorY;
    if (x === undefined || y === undefined) return;

    // Wands may be aimed past the edge of sight, so keep the cursor visible
    // even on an unlit tile; dim it to show that it lies outside current FOV.
    const inSight = this.visible.has(`${x},${y}`);
    const wx = ctx.map.tileToWorldX(x)!;
    const wy = ctx.map.tileToWorldY(y)!;
    const color = ctx.throwMode || ctx.terrainActionMode ? 0xff6a6a : 0xf0b429;
    this.cursor.lineStyle(2, color, inSight ? 1 : 0.4);
    this.cursor.strokeRect(wx + 1, wy + 1, 14, 14);
    this.cursor.fillStyle(color, inSight ? 0.18 : 0.08);
    this.cursor.fillRect(wx, wy, 16, 16);
  }

  private setupFloor(
    floor: number,
    levelArray: number[][],
    spawn: { x: number; y: number },
    stairs?: { x: number; y: number },
    restored?: SavedFloor
  ) {
    const tiles = terrainFor(this.context);
    clearMonsterSleepVisuals(this);
    clearMonsterStatusVisuals(this);
    clearSurpriseVisuals(this);
    clearGrassBurns(this);
    clearHeroBurning(this);
    clearHeroChilled(this);
    clearHeroLevitating(this);
    clearHeroHaste(this);
    clearHeroBerserk(this);
    clearWandZaps(this);
    clearWandFusionVisuals(this);
    clearWandFactoryVisuals(this);
    clearTargetTelegraphs(this);
    this.dungeonLighting?.hide();
    this.context.floor = floor;
    this.context.onDepthReached?.(Math.max(floor, ...this.floors.keys()));
    // A restored floor brings its own chasm-room population back from the
    // save; the generation-time room only describes the floor being built.
    if (restored) {
      this.chasmRoom = undefined;
      this.floorRooms = restored.rooms ?? [];
    }
    this.context.poisonClouds = restoreGas(restored?.poisonClouds,
      restored ? (this.context.simulationTime ?? 0) - restored.savedAt : 0);
    // Ice clocks pause while their floor is inactive, like gas and effects.
    if (restored) {
      shiftIceMeltTimers(this.context, (this.context.simulationTime ?? 0) - restored.savedAt);
      dungeon.shiftGrassFireTimers?.(this.context, (this.context.simulationTime ?? 0) - restored.savedAt);
    }
    this.resizeCamera();
    this.stairsHinted = false;
    this.portalHinted = false;

    this.seen = restored?.seen ?? [];
    this.visible = new Set();
    this.lastFovX = undefined;
    this.lastFovY = undefined;

    const player = this.context.player!;
    const kept = new Set([player, ...player.getAllItems()]);

    // Drop everything from the previous floor except the player and its gear.
    for (const entity of this.context.entities) {
      if (!kept.has(entity)) {
        if (entity.sprite) this.tweens.killTweensOf(entity.sprite);
        entity.sprite?.destroy();
        entity.sprite = undefined;
      }
    }

    this.context.entities = [player, ...player.getAllItems()];

    // The scheduler resets readiness below; floor changes do not tick suppression
    // or cooldowns without any elapsed simulation time.
    player.walkPath = [];
    player.inputBuffer = [];

    this.placePlayer(spawn.x, spawn.y);

    const stairsPos =
      stairs ??
      findFarthestWalkable(levelArray, spawn.x, spawn.y, MAX_VISIBLE_X, (x, y) =>
        tiles.getFeature(x, y) === "chasm");
    this.context.stairsX = stairsPos.x;
    this.context.stairsY = stairsPos.y;
    const up = restored?.up ?? spawn;
    this.context.upstairsX = up.x;
    this.context.upstairsY = up.y;
    this.renderStairs(stairsPos.x, stairsPos.y);
    this.labBackdrop?.floor.destroy();
    this.labBackdrop?.cradle.destroy();
    this.labBackdrop = floor === 0 ? createLabBackdrop(this) : undefined;
    if (isWandFactoryFloor(floor)) {
      createWandFactoryVisuals(this, bossArenaRoom(
        levelArray[0]?.length ?? 80, levelArray.length ?? 50, floor), this.context.map);
    }

    // Also adds missing portals to already-visited store floors in older saves.
    this.context.shop = this.context.shops?.get(floor);
    const portalFeatures = tiles.snapshot();
    this.context.portal = placeStorePortal(floor, levelArray, portalFeatures, up, {
      avoid: [up, { x: spawn.x, y: spawn.y }, { x: stairsPos.x, y: stairsPos.y }]
    });
    if (this.context.portal) {
      tiles.restore(portalFeatures);
      // The map tile stays floor (the door is a prop), but actors route around
      // it. A fresh floor builds its path grid before this placement.
      dungeon.getPathGrid()?.setWalkableAt(this.context.portal.x, this.context.portal.y, false);
    }
    this.syncFeatures();

    if (restored) {
      for (const entity of restored.entities) {
        if (entity.type !== 'item' && entity.healthPoints > 0) {
          const spot = restoredActorAnchor(levelArray, entity, this.context.entities, MAX_VISIBLE_X, tiles);
          if (spot) {
            entity.x = spot.x;
            entity.y = spot.y;
          }
        }
        const pausedTime = (this.context.simulationTime ?? 0) - restored.savedAt;
        for (const effect of entity.effects) {
          if (effect.nextTick !== undefined) effect.nextTick += pausedTime;
        }
        entity.init(this.context, entity.x, entity.y);
        this.context.entities.push(entity);
      }
    } else if (floor === 0) {
      // The hero already knows the lab. Keep a single ring of walls around
      // the two rooms in memory even where the cell corners interrupt sight.
      this.seen = levelArray.map((row, y) => row.map((_, x) =>
        levelArray.slice(Math.max(0, y - 1), y + 2).some(neighbour =>
          neighbour.slice(Math.max(0, x - 1), x + 2).includes(0))));
      this.openCell();
    } else if (this.context.scenario) {
      this.spawnScenarioContent(floor, levelArray, spawn);
    } else {
      this.spawnFloorContent(floor, levelArray, spawn);
    }
    if (!restored && this.context.scenario) this.applyScenarioSetup(levelArray, spawn);

    // A chasm is a chute: anything that fell in on the floor above lands at a
    // random walkable spot here, clear of the stairs and generated content.
    const reserved = new Set<string>();
    for (const entity of this.context.entities) {
      if (entity.x !== undefined && entity.y !== undefined) {
        reserveFootprint(reserved, actorFootprint(entity), entity.x, entity.y);
      }
    }
    for (const spot of [[this.context.stairsX, this.context.stairsY],
      [this.context.upstairsX, this.context.upstairsY]]) {
      if (spot[0] !== undefined && spot[1] !== undefined) reserved.add(`${spot[0]},${spot[1]}`);
    }
    // Loot dropped into the chasm above must not land on the chasm room's
    // island: that reward stays the chest the room placed there.
    this.reserveChasmRoomTiles(reserved);
    for (const item of placeChasmFallen(this.context, levelArray, reserved, MAX_VISIBLE_X)) {
      dungeon.log(this.context, `${item.displayName} lies on the floor, fallen from the chasm above.`);
    }

    // A Maw arena with no Writhing Maw (a legacy save or an authored scenario)
    // was cleared before this rule existed. Never seal it behind an absent
    // boss. The Wand Factory has no Boss entity on purpose and no seal at
    // all; an empty factory simply means Dwij is listening.
    if (isMawFloor(floor) && !this.context.entities.some(entity => entity instanceof Boss)) {
      if (!this.context.bossesSlain) this.context.bossesSlain = new Set();
      this.context.bossesSlain.add(floor);
    }
    if (isWandFactoryFloor(floor) && !hasLivingHostiles(this.context)) {
      this.wakeDwijToListening();
    }

    const returningWithDogs = this.finishDogReturn();
    this.turnManager.reset(this.context.entities, !!restored || floor > 0);
    this.recomputeFOV();
    // Older saves and saves from before this guard can contain a cleared floor.
    // Refill it on arrival rather than leaving the player with nothing to fight.
    if (restored && floor !== 0 && !returningWithDogs) this.reinforceEmptyFloor();
    this.events.emit("floor-changed", { floor });
  }

  private openCell(): void {
    // Only the sliding panel is temporary. It retracts behind the fixed bars
    // and never reappears after a reload or a trip back upstairs.
    this.context.cellOpening = true;
    const y = CELL_EXIT.y * 16;
    const panel = this.add.sprite(CELL_EXIT.x * 16, y, 'cellBars', 0);
    panel.scale = 0.5;
    panel.setOrigin(0, actorOriginY(panel.height * panel.scale)).setDepth(worldDepth(y, 'terrain'));
    this.tweens.add({ targets: panel, x: panel.x - 16, delay: 200, duration: 600,
      ease: 'Sine.easeInOut', onStart: () => sfx.gateRise(1), onComplete: () => {
        panel.destroy();
        this.context.cellOpening = false;
      } });
    dungeon.log(this.context, 'The bars slide aside. Walk into the scientist in the white coat or tap them to talk.');
  }

  private generateLevel(floor = 1): {
    levelArray: number[][];
    spawn: { x: number; y: number };
    stairs: { x: number; y: number };
  } {
    const tiles = terrainFor(this.context);
    const chasmRoomFloor = this.context.chasmRoomFloor ??= pickChasmRoomFloor();
    const generated = generateMap(floor, chasmRoomFloor);
    this.floorRooms = generated.rooms;
    this.secretRoom = generated.secretRoom;
    this.chasmRoom = generated.chasmRoom;
    this.bossArena = generated.bossArena;
    const levelArray = generated.map;

    // A run promises one chasm room. If the floor chosen for it could not fit
    // the chamber, hand the promise to the next candidate floor rather than
    // silently losing the dungeon's chasm lesson.
    if (floor === chasmRoomFloor && !generated.chasmRoom) {
      const next = CHASM_ROOM_FLOORS.find(candidate => candidate > floor);
      if (next !== undefined) this.context.chasmRoomFloor = next;
    }

    this.applyFeatures(generated.features);

    const spawnRoom =
      generated.rooms.find((r) => r.cx < MAX_VISIBLE_X) ?? generated.rooms[0];
    const spawn = generated.spawn ?? (spawnRoom
      ? { x: spawnRoom.cx, y: spawnRoom.cy }
      : this.findSpawn(levelArray));
    // A boss arena states its exit, so the stairs sit in the hall itself rather
    // than in the stub of the hidden branch above the north wall.
    const stairs = generated.stairs ?? findFarthestWalkable(
      levelArray, spawn.x, spawn.y, MAX_VISIBLE_X,
      (x, y) => tiles.getFeature(x, y) === "chasm");

    // Spawn and stairs must never sit on a terrain feature.
    tiles.clearFeature(spawn.x, spawn.y);
    tiles.clearFeature(stairs.x, stairs.y);

    return { levelArray, spawn, stairs };
  }

  private resolveFall() {
    if (!this.context.pendingFall) {
      this.context.pendingBlinkFall = false;
      return;
    }
    const player = this.context.player;
    // A pushed/falling hero is still travelling to (or dropping through)
    // the chasm tile on screen. Descending now would cut straight to the
    // floor below before the push or fall could be seen; retry next frame.
    if (player?.moving) return;
    this.context.pendingFall = false;
    const blinkFall = this.context.pendingBlinkFall === true;
    this.context.pendingBlinkFall = false;
    this.context.terrainActionMode = false;
    if (!player || player.healthPoints <= 0 || this.ended) return;
    player.inputBuffer = [];
    player.walkPath = [];
    player.cancelThrow();
    if (bossSealsFloor(this.context)) {
      player.actionReady = true;
      dungeon.log(this.context, blinkFall
        ? "The Writhing Maw's seal repels the Stone of Blink."
        : "The Writhing Maw's seal holds you above the abyss.");
      return;
    }
    if (this.context.floor >= this.context.maxFloor) {
      if (blinkFall) {
        dungeon.log(this.context, "The Stone of Blink vanishes into the abyss. There is no floor below.");
        return;
      }
      dungeon.log(this.context, "You fall into the abyss. There is no floor below!");
      player.takeDamage(player.healthPoints);
      if (player.healthPoints <= 0) removeEntity(this.context, player);
      return;
    }
    if (blinkFall) {
      // The stone is consumed by the throw; the hero is carried through the
      // chasm unharmed and set down at a random walkable spot below.
      this.context.onSound?.('fall');
      this.descend('fall');
      if (this.ended) return;
      const tile = player.x !== undefined && player.y !== undefined
        ? dungeon.randomWalkableTile(this.context, player.x, player.y)
        : null;
      if (tile) this.placePlayer(tile.x, tile.y);
      dungeon.log(this.context,
        `The Stone of Blink carries you unharmed to floor ${this.context.floor}.`);
      return;
    }
    const damage = Math.max(1, Math.ceil(player.maxHealthPoints * FALL_DAMAGE_FRACTION));
    this.descend('fall');
    dungeon.log(this.context,
      `You fall to floor ${this.context.floor} and take ${damage} damage! Your wounds will keep bleeding.`);
    player.takeDamage(damage);
    if (player.healthPoints <= 0) {
      removeEntity(this.context, player);
      return;
    }
    // The effect ticks on the new floor: `pendingFall` holds the scheduler
    // until descend() has finished building/restoring it. Deeper floors leave
    // wounds that bite harder.
    applyEffect(player, createWoundedEffect(
      FALL_WOUND_DURATION, woundDamageForFloor(this.context.floor)));
  }

  private descend(via: 'stairs' | 'fall' = 'stairs') {
    if (this.ended) return;

    if (bossSealsFloor(this.context)) {
      dungeon.log(this.context, this.context.floor >= this.context.maxFloor
        ? "The Writhing Maw still lives. The dungeon will not release you."
        : "The way down is sealed. Slay the Writhing Maw first.");
      return;
    }

    if (this.context.floor >= this.context.maxFloor) {
      this.events.emit("player-won");
      return;
    }

    this.liquidFlameStairsAccident('down');
    this.saveFloor();
    const next = this.context.floor + 1;
    const saved = this.floors.get(next);
    if (saved) {
      this.restoreFloor(next, saved, saved.up);
      this.resetCameraToPlayer();
      if (via === 'stairs') sfx.stairs();
      dungeon.log(this.context, `You descend to floor ${next}.`);
      return;
    }
    const { levelArray, spawn, stairs } = this.generateLevel(next);

    // Build the tilemap under the new floor's theme, not the floor we just
    // left. setupFloor re-assigns context.floor as well, but dungeon.initialize
    // reads it here to pick the tileset.
    this.context.floor = next;
    dungeon.initialize(this.context, levelArray);
    this.setupFloor(next, levelArray, spawn, stairs);
    this.resetCameraToPlayer();
    if (via === 'stairs') sfx.stairs();
    dungeon.log(this.context, `You descend to floor ${next}.`);
  }

  // A new floor resets any free camera pan from the previous floor and snaps
  // the camera back to follow the player.
  private resetCameraToPlayer(): void {
    const camera = this.cameras?.main;
    const sprite = this.context.player?.sprite;
    if (!camera || !sprite) return;
    this.panning = false;
    this.context.panning = false;
    camera.startFollow(sprite);
  }

  private summonFromTrap(x: number, y: number): boolean {
    const tiles = terrainFor(this.context);
    const context = this.context;
    const map = dungeon.getCurrentLevel();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      const feature = tiles.getFeature(nx, ny);
      if (map[ny]?.[nx] !== 0 || (feature && feature !== "grass" && feature !== "water") ||
          (nx === context.stairsX && ny === context.stairsY) ||
          (nx === context.upstairsX && ny === context.upstairsY) ||
          context.entities.some(e => e.x === nx && e.y === ny)) continue;
      const skeleton = new Skeleton(context, nx, ny);
      skeleton.hearNoise(x, y);
      // Spawn on the current timeline, never with overdue actions from time zero.
      skeleton.nextActionTime = context.simulationTime ?? 0;
      context.entities.push(skeleton);
      return true;
    }
    return false;
  }

  // --- Wand Factory gate decay and distiller production (floor 10) ---
  // Both run off the shared terrain-event channel with gas: nextFactoryEvent
  // schedules a light check at least every world-time unit while the gate is
  // shut, so the distiller notices its tray emptying and a raised gate sinks
  // on schedule even on turns with no other terrain event due.
  private factoryState(): {
    height: number;
    gateTiles: Array<{ x: number; y: number }>;
    gateGlyph?: { x: number; y: number; nextDecayAt?: number };
    tray?: { x: number; y: number; bottleEmptySince?: number; bottleReadyAt?: number };
    statue?: { x: number; y: number; stage: number };
  } | undefined {
    if (this.context.floor !== 10) return undefined;
    const tiles = terrainFor(this.context);
    const state = {
      height: 0,
      gateTiles: [] as Array<{ x: number; y: number }>,
      gateGlyph: undefined as { x: number; y: number; nextDecayAt?: number } | undefined,
      tray: undefined as { x: number; y: number; bottleEmptySince?: number; bottleReadyAt?: number } | undefined,
      statue: undefined as { x: number; y: number; stage: number } | undefined
    };
    tiles.forEachFeature((x, y, tile) => {
      if (tile.feature === 'gate') {
        state.height = Math.max(state.height, tile.gateHeight ?? 0);
        state.gateTiles.push({ x, y });
      } else if (tile.feature === 'glyph' && tile.glyphKind === 'gate') {
        state.gateGlyph = { x, y, nextDecayAt: tile.nextDecayAt };
      } else if (tile.feature === 'distillerTray') {
        state.tray = { x, y, bottleEmptySince: tile.bottleEmptySince, bottleReadyAt: tile.bottleReadyAt };
      } else if (tile.feature === 'statue') {
        state.statue = { x, y, stage: tile.statueState ?? 0 };
      }
    });
    return state.gateTiles.length || state.statue ? state : undefined;
  }

  // The hero cannot ascend from floor 10 while its gate is shut. Dwij's
  // scripted departure in tickDwijDeparture intentionally bypasses this.
  private isFactoryUpstairsLocked(): boolean {
    if (this.context.floor !== 10) return false;
    return factoryUpstairsLocked(this.context.floor, this.factoryState()?.height ?? 0);
  }

  private nextFactoryEvent(): number {
    const state = this.factoryState();
    if (!state) return Infinity;
    // A departing Dwij keeps stepping once per world-time unit even after
    // the gate has locked open and everything else factory-side is done.
    if (state.statue?.stage === 4) return Math.floor(this.context.simulationTime ?? 0) + 1;
    if (state.height >= FACTORY_GATE_MAX_HEIGHT) return Infinity;
    const now = this.context.simulationTime ?? 0;
    let next = Math.floor(now) + 1;
    if (state.height > 0 && state.gateGlyph?.nextDecayAt !== undefined) {
      next = Math.min(next, state.gateGlyph.nextDecayAt);
    }
    if (state.tray?.bottleReadyAt !== undefined) {
      next = Math.min(next, state.tray.bottleReadyAt);
    }
    return next;
  }

  // How full the distiller's picture bottle looks: full while a flask waits
  // in the tray, rising over the refill wait while it stands empty, and
  // empty forever once the gate has locked open.
  private factoryBottleFill(): number | undefined {
    const state = this.factoryState();
    if (!state?.tray) return undefined;
    if (state.height >= FACTORY_GATE_MAX_HEIGHT) return 0;
    const hasFlask = this.context.entities.some(entity =>
      entity.name === LIQUID_FLAME_POTION_NAME && entity.x === state.tray!.x && entity.y === state.tray!.y);
    if (hasFlask) return 1;
    if (state.tray.bottleEmptySince === undefined) return 0;
    const progress = ((this.context.simulationTime ?? 0) - state.tray.bottleEmptySince) / DISTILLER_REFILL_TURNS;
    return Math.max(0, Math.min(1, progress));
  }

  // A soft drip every so often while a bottle is filling in sight.
  private updateDistillerDripSound(): void {
    if (isModalOpen(this.context)) return;
    const state = this.factoryState();
    if (!state?.tray || state.height >= FACTORY_GATE_MAX_HEIGHT) return;
    if (state.tray.bottleEmptySince === undefined) return;
    if (!this.context.visibleTiles.has(`${state.tray.x},${state.tray.y}`)) return;
    const now = this.time.now;
    if (now - this.lastDistillerDrip < 550) return;
    this.lastDistillerDrip = now;
    sfx.distillerDrip();
  }

  private tickFactory(): void {
    const state = this.factoryState();
    if (!state) return;
    const context = this.context;
    const tiles = terrainFor(context);
    const now = context.simulationTime ?? 0;
    let height = state.height;

    if (state.statue?.stage === 4) {
      this.tickDwijDeparture(state.statue);
    }

    if (height >= FACTORY_GATE_MAX_HEIGHT) {
      // Production is over for good once the gate locks open.
      if (state.tray && (state.tray.bottleEmptySince !== undefined || state.tray.bottleReadyAt !== undefined)) {
        tiles.setFeature(state.tray.x, state.tray.y, 'distillerTray', {});
      }
      if (state.gateGlyph?.nextDecayAt !== undefined) {
        tiles.setFeature(state.gateGlyph.x, state.gateGlyph.y, 'glyph', { glyphKind: 'gate' });
      }
      // Opening the gate also unlocks the upstairs; redraw its label once.
      if (this.factoryUpstairsLockedShown && this.context.map &&
          this.context.stairsX !== undefined && this.context.stairsY !== undefined) {
        this.renderStairs(this.context.stairsX, this.context.stairsY);
      }
      return;
    }

    // A raised gate sinks one step per world-time unit the glyph goes unhit,
    // catching up on any steps that fell due while the hero was elsewhere.
    if (height > 0 && state.gateGlyph?.nextDecayAt !== undefined && now >= state.gateGlyph.nextDecayAt) {
      const steps = gateDecaySteps(now, state.gateGlyph.nextDecayAt, height);
      if (steps > 0) {
        height = Math.max(0, height - steps);
        for (const tile of state.gateTiles) {
          tiles.setFeature(tile.x, tile.y, 'gate', { gateHeight: height });
        }
        tiles.setFeature(state.gateGlyph.x, state.gateGlyph.y, 'glyph', {
          glyphKind: 'gate',
          nextDecayAt: height === 0 ? undefined : state.gateGlyph.nextDecayAt + steps
        });
        sfx.gateSink();
        dungeon.onTerrainChanged?.();
      }
    }

    // The distiller: a flask in the tray waits; an empty tray starts a
    // ten-turn bottle, whatever became of the previous flask.
    if (!state.tray) return;
    const tray = tiles.getTileState(state.tray.x, state.tray.y);
    if (!tray || tray.feature !== 'distillerTray') return;
    const hasFlask = context.entities.some(entity =>
      entity.name === LIQUID_FLAME_POTION_NAME && entity.x === state.tray!.x && entity.y === state.tray!.y);
    if (hasFlask) {
      if (tray.bottleEmptySince !== undefined || tray.bottleReadyAt !== undefined) {
        tiles.setFeature(state.tray.x, state.tray.y, 'distillerTray', {});
      }
      return;
    }
    if (tray.bottleEmptySince === undefined) {
      tiles.setFeature(state.tray.x, state.tray.y, 'distillerTray', {
        bottleEmptySince: now,
        bottleReadyAt: distillerReadyAt(now)
      });
      return;
    }
    if (tray.bottleReadyAt !== undefined && now >= tray.bottleReadyAt) {
      const occupied = context.entities.some(entity =>
        entity.type !== 'item' && (entity.healthPoints ?? 0) > 0 &&
        entity.x !== undefined && entity.y !== undefined &&
        footprintContains(actorFootprint(entity), entity.x, entity.y, state.tray!.x, state.tray!.y));
      if (occupied) return;
      context.entities.push(new PotionOfLiquidFlame(context, state.tray.x, state.tray.y));
      tiles.setFeature(state.tray.x, state.tray.y, 'distillerTray', {});
      if (context.visibleTiles.has(`${state.tray.x},${state.tray.y}`)) {
        sfx.flaskReady();
        dungeon.log(context, 'A flask of liquid flame stands in the distiller tray.');
      }
    }
  }

  // Crossing floor 10's stairs in either direction while carrying a pile of
  // liquid flame flasks ends in a tumble: every carried flask shatters and
  // the hero catches fire. Six or fewer crosses safely.
  private liquidFlameStairsAccident(direction: 'down' | 'up'): void {
    const floor = this.context.floor;
    const crossesFactory = direction === 'down'
      ? floor === 10 || floor + 1 === 10
      : floor === 10 || floor - 1 === 10;
    const player = this.context.player;
    if (!crossesFactory || this.ended || !player) return;
    if (!stairsAccidentTriggers(countLiquidFlameFlasks(player.getAllItems()))) return;
    for (const item of player.getAllItems().filter(candidate => candidate.name === LIQUID_FLAME_POTION_NAME)) {
      if (!item.identified) identify(item);
      while (player.getAllItems().includes(item)) player.removeItem(item);
      removeEntity(this.context, item);
    }
    applyEffect(player, createBurningEffect(12));
    sfx.stairsCrash();
    dungeon.log(this.context, direction === 'down'
      ? 'Going down the stairs, a flask of liquid flame falls from your backpack. You fall down the stairs, shattering your liquid flame flasks!'
      : 'Going up the stairs, a flask of liquid flame falls from your backpack. You tumble on the steps, shattering your liquid flame flasks!');
  }

  private reinforcementActor(kind: ReinforcementKind, x: number, y: number): Monster {
    const context = this.context;
    switch (kind) {
      case "goblin": return new Goblin(context, x, y);
      case "swarm": return new SwarmOfFlies(context, x, y);
      case "frog": return new DeadlyFrog(context, x, y);
      case "quloptsh": return new Quloptsh(context, x, y);
      case "ghoul": return new Ghoul(context, x, y);
      case "brute": return new Brute(context, x, y);
      case "cultist": return new Cultist(context, x, y);
      case "wraith": return new Wraith(context, x, y);
      case "elemental": return this.elementalActor(x, y);
      case "firePotionThrower": return new FirePotionThrower(context, x, y);
      default: return new Skeleton(context, x, y);
    }
  }

  private elementalActor(x: number, y: number): Monster {
    const kinds = elementalKindsForFloor(this.context.floor);
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const Elemental = { fire: FireElemental, ice: IceElemental, shock: ShockElemental }[kind];
    return new Elemental(this.context, x, y);
  }

  private handleMonsterRemoved(entity: Entity, reinforce: boolean): void {
    if (entity instanceof Boss) this.markBossSlain();
    else if (isWandFactoryFloor(this.context.floor) && !hasLivingHostiles(this.context)) {
      // No seal to lift on the factory floor; the last death only wakes Dwij
      // to listening (and the gate, not this, locks the way down).
      this.wakeDwijToListening();
    }
    if (reinforce && !this.ended) this.reinforceEmptyFloor();
  }

  // With the last hostile dead the stone shifts: Dwij is listening, and his
  // glyph will wake him once he has spoken. Heard across the hall.
  private wakeDwijToListening(): void {
    const tiles = terrainFor(this.context);
    let woke = false;
    tiles.forEachFeature((x, y, tile) => {
      if (tile.feature === 'statue' && (tile.statueState ?? 0) === 0) {
        tiles.setFeature(x, y, 'statue', { statueState: 1 });
        woke = true;
      }
    });
    if (woke) {
      this.syncFeatures();
      sfx.stoneGrind();
      dungeon.log(this.context, 'Somewhere in the south-west of the hall, stone grinds against stone.');
    }
  }

  private markBossSlain(): void {
    const context = this.context;
    const floor = context.floor;
    if (!context.bossesSlain) context.bossesSlain = new Set();
    context.bossesSlain.add(floor);
    if (floor >= context.maxFloor) {
      dungeon.log(context, "The Writhing Maw falls. You have conquered the dungeon!");
      this.events.emit("player-won");
      return;
    }
    dungeon.log(context, "The Writhing Maw falls. The way down is no longer sealed.");
    if (context.stairsX !== undefined && context.stairsY !== undefined) {
      this.renderStairs(context.stairsX, context.stairsY);
    }
  }

  // A floor never stays empty. The death that removes the last monster draws a
  // small wave onto distant walkable tiles, preferably outside the hero's view.
  private reinforceEmptyFloor(): void {
    const context = this.context;
    if (this.ended || !context.player) return;
    // A boss floor stays empty once the Writhing Maw falls: the arena is never
    // repopulated behind the hero's back, matching its generated population.
    if (isBossFloor(context.floor)) return;
    const level = dungeon.getCurrentLevel();
    if (!level?.length) return;

    const exclude = new Set<string>();
    for (const entity of context.entities) {
      if (entity.x !== undefined && entity.y !== undefined) exclude.add(`${entity.x},${entity.y}`);
    }
    if (context.stairsX !== undefined && context.stairsY !== undefined) {
      exclude.add(`${context.stairsX},${context.stairsY}`);
    }
    if (context.upstairsX !== undefined && context.upstairsY !== undefined) {
      exclude.add(`${context.upstairsX},${context.upstairsY}`);
    }
    // Never repopulate the chasm room: its island is meant to be empty of
    // pursuers and its band is the only clean path to the guaranteed potion.
    this.reserveChasmRoomTiles(exclude);

    const candidates = randomWalkableTiles(
      level,
      Number.MAX_SAFE_INTEGER,
      exclude,
      MAX_VISIBLE_X,
      terrainFor(context)
    );
    // Do not drop a wave into an active gas cloud: exposure deaths would just
    // trigger another wave and could keep the scheduler cycling.
    const gasTiles = new Set((context.poisonClouds ?? []).map(cloud => `${cloud.x},${cloud.y}`));
    const spawned = reinforceFloor(context, candidates, (kind, x, y) => {
      const monster = this.reinforcementActor(kind, x, y);
      // Join the current timeline instead of arriving with overdue actions.
      monster.nextActionTime = context.simulationTime ?? 0;
      context.entities.push(monster);
    }, {
      floor: context.floor,
      // Bigger floors draw bigger reinforcement waves.
      floorTiles: level[0].length * level.length,
      blocked: (x, y) => gasTiles.has(`${x},${y}`),
    });

    if (spawned === 1) {
      dungeon.log(context, "Something stirs in the darkness elsewhere on this floor.");
    }
  }

  private saveFloor() {
    const player = this.context.player!;
    const carried = new Set([player, ...player.getAllItems()]);
    const features = terrainFor(this.context).snapshot();
    this.floors.set(this.context.floor, {
      rooms: this.floorRooms,
      savedAt: this.context.simulationTime ?? 0,
      poisonClouds: (this.context.poisonClouds ?? []).map(cloud => ({ ...cloud })),
      map: dungeon.getCurrentLevel().map(row => [...row]),
      seen: this.seen.map(row => [...(row ?? [])]), features,
      entities: this.context.entities.filter(entity => !carried.has(entity)),
      up: { x: this.context.upstairsX!, y: this.context.upstairsY! },
      down: { x: this.context.stairsX!, y: this.context.stairsY! }
    });
  }

  private restoreFloor(floor: number, saved: SavedFloor, arrival: { x: number; y: number }) {
    this.applyFeatures(saved.features);
    // dungeon.initialize chooses the tileset from context.floor, so switch to
    // the restored floor before rebuilding the tilemap.
    this.context.floor = floor;
    dungeon.initialize(this.context, saved.map);
    this.setupFloor(floor, saved.map, arrival, saved.down, saved);
  }

  private checkPortalHint(): void {
    const portal = this.context.portal, player = this.context.player;
    if (!portal || this.portalHinted || !player || player.x === undefined || player.y === undefined ||
        Math.max(Math.abs(player.x - portal.x), Math.abs(player.y - portal.y)) !== 1 ||
        !this.visible.has(`${portal.x},${portal.y}`)) return;
    this.portalHinted = true;
    dungeon.log(this.context, terrainFor(this.context).getTileState(portal.x, portal.y)?.portal === 'open'
      ? 'The open doorway swirls with another place. Move toward it again to enter the store.'
      : 'A strange door stands here. Move toward it to open it.');
  }

  private tryStoreDoor(x: number, y: number): boolean {
    const context = this.context, portal = context.portal, player = context.player;
    if (!portal || x !== portal.x || y !== portal.y) return false;
    const adjacent = player !== undefined && player.x !== undefined && player.y !== undefined &&
      Math.max(Math.abs(player.x - x), Math.abs(player.y - y)) === 1;
    if (this.ended || isModalOpen(context) || !player?.canAct() || !adjacent ||
        context.pendingFall || (context.pendingTrapArrows ?? 0) > 0 ||
        context.entities.some(entity => entity.moving)) return true;
    const terrain = terrainFor(context);
    player.inputBuffer = []; player.walkPath = []; player.walkTargetEntity = undefined;
    if (terrain.getTileState(x, y)?.portal !== 'open') {
      terrain.setFeature(x, y, 'portal', { portal: 'open' });
      context.onSound?.('storeDoor');
      this.syncFeatures();
      dungeon.log(context, 'The strange door opens, revealing a swirling portal. Move toward it again to enter.');
      player.spendTurn('openDoor');
      return true;
    }
    ensureShopState(context);
    player.exitCursorModes();
    context.storeOpen = true;
    context.onStoreOpenChange?.(true);
    context.saveNow?.();
    this.scene.sleep('ui-scene');
    this.scene.launch('store-scene');
    this.scene.bringToTop('store-scene');
    this.scene.pause();
    return true;
  }

  // Talking is free. The first handoff uses the ordinary equip action.
  private tryTalk(x: number, y: number): boolean {
    const context = this.context;
    const tile = terrainFor(context).getTileState(x, y);
    if (tile?.feature !== 'statue' && tile?.feature !== 'scientist') return false;
    const player = context.player;
    const adjacent = player !== undefined && player.x !== undefined && player.y !== undefined &&
      Math.max(Math.abs(player.x - x), Math.abs(player.y - y)) === 1;
    if (this.ended || context.dialog || isModalOpen(context) || !player?.canAct() || !adjacent ||
        context.pendingFall || (context.pendingTrapArrows ?? 0) > 0 ||
        context.entities.some(entity => entity.moving)) return true;
    player.inputBuffer = []; player.walkPath = []; player.walkTargetEntity = undefined;
    const stage = tile.statueState ?? 0;
    if (tile.feature === 'scientist') {
      context.dialog = startDialogue(scientistDialog(player.heroNumber, player.receivedLabDagger));
    } else if (stage === 1) {
      context.dialog = startDialogue(DWIJ_STORY_DIALOG);
    } else if (stage === 3) {
      context.dialog = startDialogue(DWIJ_AWAKENING_DIALOG);
    } else if (stage === 0) {
      sfx.stoneBump();
    }
    if (context.dialog) {
      sfx.dialogPop();
      this.syncDialogBubble();
    }
    return true;
  }

  private advanceDialog(): void {
    const dialog = this.context.dialog;
    if (!dialog) return;
    const result = advanceDialogue(dialog);
    if (result.completed) return this.finishDialog();
    this.context.dialog = result.dialog;
    sfx.dialogTick();
    this.syncDialogBubble();
  }

  private finishDialog(): void {
    const dialog = this.context.dialog;
    if (!dialog) return;
    this.context.dialog = undefined;
    if (dialog.scriptId === 'dog-fetch') {
      const resume = this.onDogDialogClosed;
      this.onDogDialogClosed = undefined;
      this.syncDialogBubble();
      resume?.();
      return;
    }
    if (dialog.scriptId === 'lab-scientist') this.giveStartingDagger();
    else this.finishDwijDialog(dialog.scriptId);
    this.syncDialogBubble();
  }

  private giveStartingDagger(): void {
    const player = this.context.player!;
    if (player.receivedLabDagger) return;
    const dagger = TieredWeapon.startingDagger(this.context);
    if (!player.addItem(dagger)) return;
    player.receivedLabDagger = true;
    // A hero who bypassed the lab may already be wielding better gear.
    if (!player.weapon) player.equipItem(dagger);
    else dungeon.log(this.context, 'You put the dagger in your backpack.');
  }

  // Finishing (or skipping) Dwij's story leaves him spoken-to and his glyph
  // ready; finishing the awakening talk sets him walking to the upstairs.
  private finishDwijDialog(scriptId: string): void {
    const tiles = terrainFor(this.context);
    let statue: { x: number; y: number; stage: number } | undefined;
    tiles.forEachFeature((x, y, tile) => {
      if (tile.feature === 'statue') statue = { x, y, stage: tile.statueState ?? 0 };
    });
    if (!statue) return;
    if (scriptId === DWIJ_STORY_DIALOG.id && statue.stage === 1) {
      tiles.setFeature(statue.x, statue.y, 'statue', { statueState: 2 });
      this.syncFeatures();
    } else if (scriptId === DWIJ_AWAKENING_DIALOG.id && statue.stage === 3) {
      tiles.setFeature(statue.x, statue.y, 'statue', { statueState: 4 });
      this.syncFeatures();
    }
  }

  // World art anchored beside the speaker; the UI scene only forwards keys.
  private syncDialogBubble(): void {
    const context = this.context;
    const dialog = context.dialog;
    const map = context.map;
    if (!dialog || !map) {
      this.dialogBubble?.setVisible(false);
      this.dialogBubbleBounds = undefined;
      return;
    }
    let speaker: { x: number; y: number } | undefined;
    terrainFor(context).forEachFeature((x, y, tile) => {
      if (tile.feature === 'statue' || tile.feature === 'scientist') speaker = { x, y };
    });
    const line = dialog.lines[dialog.index];
    if (!speaker || !line) {
      this.dialogBubble?.setVisible(false);
      this.dialogBubbleBounds = undefined;
      return;
    }
    if (!this.dialogBubble) {
      const container = this.add.container(0, 0).setDepth(290);
      const graphics = this.add.graphics();
      const fontSize = isTouchFirstDevice() ? '9.6px' : '12px';
      const text = this.add.text(0, 0, '', {
        fontFamily: 'monospace', fontSize, color: '#f2ead8',
        wordWrap: { width: 216 }
      });
      const hint = this.add.text(0, 0, '▸', {
        fontFamily: 'monospace', fontSize, color: '#e3b969'
      });
      container.add([graphics, text, hint]);
      this.dialogBubble = container;
      this.dialogBubbleGraphics = graphics;
      this.dialogBubbleText = text;
      this.dialogBubbleHint = hint;
    }
    const text = this.dialogBubbleText!;
    const tileX = map.tileToWorldX(speaker.x)!;
    const tileY = map.tileToWorldY(speaker.y)!;
    const view = this.cameras.main.worldView;
    // Re-wrap to the visible world width before measuring: in phone portrait
    // the visible world is narrower than the bubble's natural width, so the
    // text must break onto more lines instead of running off the edge.
    text.setWordWrapWidth(dialogBubbleWrapWidth(view.width));
    text.setText(`${line.speaker}\n${line.text}`);
    const layout = layoutDialogBubble({
      view: { x: view.x, y: view.y, width: view.width, height: view.height },
      anchorX: tileX + 8,
      anchorY: tileY,
      textWidth: text.width,
      textHeight: text.height
    });
    const { w, h } = layout;
    const bx = layout.x;
    const by = layout.y;
    const g = this.dialogBubbleGraphics!;
    g.clear();
    g.fillStyle(0x181923, 0.94);
    g.lineStyle(2, 0xe3b969, 1);
    if (layout.tailBelow) {
      g.fillTriangle(layout.tailX - 6, h - 1, layout.tailX + 6, h - 1, layout.tailX, h + 8);
    } else {
      g.fillTriangle(layout.tailX - 6, 1, layout.tailX + 6, 1, layout.tailX, -8);
    }
    g.fillRoundedRect(0, 0, w, h, 6);
    g.strokeRoundedRect(0, 0, w, h, 6);
    text.setPosition(8, 8);
    // The hint marks the bubble itself as the tap target (there is no Enter
    // key on a phone); on the last line the same tap closes instead.
    const hint = this.dialogBubbleHint;
    if (hint) {
      hint.setText(dialog.index >= dialog.lines.length - 1 ? '▸ tap' : '▸');
      // Share the speaker heading, never the last line of wrapped dialogue.
      hint.setPosition(w - hint.width - 8, 8);
    }
    this.dialogBubble.setPosition(bx, by);
    this.dialogBubble.setVisible(true);
    this.dialogBubbleBounds = { x: bx, y: by, w, h };
  }

  // Idle polish: glyph runes pulse dim/lit and a living Dwij breathes.
  // Frames only — no game state, and frozen naturally while time is frozen.
  private updateFactoryIdleVisuals(): void {
    if (this.context.floor !== 10) return;
    const tiles = terrainFor(this.context);
    let gateHeight = 0;
    let statueStage = 0;
    tiles.forEachFeature((_x, _y, tile) => {
      if (tile.feature === 'gate') gateHeight = Math.max(gateHeight, tile.gateHeight ?? 0);
      if (tile.feature === 'statue') statueStage = tile.statueState ?? 0;
    });
    const litPhase = Math.floor(this.time.now / 650) % 2 === 0;
    tiles.forEachFeature((x, y, tile) => {
      const sprite = this.featureSprites?.get(`${x},${y}`);
      if (!sprite) return;
      if (tile.feature === 'glyph' && tile.glyphKind === 'gate') {
        sprite.setFrame(`${litPhase ? (FACTORY_GATE_MAX_HEIGHT + 1) + gateHeight : gateHeight}`);
      } else if (tile.feature === 'glyph' && tile.glyphKind === 'statue') {
        const lit = statueStage >= 2 && statueStage < 5;
        sprite.setFrame(`${(FACTORY_GATE_MAX_HEIGHT + 1) * 2 + (lit && litPhase ? 1 : 0)}`);
      } else if (tile.feature === 'statue' && statueStage >= 3 && statueStage < 5) {
        sprite.setFrame(litPhase ? '2' : '1');
      }
    });
  }

  // Impact chips and shakes for gate/statue glyph hits. Pure presentation:
  // particles are world-space pixels with real-time lifetimes, spawned by
  // the impact callback and stepped in the non-modal update.
  private spawnGateImpact(x: number, y: number, kind: 'rise' | 'short' | 'lock' | 'wake'): void {
    const map = this.context.map;
    if (!map) return;
    if (!this.gateParticleGraphics) {
      this.gateParticleGraphics = this.add.graphics().setDepth(290);
    }
    const palette = kind === 'wake'
      ? [0xa9adb5, 0x53c2b8, 0xe3b969]
      : kind === 'short'
        ? [0x7a7d84, 0xa9adb5]
        : [0xffcd64, 0xf4742c, 0xd8dde2];
    const count = kind === 'lock' ? 18 : kind === 'wake' ? 16 : kind === 'rise' ? 10 : 5;
    const cx = map.tileToWorldX(x)! + 8;
    const cy = map.tileToWorldY(y)! + 8;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399963;
      const speed = 0.018 + (i % 4) * 0.009;
      this.gateParticles.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.02,
        age: 0, life: 260 + (i % 5) * 40,
        color: palette[i % palette.length], size: i % 3 === 0 ? 2 : 1
      });
    }
    this.lastGateParticleTime = this.time.now;
    // Shake the struck row: the gate tiles, or Dwij's statue when waking him.
    const tiles = terrainFor(this.context);
    tiles.forEachFeature((tx, ty, tile) => {
      const shouldShake = kind === 'wake' ? tile.feature === 'statue' : tile.feature === 'gate';
      if (!shouldShake) return;
      const sprite = this.featureSprites?.get(`${tx},${ty}`);
      if (!sprite) return;
      const baseX = map.tileToWorldX(tx)!;
      sprite.x = baseX + 2;
      this.tweens.killTweensOf(sprite);
      this.tweens.add({ targets: sprite, x: baseX, duration: 120, ease: 'Quad.easeOut' });
    });
  }

  private updateGateParticles(): void {
    if (!this.gateParticleGraphics) return;
    const now = this.time.now;
    const dt = Math.max(0, Math.min(50, now - this.lastGateParticleTime));
    this.lastGateParticleTime = now;
    const g = this.gateParticleGraphics;
    g.clear();
    if (!this.gateParticles.length) return;
    this.gateParticles = this.gateParticles.filter(particle => particle.age < particle.life);
    for (const particle of this.gateParticles) {
      particle.age += dt;
      particle.vy += 0.00012 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      const alpha = Math.max(0, 1 - particle.age / particle.life);
      g.fillStyle(particle.color, alpha);
      g.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
  }

  // Dwij's departure: one tile per factory tick along a shortest open route
  // to the upstairs tile. Arriving there he disappears, as if climbing up.
  // A blocked next tile (often the player following him) makes him wait.
  private tickDwijDeparture(statue: { x: number; y: number }): void {
    const context = this.context;
    const tiles = terrainFor(context);
    const targetX = context.upstairsX, targetY = context.upstairsY;
    if (targetX === undefined || targetY === undefined) return;
    const level = context.currentLevel ?? dungeon.getCurrentLevel();
    if (!level?.length) return;
    const occupied = (x: number, y: number): boolean => context.entities.some(entity =>
      entity.type !== 'item' && (entity.healthPoints ?? 0) > 0 &&
      entity.x !== undefined && entity.y !== undefined &&
      footprintContains(actorFootprint(entity), entity.x, entity.y, x, y));
    const passable = (x: number, y: number): boolean =>
      level[y]?.[x] === 0 && !tiles.isBlocking(x, y) && !occupied(x, y);
    const cameFrom = new Map<string, string>();
    const queue = [{ x: statue.x, y: statue.y }];
    cameFrom.set(`${statue.x},${statue.y}`, '');
    let found = false;
    while (queue.length && !found) {
      const current = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = current.x + dx, ny = current.y + dy;
        const key = `${nx},${ny}`;
        if (cameFrom.has(key)) continue;
        if (nx === targetX && ny === targetY) {
          if (occupied(nx, ny)) continue;
        } else if (!passable(nx, ny)) {
          continue;
        }
        cameFrom.set(key, `${current.x},${current.y}`);
        if (nx === targetX && ny === targetY) { found = true; break; }
        queue.push({ x: nx, y: ny });
      }
    }
    if (!found) return;
    // Reconstruct only the first step out of Dwij's tile.
    let stepKey = `${targetX},${targetY}`;
    let previous = cameFrom.get(stepKey);
    while (previous && previous !== `${statue.x},${statue.y}`) {
      stepKey = previous;
      previous = cameFrom.get(stepKey);
    }
    if (!previous) return;
    const [stepX, stepY] = stepKey.split(',').map(Number);
    const map = context.map;
    if (!map) return;
    const fromSprite = this.featureSprites?.get(`${statue.x},${statue.y}`);
    const fromX = fromSprite?.x ?? map.tileToWorldX(statue.x)!;
    const fromY = fromSprite?.y ?? map.tileToWorldY(statue.y)!;
    tiles.clearFeature(statue.x, statue.y);
    if (stepX === targetX && stepY === targetY) {
      sfx.departUp();
      this.syncFeatures();
      // Fade upward as if climbing the stairs, instead of vanishing at once.
      if (this.add?.sprite && this.tweens) {
        const ghost = this.add.sprite(fromX, fromY, FACTORY_STATUE_TEXTURE, 1)
          .setOrigin(0, 0).setDepth(250);
        ghost.scale = 0.5;
        this.tweens.add({
          targets: ghost, y: fromY - 16, alpha: 0, duration: 320,
          onComplete: () => ghost.destroy()
        });
      }
    } else {
      tiles.setFeature(stepX, stepY, 'statue', { statueState: 4 });
      sfx.step();
      this.syncFeatures();
      // Glide to the new tile rather than blinking: the synced sprite starts
      // back at the old tile position and tweens to its new one.
      const moved = this.featureSprites?.get(`${stepX},${stepY}`);
      if (moved) {
        moved.setPosition(fromX, fromY);
        this.tweens?.add({
          targets: moved,
          x: map.tileToWorldX(stepX)!, y: map.tileToWorldY(stepY)!,
          duration: 180, ease: 'Quad.easeOut'
        });
      }
    }
  }

  // Fullscreen talents: same hard pause as the store (Phase 18). No world
  // action occurs, so opening the tree never spends a turn.
  private openTalentTree(): void {
    const context = this.context, player = context.player;
    if (this.ended || isModalOpen(context) || !player?.canAct() ||
        context.pendingFall || (context.pendingTrapArrows ?? 0) > 0 ||
        context.entities.some(entity => entity.moving)) return;
    player.inputBuffer = [];
    player.walkPath = [];
    player.walkTargetEntity = undefined;
    player.exitCursorModes();
    context.saveNow?.();
    context.talentTreeOpen = true;
    context.onTalentTreeOpenChange?.(true);
    this.scene.sleep('ui-scene');
    this.scene.launch('talent-scene');
    this.scene.bringToTop('talent-scene');
    this.scene.pause();
  }

  private tryAscend() {
    const p = this.context.player;
    if (this.ended || isModalOpen(this.context) || !p?.canAct() ||
        this.context.entities.some(entity => entity.moving)) return;
    if (this.context.floor === 0 || p.x !== this.context.upstairsX || p.y !== this.context.upstairsY) {
      dungeon.log(this.context, 'You are not standing on the upstairs.');
      return;
    }
    if (bossSealsFloor(this.context)) {
      dungeon.log(this.context, 'The stairs are sealed. The Writhing Maw still lives.');
      return;
    }
    if (this.isFactoryUpstairsLocked()) {
      dungeon.log(this.context, 'The upstairs is locked until the iron gate stands open.');
      return;
    }
    const previous = this.context.floor - 1;
    const saved = this.floors.get(previous);
    if (!saved) {
      dungeon.log(this.context, 'The entrance is sealed. Find the exit below.');
      return;
    }
    this.liquidFlameStairsAccident('up');
    this.saveFloor();
    this.restoreFloor(previous, saved, saved.down);
    sfx.stairs();
    dungeon.log(this.context, `You ascend to floor ${previous}.`);
  }

  private checkStairs() {
    const player = this.context.player;
    if (!player || player.x === undefined || player.y === undefined) return;

    // Standing on the stairs no longer descends automatically — just hint.
    if (player.x === this.context.stairsX && player.y === this.context.stairsY) {
      if (!this.stairsHinted) {
        this.stairsHinted = true;
        const isExit = this.context.floor >= this.context.maxFloor;
        if (this.context.floor === 0 && !player.receivedLabDagger) {
          dungeon.log(this.context, 'The scientist has a weapon for you. Talk to them before heading down.');
        }
        dungeon.log(
          this.context,
          bossSealsFloor(this.context)
            ? "You stand on sealed stairs. The Writhing Maw still lives."
            : stairsHint(isExit)
        );
      }
    }
  }

  private tryDescend(): void {
    if (this.ended || isModalOpen(this.context)) return;
    const p = this.context.player;
    if (!p || p.x === undefined || p.y === undefined || !p.canAct() ||
        (this.context.pendingTrapArrows ?? 0) > 0 ||
        this.context.entities.some(entity => entity.moving)) return;

    if (p.x === this.context.stairsX && p.y === this.context.stairsY) {
      this.descend();
    } else {
      dungeon.log(this.context, "You are not standing on the stairs.");
    }
  }

  private refreshFovIfNeeded() {
    const tiles = terrainFor(this.context);
    const p = this.context.player;
    if (!p || p.x === undefined || p.y === undefined) return;

    // Include effects, time and terrain: waiting, opening a door, burning grass,
    // and buff expiry must refresh sight even when the hero does not move.
    const terrain: string[] = [];
    tiles.forEachFeature((x, y, state) => terrain.push(`${x},${y}:${JSON.stringify(state)}`));
    const state = JSON.stringify([this.getVision(), this.context.simulationTime, terrain]);
    if (p.x !== this.lastFovX || p.y !== this.lastFovY || state !== this.lastVisionState) {
      this.lastVisionState = state;
      this.recomputeFOV();
    }
    this.applyEntityVisibility();
  }

  private recomputeFOV() {
    const p = this.context.player;
    if (!p || p.x === undefined || p.y === undefined) return;

    const map = dungeon.getCurrentLevel();
    const vision = this.getVision();
    this.visible = computeFOV(map, p.x, p.y, vision.radius, vision.ignoreObstacles, terrainFor(this.context));
    this.context.visibleTiles = this.visible;

    for (const key of this.visible) {
      const [x, y] = key.split(",").map(Number);
      if (!this.seen[y]) this.seen[y] = [];
      this.seen[y][x] = true;
    }

    this.lastFovX = p.x;
    this.lastFovY = p.y;

    this.redrawFog();
    this.applyEntityVisibility();
  }

  private redrawFog() {
    const map = dungeon.getCurrentLevel();
    const t = 16;
    this.refreshMindVisionTiles();
    const unseen: Array<[number, number]> = [];
    const remembered: Array<[number, number]> = [];

    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[0].length; x++) {
        const key = `${x},${y}`;
        // Mind Vision tiles stay fog-free (floor layout included) while a
        // sensed monster stands there; they are not `seen`, so fog returns
        // when the monster moves on unless the hero truly saw the tile.
        if (this.visible.has(key) || this.mindVisionTiles.has(key)) continue;
        if (!this.context.dogFetchActive && this.seen[y] && this.seen[y][x]) {
          remembered.push([x, y]);
        } else {
          unseen.push([x, y]);
        }
      }
    }

    this.fog.clear();

    this.fog.fillStyle(0x000000, 1);
    for (const [x, y] of unseen) {
      this.fog.fillRect(x * t, y * t, t, t);
    }

    this.fog.fillStyle(0x000000, this.context.floor <= 15 ? 0.3 : 0.55);
    for (const [x, y] of remembered) {
      this.fog.fillRect(x * t, y * t, t, t);
    }

    for (const edge of fogFeatherRects(this.seen)) {
      this.fog.fillStyle(0x000000, edge.alpha);
      this.fog.fillRect(edge.x, edge.y, edge.width, edge.height);
    }
  }

  private applyEntityVisibility() {
    const tiles = terrainFor(this.context);
    const player = this.context.player;
    this.refreshMindVisionTiles();
    // Raised walls and decals show on Mind Vision tiles too, so a sensed
    // monster's 3x3 surroundings include its floor layout, not just sprites.
    for (const [key, sprite] of this.wallSprites) {
      const [x, y] = key.split(',').map(Number);
      sprite.setVisible(this.seen[y]?.[x] === true || this.mindVisionTiles.has(key));
    }
    // Decals follow their wall: remembered walls keep theirs, unknowns hide.
    for (const [key, decal] of this.wallDecals ?? []) {
      const [x, y] = key.split(',').map(Number);
      decal.sprite.setVisible(this.seen[y]?.[x] === true || this.mindVisionTiles.has(key));
    }
    const foreground = foregroundEntities(this.context.entities, player);
    const itemSlots = new Map<string, number>();
    // Rendering-only sight: optical `visible` plus the Mind Vision clear
    // window. `visible`/`context.visibleTiles` (targeting, inspect, combat
    // awareness) stay purely optical, so the window grants no targeting.
    const renderTiles = new Set(this.visible);
    for (const key of this.mindVisionTiles) renderTiles.add(key);

    for (const entity of this.context.entities) {
      if (entity === player) continue;

      if (entity.x === undefined || entity.y === undefined) {
        entity.sprite?.setVisible(false);
        continue;
      }

      if (entity.type === 'item') {
        const cell = `${entity.x},${entity.y}`;
        const slot = itemSlots.get(cell) ?? 0;
        itemSlots.set(cell, slot + 1);
        const sprite = entity.sprite;
        const map = this.context.map;
        if (sprite && map) {
          const { dx, dy } = floorItemFanOffset(slot);
          const inset = floorItemInset(entity.spriteTextureKey);
          const baseX = map.tileToWorldX(entity.x)!;
          const baseY = map.tileToWorldY(entity.y)!;
          sprite.setPosition(baseX + inset + dx, baseY + inset + dy);
          // The first item in entity order stays on top — the same one pickup
          // selects — while later ones peek out behind it. The nudge is far
          // smaller than the actor layer's offset, so monsters still cover loot.
          sprite.setDepth(worldDepth(baseY, 'item') - slot * 0.0001);
        }
      }

      // Body-aware for wide monsters, and tall objects (chests/mimics) are not
      // hidden by the grass beneath them. Grass further along the sight line
      // still keeps their tile out of the current field of view.
      const { rendered } = resolveEntityVisibility(entity, {
        visibleTiles: renderTiles,
        isSeen: (x, y) => this.seen[y]?.[x] === true || this.mindVisionTiles.has(`${x},${y}`),
        // A Mind Vision tile shows its occupant even in tall grass: the
        // sense clears the whole 3x3, concealment included.
        isGrassConcealed: (x, y) =>
          !this.mindVisionTiles.has(`${x},${y}`) && tiles.isGrassConcealed(x, y, player?.x, player?.y),
        foreground,
      });
      // Monsters render inside optical sight or a Mind Vision window; items
      // also stay remembered (dimmed by fog) once discovered.
      entity.sprite?.setVisible(rendered);
    }

    if (this.context.upstairsX !== undefined && this.context.upstairsY !== undefined) {
      const key = `${this.context.upstairsX},${this.context.upstairsY}`;
      this.upstairsLabel?.setVisible(this.seen[this.context.upstairsY]?.[this.context.upstairsX] === true
        || this.mindVisionTiles.has(key));
    }
    if (
      this.stairsLabel &&
      this.context.stairsX !== undefined &&
      this.context.stairsY !== undefined
    ) {
      const sx = this.context.stairsX;
      const sy = this.context.stairsY;
      this.stairsLabel.setVisible(this.seen[sy]?.[sx] === true || this.mindVisionTiles.has(`${sx},${sy}`));
    }
  }

  private findSpawn(levelArray: number[][]): { x: number; y: number } {
    const h = levelArray.length;
    const w = levelArray[0].length;
    for (let y = Math.floor(h / 2); y < h; y++) {
      for (let x = Math.floor(w / 2); x < Math.min(w, MAX_VISIBLE_X); x++) {
        if (levelArray[y][x] === 0) return { x, y };
      }
    }
    return { x: 15, y: 15 };
  }

  private placePlayer(x: number, y: number) {
    const player = this.context.player!;
    player.x = x;
    player.y = y;
    if (player.sprite && this.context.map) {
      player.sprite.setPosition(
        this.context.map.tileToWorldX(x)!,
        this.context.map.tileToWorldY(y)!
      );
    }
  }

  private applyFeatures(features: FeaturePlacement[]) {
    // Recreate feature sprites on the new floor so they are added to the
    // display list after the freshly-built tilemap layer.
    this.clearFeatureSprites();

    terrainFor(this.context).restore(features);
  }

  private clearFeatureSprites() {
    this.waterSprites?.clear();
    // Scene instances built through the prototype (tests, save restore) skip
    // field initializers, so allocate lazily like waterSprites above.
    this.wallDecals ??= new Map();
    for (const sprite of this.featureSprites.values()) {
      sprite.destroy();
    }
    this.featureSprites.clear();
    for (const sprite of this.wallSprites.values()) sprite.destroy();
    this.wallSprites.clear();
    for (const decal of this.wallDecals.values()) decal.sprite.destroy();
    this.wallDecals.clear();
  }

  private featureVisual(state: tiles.TileState, featureY: number): {
    textureKey: string;
    frame?: number;
    tint?: number;
  } {
    switch (state.feature) {
      case 'scientist': case 'cellBars': case 'labTank': case 'labStill': case 'labClock':
        return { textureKey: state.feature };
      case 'secretDoor':
        throw new Error('secret doors draw their disguise through the wall');
      case 'portal': {
        const player = this.context.player;
        const back = player !== undefined && player.y !== undefined && player.y < featureY;
        return { textureKey: PORTAL_TEXTURE,
          frame: portalFrame(state.portal === 'open', this.time.now, back) };
      }
      case "door": {
        // The panel material follows the region, like the walls do.
        const keys = doorTextureKeys(doorStyleName(this.context.floor));
        return state.door === "open"
          ? { textureKey: keys.threshold }
          : { textureKey: keys.front };
      }
      case "grass":
        return { textureKey: 'tall-grass-0' };
      case "water":
        return { textureKey: WATER_TEXTURE };
      case "ice":
        return { textureKey: ICE_TEXTURE };
      case "chasm":
        // Rim, cliff face and floor shadow atlas; the cell interior stays void.
        return { textureKey: CHASM_TEXTURE };
      case "gate": {
        const height = Math.max(0, Math.min(FACTORY_GATE_MAX_HEIGHT, Math.floor(state.gateHeight ?? 0)));
        return { textureKey: FACTORY_GATE_TEXTURE, frame: height };
      }
      case "glyph": {
        // Glow follows progress: the gate glyph starts dim at its gate
        // height (the idle pulse lights it), the statue glyph lights once
        // Dwij has spoken (stage 2 or later). Atlas: gate dim 0-6, gate lit
        // 7-13, statue dim 14, statue lit 15.
        let frame = state.glyphKind === 'statue' ? (FACTORY_GATE_MAX_HEIGHT + 1) * 2 : 0;
        const tiles = terrainFor(this.context);
        tiles.forEachFeature((_x, _y, other) => {
          if (state.glyphKind === 'statue' && other.feature === 'statue' &&
              (other.statueState ?? 0) >= 2 && (other.statueState ?? 0) < 5) {
            frame = (FACTORY_GATE_MAX_HEIGHT + 1) * 2 + 1;
          }
          if (state.glyphKind !== 'statue' && other.feature === 'gate') {
            frame = Math.max(frame, Math.min(FACTORY_GATE_MAX_HEIGHT, Math.floor(other.gateHeight ?? 0)));
          }
        });
        return { textureKey: FACTORY_GLYPH_TEXTURE, frame };
      }
      case "statue":
        return {
          textureKey: FACTORY_STATUE_TEXTURE,
          frame: (state.statueState ?? 0) >= 3 && (state.statueState ?? 0) < 5 ? 1 : 0
        };
      case "trap":
        // One shared pressure plate; the glyph and its accent colour say which
        // kind it is, and a spent plate keeps the same silhouette drained of
        // colour. Hidden traps are simply not drawn (see syncFeatures).
        return {
          textureKey: TRAP_TEXTURE,
          frame: trapFrame(state.trapKind ?? 'dart', state.trap === 'triggered')
        };
      default:
        throw new Error(`Unknown terrain feature: ${state.feature}`);
    }
  }

  private syncFeatures() {
    const tiles = terrainFor(this.context);
    const map = this.context.map;
    if (!map) return;

    // Keep the opaque wall base in the tilemap. A raised copy extends its
    // north edge into the corridor and sorts in front of actors behind it.
    // Reconcile on terrain changes too (e.g. a secret wall becoming a door).
    const level = dungeon.getCurrentLevel();
    const theme = dungeonThemeName(this.context.floor);
    const doorKeys = doorTextureKeys(doorStyleName(this.context.floor));
    this.wallDecals ??= new Map();
    const wallKeys = new Set<string>();
    const raisedKeys = new Set<string>();
    // Floor 7 mural: pick one deterministic raised wall facing a floor tile
    // (south face visible from below) to depict the boot blessing ritual.
    let muralKey: string | undefined;
    this.context.bootRitualMural = undefined;
    if (this.context.floor === 7) {
      const spawnX = this.context.upstairsX ?? this.context.player?.x ?? 0;
      const spawnY = this.context.upstairsY ?? this.context.player?.y ?? 0;
      let best: { key: string; x: number; y: number; d: number } | undefined;
      for (let y = 0; y < level.length; y++) {
        for (let x = 0; x < level[y].length; x++) {
          if (level[y][x] !== 1 || tiles.getFeature(x, y) === 'portal') continue;
          if (!wallOverhang(level, x, y)) continue;
          // Prefer a wall whose face is visible from a walkable tile below it.
          if (level[y + 1]?.[x] !== 0) continue;
          const key = `${x},${y}`;
          const d = Math.abs(x - spawnX) + Math.abs(y - spawnY);
          if (!best || d < best.d) best = { key, x, y, d };
        }
      }
      if (best) {
        muralKey = best.key;
        this.context.bootRitualMural = { x: best.x, y: best.y };
      }
    }
    for (let y = 0; y < level.length; y++) {
      for (let x = 0; x < level[y].length; x++) {
        if (level[y][x] !== 1 || tiles.getFeature(x, y) === 'portal') continue;
        const key = `${x},${y}`;
        wallKeys.add(key);
        const raised = wallOverhang(level, x, y);
        if (raised) {
          raisedKeys.add(key);
          if (!this.wallSprites.has(key)) {
            const sprite = this.add.sprite(x * 16, y * 16, `${theme}-tiles`, WALL_TILE)
              .setOrigin(0, UPRIGHT_LIFT / 16)
              .setDepth(worldDepth(y * 16, 'terrain'));
            sprite.setScale(16 / THEME_TILE_SIZE);
            if (this.context.floor === 0) sprite.setTint(0x626381);
            this.wallSprites.set(key, sprite);
          }
          this.wallSprites.get(key)!.setVisible(this.seen[y]?.[x] === true || this.mindVisionTiles.has(key));
        }
        this.syncWallDecal(key, x, y, theme, raised, key === muralKey ? BOOT_RITUAL_MURAL_FRAME : undefined);
      }
    }
    for (const [key, sprite] of this.wallSprites) {
      if (!raisedKeys.has(key)) { sprite.destroy(); this.wallSprites.delete(key); }
    }
    for (const [key, decal] of this.wallDecals) {
      if (!wallKeys.has(key)) { decal.sprite.destroy(); this.wallDecals.delete(key); }
    }

    const seen = new Set<string>();
    const chasmCells = new Set<string>();
    this.waterSprites ??= new Map();
    this.waterSprites.clear();

    tiles.forEachFeature((x, y, state) => {
      // A secret door is hidden by definition: walls draw the disguise, so no
      // feature sprite is needed (and none can borrow atlas art). The
      // distiller tray is likewise only bookkeeping under the real flask.
      if (state.feature === 'secretDoor' || state.feature === 'distillerTray') return;
      const key = `${x},${y}`;
      seen.add(key);

      let sprite = this.featureSprites.get(key);
      const sideDoor = state.feature === 'door' && doorPassage(dungeon.getCurrentLevel(), x, y) === 'horizontal';
      const visual = sideDoor
        ? { textureKey: state.door === 'open' ? doorKeys.thresholdSide : doorKeys.side }
        : this.featureVisual(state, y);
      const visible = state.feature !== "trap" || state.trap !== "hidden";
      const upright = this.context.floor === 0 || state.feature === 'portal' || state.feature === 'grass' || (state.feature === 'door' && state.door !== 'open')
        || state.feature === 'gate'
        || state.feature === 'glyph'
        || (state.feature === 'statue' && (state.statueState ?? 0) < 5);
      // Stable visual variation without consuming gameplay randomness.
      const texKey = state.feature === 'grass' ? `tall-grass-${(x * 7 + y * 11) % 3}`
        : visual.textureKey!;
      const mask = state.feature === 'water'
        ? waterShoreMask(x, y, (nx, ny) => tiles.getFeature(nx, ny) === 'water')
        : state.feature === 'ice'
          ? iceShoreMask(x, y, (nx, ny) => tiles.getFeature(nx, ny) === 'ice')
          : state.feature === 'chasm'
            ? chasmMask(x, y, (nx, ny) => tiles.getFeature(nx, ny) === 'chasm')
            : 0;
      const frame = state.feature === 'water' ? waterFrame(mask, x, y, this.time.now)
        : state.feature === 'ice' ? iceFrame(mask, x, y, state.iceMeltStage ?? 0)
        : state.feature === 'chasm' ? chasmFrame(mask)
        : visual.frame ?? 0;

      const previousGateFrame = state.feature === 'gate' && sprite
        ? Number((sprite.frame as unknown as { name?: string })?.name)
        : Number.NaN;
      if (!sprite) {
        sprite = this.add
          .sprite(map.tileToWorldX(x)!, map.tileToWorldY(y)!, texKey, frame)
          .setOrigin(0);
        sprite.setDepth(0);
        this.featureSprites.set(key, sprite);
      } else {
        sprite.setTexture(texKey, frame);
      }
      // The tall portcullis panel slides a quarter tile per step: when its
      // frame changes, start from the old panel position and glide to rest.
      if (state.feature === 'gate' && Number.isFinite(previousGateFrame) && previousGateFrame !== frame) {
        const baseY = map.tileToWorldY(y)!;
        sprite.setPosition(sprite.x, baseY + (frame - previousGateFrame) * 4);
        this.tweens.killTweensOf(sprite);
        this.tweens.add({ targets: sprite, y: baseY, duration: 180, ease: 'Quad.easeOut' });
      }

      if (state.feature === 'water') this.waterSprites.set(key, { sprite, x, y, mask });
      if (state.feature === 'chasm') chasmCells.add(key);

      // Water, ice, traps and open thresholds remain flat. Grass and closed
      // doors have transparent silhouettes that overlap the preceding row.
      // All upright artwork is feet/root anchored, including doors. Moving
      // a 16px panel up by 5px left its bottom floating above the threshold.
      // The chasm atlas carries a four-world-unit margin for its rim shadow, so its cell
      // is inset and the sprite origin must be shifted to match.
      const flatOrigin = state.feature === 'chasm' ? CHASM_MARGIN / CHASM_SIZE : 0;
      // All feature atlases use two source pixels per world unit.
      sprite.scale = 0.5;
      sprite.setOrigin(flatOrigin, upright ? actorOriginY(sprite.height * sprite.scale) : flatOrigin);
      sprite.setDepth(upright ? worldDepth(sprite.y, 'terrain')
        : state.feature === 'chasm' ? CHASM_SURFACE_DEPTH : 0);
      if (visual.tint !== undefined) {
        sprite.setTint(visual.tint);
      } else {
        sprite.clearTint();
      }
      // Traps sit mostly transparent in the floor; every other feature is opaque.
      sprite.setAlpha(state.feature === 'trap' ? TRAP_ALPHA : 1);
      sprite.setVisible(visible);
    });

    for (const [key, sprite] of this.featureSprites) {
      if (!seen.has(key)) {
        sprite.destroy();
        this.featureSprites.delete(key);
      }
    }

    this.syncDeepLayer(chasmCells);
  }

  /** One deep-window sprite per chasm cell. Chasms never change, so the set is
   * rebuilt only when it changes (a new floor or a collapsed wall). */
  private syncDeepLayer(cells: Set<string>): void {
    const signature = [...cells].sort().join('|');
    if (signature === this.chasmCellSignature) return;
    this.chasmCellSignature = signature;

    this.deepCells ??= new Map();
    for (const [key, sprite] of this.deepCells) {
      if (!cells.has(key)) {
        sprite.destroy();
        this.deepCells.delete(key);
      }
    }
    for (const key of cells) {
      if (this.deepCells.has(key)) continue;
      const [x, y] = key.split(',').map(Number);
      const pixels = CHASM_CELL * CHASM_DENSITY;
      const deepCell = this.add
        .tileSprite(x * CHASM_CELL, y * CHASM_CELL, pixels, pixels, CHASM_DEEP_TEXTURE)
        .setOrigin(0)
        .setDepth(CHASM_DEEP_DEPTH);
      deepCell.scale = 1 / CHASM_DENSITY;
      this.deepCells.set(key, deepCell);
    }
    this.updateDeepParallax();
  }

  /** The hole is fixed in the world; the floor below slides at a fraction of
   * the camera speed, which is the whole depth illusion. Each window samples
   * the repeating texture at its own world position, so the pattern stays
   * continuous across neighbouring cells (local u + tilePosition = worldX +
   * offset), exactly like one full-map layer would. */
  private updateDeepParallax(): void {
    if (!this.deepCells?.size) return;
    const camera = this.cameras.main;
    const offsetX = chasmParallaxOffset(camera.scrollX);
    const offsetY = chasmParallaxOffset(camera.scrollY);
    for (const sprite of this.deepCells.values()) {
      sprite.tilePositionX = (offsetX + sprite.x) * CHASM_DENSITY;
      sprite.tilePositionY = (offsetY + sprite.y) * CHASM_DENSITY;
    }
  }

  private clearDeepCells(): void {
    if (!this.deepCells) return;
    for (const sprite of this.deepCells.values()) sprite.destroy();
    this.deepCells.clear();
  }

  /** One decal sprite per decorated wall cell. Raised faces share the wall
   * copy's lift and sit just above it (below actors north of it). Flat wall
   * tops sit just above the tilemap layer, under every actor and prop. */
  private syncWallDecal(key: string, x: number, y: number, theme: string, raised: boolean, forcedFrame?: number): void {
    this.wallDecals ??= new Map();
    const frame = forcedFrame ?? (raised ? decalFrameFor(theme, x, y) : flatDecalFrameFor(theme, x, y));
    const existing = this.wallDecals.get(key);
    if (frame === undefined) {
      if (existing) { existing.sprite.destroy(); this.wallDecals.delete(key); }
      return;
    }
    if (existing && existing.raised === raised) {
      // Theme swaps rebuild the wall sprites; keep the decal frame in step.
      if (existing.sprite.frame.name !== String(frame)) existing.sprite.setFrame(frame);
      return;
    }
    if (existing) { existing.sprite.destroy(); this.wallDecals.delete(key); }
    const sprite = this.add.sprite(x * 16, y * 16, DECAL_TEXTURE, frame)
      .setOrigin(0, raised ? UPRIGHT_LIFT / 16 : 0)
      .setDepth(raised ? worldDepth(y * 16, 'terrain') + 0.02 : 0.3)
      .setVisible(this.seen[y]?.[x] === true);
    sprite.scale = 0.5;
    this.wallDecals.set(key, { sprite, raised });
  }

  private updateWater(time: number): void {
    const step = Math.floor(time / 180);
    if (step === this.lastWaterStep) return;
    this.lastWaterStep = step;
    for (const { sprite, x, y, mask } of this.waterSprites.values()) {
      // Never change visibility or depth: fog and actors remain above the water.
      if (sprite.visible) sprite.setFrame(waterFrame(mask, x, y, time));
    }
  }

  private makeArrowTexture() {
    // Arrow and dart traps fire the pale bow arrow; goblin archers use the same
    // 10x3 silhouette in their own palette.
    generateTrapArrowTexture(this);
  }

  private makeSparkTexture() {
    if (this.textures.exists("spark")) return;

    const g = this.make.graphics(undefined, false);
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 6, 6);
    g.generateTexture("spark", 6, 6);
    g.destroy();
  }

  private renderStairs(x: number, y: number) {
    this.stairsLabel?.destroy();
    this.upstairsLabel?.destroy();
    this.upstairsLabel = undefined;

    if (!this.context.map) return;

    const sealed = bossSealsFloor(this.context);
    const upstairsSealed = sealed || this.isFactoryUpstairsLocked();
    this.factoryUpstairsLockedShown = upstairsSealed;
    this.stairsLabel = this.drawStairway(x, y, false, sealed);
    if (this.context.floor === 0) return;
    this.upstairsLabel = this.drawStairway(this.context.upstairsX!, this.context.upstairsY!, true, upstairsSealed);
  }

  private drawStairway(x: number, y: number, ascending: boolean, sealed: boolean) {
    const wx = this.context.map!.tileToWorldX(x)!;
    const wy = this.context.map!.tileToWorldY(y)!;
    const g = this.add.graphics().setDepth(0.5);
    // Draw on a 32px grid inside a single 16-unit tile. The treads narrow
    // towards the far end, while the bright nosing stays on the upper edge.
    const rect = (color: number, u: number, v: number, w: number, h: number) => {
      g.fillStyle(color, 1);
      g.fillRect(wx + u / 2, wy + v / 2, w / 2, h / 2);
    };
    const tread = sealed ? 0xd9534f : 0x9d98ac;
    const edge = sealed ? 0xffab7d : 0xe0deea;
    const riser = sealed ? 0x802a38 : 0x514e6a;
    rect(0x171524, 2, 2, 28, 28);
    rect(0x302e43, 3, 3, 26, 26);
    rect(0x100f1c, 5, 4, 22, 24);
    for (let i = 0; i < 5; i++) {
      const inset = 4 + (ascending ? 4 - i : i) * 2;
      const y = 4 + i * 5;
      rect(riser, inset, y, 32 - inset * 2, 4);
      rect(tread, inset, y, 32 - inset * 2, 3);
      rect(edge, inset, y, 31 - inset * 2, 1);
      rect(riser, inset + 2, y + 1, 1, 2);
    }
    // A directional chevron or an explicit padlock also works without colour.
    rect(0x211d30, 10, 10, 12, 12);
    if (sealed) {
      rect(edge, 13, 11, 6, 6);
      rect(0x211d30, 14, 12, 4, 4);
      rect(tread, 12, 15, 8, 6);
      rect(0x351429, 15, 17, 2, 3);
    } else {
      for (let i = 0; i <= 4; i++) {
        const y = ascending ? 12 + i : 17 - i;
        rect(0xffdb77, 15 - i, y, 2, 3);
        rect(0xffdb77, 15 + i, y, 2, 3);
      }
    }
    return g;
  }

  // Premade scenario setups: a named arrangement layered onto the generated
  // starting floor after its normal/scenario content exists, so placement
  // can avoid whatever actually spawned. Only 'geyser-chasm' exists for now:
  // the hero starts one tile west of a visible geyser, with two empty tiles
  // and then a chasm to its east, so a single eastward step demonstrates the
  // full three-tile push and the fall.
  private applyScenarioSetup(levelArray: number[][], spawn: { x: number; y: number }) {
    const scenario = this.context.scenario;
    if (!scenario || scenario.setup !== 'geyser-chasm') return;
    if (isBossFloor(this.context.floor)) {
      dungeon.log(this.context, 'Scenario setup: a geyser-and-chasm arrangement cannot be used on a boss floor.');
      return;
    }
    const tiles = terrainFor(this.context);
    const player = this.context.player!;
    const carried = new Set(player.getAllItems());
    // The hero's start tile is the upstairs tile on a fresh floor, so the
    // upstairs cell is only protected from the geyser/chasm cells — the
    // hero anchor may (and preferably does) sit exactly there. Stairs and
    // the store portal are protected on all five cells.
    const reserved = new Set<string>();
    for (const spot of [
      { x: this.context.stairsX, y: this.context.stairsY },
      this.context.portal,
    ]) {
      if (spot?.x !== undefined && spot.y !== undefined) reserved.add(`${spot.x},${spot.y}`);
    }
    const upstairsKey = this.context.upstairsX !== undefined && this.context.upstairsY !== undefined
      ? `${this.context.upstairsX},${this.context.upstairsY}` : undefined;
    const occupied = (x: number, y: number) => this.context.entities.some(entity =>
      entity !== player && !carried.has(entity) && entity.sprite &&
      entity.x !== undefined && entity.y !== undefined &&
      footprintContains(actorFootprint(entity), entity.x, entity.y, x, y));

    // Prefer a row of already-carved floor tiles nearest the spawn; only
    // carve solid tiles when no such row exists on the whole floor.
    type Candidate = { x: number; y: number; carve: boolean; distance: number };
    const candidates: Candidate[] = [];
    for (let y = 0; y < levelArray.length; y++) {
      for (let x = 0; x < levelArray[y].length; x++) {
        const gx = x + 1;
        const cx = x + 4;
        if (cx >= MAX_VISIBLE_X || cx >= levelArray[y].length) continue;
        if (tiles.getFeature(x, y) === 'chasm' || tiles.getFeature(x, y) === 'secretDoor') continue;
        const cells = [[x, y], [gx, y], [x + 2, y], [x + 3, y], [cx, y]] as const;
        if (cells.some(([tx, ty], i) => reserved.has(`${tx},${ty}`) || occupied(tx, ty) ||
            (i > 0 && upstairsKey !== undefined && `${tx},${ty}` === upstairsKey))) continue;
        const carve = cells.some(([tx, ty]) => levelArray[ty][tx] !== 0);
        const dx = Math.abs(x - spawn.x);
        const dy = Math.abs(y - spawn.y);
        candidates.push({ x, y, carve, distance: Math.max(dx, dy) * 10 + dx + dy });
      }
    }
    candidates.sort((a, b) =>
      Number(a.carve) - Number(b.carve) || a.distance - b.distance || a.y - b.y || a.x - b.x);
    const anchor = candidates[0];
    if (!anchor) {
      dungeon.log(this.context, 'Scenario setup: no room for the geyser-and-chasm arrangement on this floor.');
      return;
    }

    const gy = anchor.y;
    const gx = anchor.x + 1;
    const m1 = anchor.x + 2;
    const m2 = anchor.x + 3;
    const cx = anchor.x + 4;
    if (anchor.carve) {
      for (const tx of [anchor.x, gx, m1, m2, cx]) {
        if (levelArray[gy][tx] !== 0) {
          levelArray[gy][tx] = 0;
          dungeon.layer?.putTileAt(Sprites.floor, tx, gy);
        }
      }
    }
    tiles.clearFeature(anchor.x, gy);
    tiles.clearFeature(gx, gy);
    tiles.setFeature(gx, gy, 'trap', { trapKind: 'geyser', trap: 'visible' });
    // The two tiles between geyser and chasm are the push's travel: plain
    // floor, whatever the generator put there.
    tiles.clearFeature(m1, gy);
    tiles.clearFeature(m2, gy);
    tiles.clearFeature(cx, gy);
    tiles.setFeature(cx, gy, 'chasm');
    const grid = dungeon.getPathGrid?.();
    grid?.setWalkableAt(anchor.x, gy, true);
    grid?.setWalkableAt(gx, gy, true);
    grid?.setWalkableAt(m1, gy, true);
    grid?.setWalkableAt(m2, gy, true);
    grid?.setWalkableAt(cx, gy, false);

    if (player.x !== anchor.x || player.y !== gy) this.placePlayer(anchor.x, gy);
    player.walkPath = [];
    player.inputBuffer = [];
    this.syncFeatures();
    dungeon.log(this.context,
      'Scenario setup: walk east onto the visible geyser to be pushed into the chasm.');
  }

  // Phase 17 dev tooling. "replace" skips the default spawner entirely rather
  // than deleting entities, so no loot or reinforcement guard ever runs for the
  // default population. "append" builds the normal floor and adds the list.
  private spawnScenarioContent(
    floor: number,
    levelArray: number[][],
    spawn: { x: number; y: number }
  ) {
    const scenario = this.context.scenario!;
    if (!scenarioReplacesPopulation(scenario)) {
      this.spawnFloorContent(floor, levelArray, spawn);
    }

    const placements = expandScenarioMonsters(scenario);
    if (!placements.length) return;

    const exclude = new Set([
      `${spawn.x},${spawn.y}`,
      `${this.context.stairsX},${this.context.stairsY}`,
      `${this.context.upstairsX},${this.context.upstairsY}`
    ]);
    for (const entity of this.context.entities) {
      if (entity.x !== undefined && entity.y !== undefined) exclude.add(`${entity.x},${entity.y}`);
    }
    // Reserve the hidden room: a boss parked behind a secret door is not a
    // test anyone asked for.
    if (this.secretRoom) {
      const room = this.secretRoom;
      for (let y = room.y; y < room.y + room.h + 2; y++) {
        for (let x = 0; x < levelArray[y].length; x++) exclude.add(`${x},${y}`);
      }
    }

    const terrain = terrainFor(this.context);
    const free = randomWalkableTiles(levelArray, placements.length * 3 + 12, exclude,
      MAX_VISIBLE_X, terrain);
    const used = new Set(exclude);

    // "near hero" is a ring search around the spawn, not a filter over random
    // tiles: a random sample of a whole floor almost never lands within six.
    // The inner radius keeps a monster from starting on top of the hero.
    const nearCell = (footprint: Footprint): { x: number; y: number } | undefined => {
      for (let radius = 2; radius <= 6; radius++) {
        const ring: Array<{ x: number; y: number }> = [];
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
            const x = spawn.x + dx;
            const y = spawn.y + dy;
            if (!footprintIsFree(levelArray, footprint, x, y, MAX_VISIBLE_X, terrain,
                (tx, ty) => used.has(`${tx},${ty}`))) continue;
            ring.push({ x, y });
          }
        }
        if (ring.length) return ring[Math.floor(Math.random() * ring.length)];
      }
      return undefined;
    };

    let placed = 0;
    for (const placement of placements) {
      const footprint = placement.footprint ?? TILE_FOOTPRINT;
      let cell = placement.near ? nearCell(footprint) : undefined;
      while (!cell && free.length) {
        const candidate = free.shift()!;
        if (footprintIsFree(levelArray, footprint, candidate.x, candidate.y,
            MAX_VISIBLE_X, terrain, (tx, ty) => used.has(`${tx},${ty}`))) cell = candidate;
      }
      if (!cell) break;
      reserveFootprint(used, footprint, cell.x, cell.y);
      const monster = new placement.cls(this.context, cell.x, cell.y) as Monster;
      if (placement.awake) {
        // Skip the 8–24 tick dormancy and let it hunt from the first frame.
        monster.sleepTurnsRemaining = 0;
        monster.awareOfPlayer = true;
      }
      this.context.entities.push(monster);
      placed += 1;
    }
    if (placed < placements.length) {
      dungeon.log(this.context,
        `Scenario: only ${placed} of ${placements.length} monsters found room on this floor.`);
    }
  }

  // The chasm room is reserved as a unit: its band must stay clear for the
  // approach potion, and nothing may be stranded on the island or route a
  // spawn onto the moat.
  private reserveChasmRoomTiles(reserved: Set<string>): void {
    const room = this.chasmRoom?.room;
    if (!room) return;
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) reserved.add(`${x},${y}`);
    }
  }

  private spawnFloorContent(floor: number, levelArray: number[][], spawn: { x: number; y: number }) {
    const context = this.context;

    const exclude = new Set([
      `${spawn.x},${spawn.y}`,
      `${this.context.stairsX},${this.context.stairsY}`
    ]);

    // A chasm room's island holds a chest that only levitation can reach. Its
    // reward is a Stone of Infusion and a generous purse, worth the crossing.
    // The guaranteed Potion of Levitation is no longer parked on the band: it
    // spawns on a random floor tile below, so the hero has to explore to find
    // the key. The whole chamber is reserved so random loot, monsters and
    // terrain never spill onto the island or into the moat.
    if (this.chasmRoom) {
      const room = this.chasmRoom;
      this.reserveChasmRoomTiles(exclude);
      exclude.add(`${room.reward.x},${room.reward.y}`);
      context.entities.push(new Chest(context, room.reward.x, room.reward.y, [
        new StoneOfInfusion(context),
        new Gold(context, undefined, undefined, CHASM_CHEST_GOLD)
      ]));
    }

    // The hidden room holds gold, not extra upgrades. Reserve the whole room
    // and its corridor so random supplies/bosses stay accessible. Revisits
    // restore saved entities instead of granting the reward again.
    if (this.secretRoom) {
      const room = this.secretRoom;
      for (let y = room.y; y < room.y + room.h + 2; y++) {
        for (let x = 0; x < levelArray[y].length; x++) exclude.add(`${x},${y}`);
      }
      context.entities.push(new Gold(context, room.cx, room.cy, 25));
    }

    // Supplies and encounter unlocks follow the full 25-floor progression.
    const progression = floorProgression(floor);
    const progressionCount = progression.strengthPotions + progression.upgradeScrolls
      + Number(progression.weapon) + Number(progression.armor);
    // A boss floor is the boss's arena: no other monster shares it and no
    // scattered loot or bone pile clutters it. The boss, the treasure chests,
    // one antidote and the hidden room's gold are the floor's whole population,
    // so the fight stays the floor's only event.
    const bossFloor = isBossFloor(floor);
    const mawFloor = isMawFloor(floor);
    const factoryFloor = isWandFactoryFloor(floor);
    if (factoryFloor) {
      dungeon.log(context, "The factory hums around you. A wide corridor heads north, shut behind an iron gate.");
      // The factory's authored contents: the distiller's first flask waits in
      // its tray, and the assembler's crate always holds two plain fire wands
      // side by side, whatever the hero arrived with. Their tiles are
      // reserved so no random content lands on them.
      const factory = factoryGeometry(bossArenaRoom(
        levelArray[0]?.length ?? 80, levelArray.length ?? 50, floor));
      exclude.add(`${factory.distillerTray.x},${factory.distillerTray.y}`);
      for (const tile of factory.crateTiles) exclude.add(`${tile.x},${tile.y}`);
      // Nothing random ever spawns in the north extension either: the whole
      // corridor, gate row, glyph alcove and stairs chamber stay empty.
      for (let y = factory.corridor.y0; y <= factory.corridor.y1; y++) {
        for (let x = factory.corridor.x0; x <= factory.corridor.x1; x++) exclude.add(`${x},${y}`);
      }
      for (let y = factory.stairsChamber.y; y < factory.stairsChamber.y + factory.stairsChamber.h; y++) {
        for (let x = factory.stairsChamber.x; x < factory.stairsChamber.x + factory.stairsChamber.w; x++) {
          exclude.add(`${x},${y}`);
        }
      }
      for (const tile of [...factory.gateTiles, factory.gateGlyph, ...factory.glyphApproach,
        factory.statue, factory.statueGlyph]) {
        exclude.add(`${tile.x},${tile.y}`);
      }
      context.entities.push(new PotionOfLiquidFlame(context, factory.distillerTray.x, factory.distillerTray.y));
      for (const tile of factory.crateTiles) {
        context.entities.push(new WandOfFirebolt(context, tile.x, tile.y));
      }
    }
    // Monster quotas scale with the rolled footprint: bigger floors carry
    // proportionally more monsters (boss/factory rosters ignore the size).
    const floorTiles = (levelArray[0]?.length ?? 0) * levelArray.length;
    const roster = floorMonsterRoster(floor, floorTiles);
    const skeletonCount = roster.skeleton;
    const goblinCount = roster.goblin;
    const ghoulCount = roster.ghoul;
    const bruteCount = roster.brute;
    const quloptshCount = roster.quloptsh;
    const swarmCount = roster.swarm;
    const mimicCount = roster.mimic;
    const chestCount = 2;
    const remainsCount = Number(rollRemainsSpawn(floor));
    const equipmentCount = Number(rollFloorEquipment(floor));
    const cultistCount = roster.cultist;
    const elementalCount = roster.elemental;
    const wraithCount = roster.wraith;
    const frogCount = roster.frog;
    const firePotionThrowerCount = roster.firePotionThrower;
    const itemCount = bossFloor ? 0 : 3;
    const antidoteCount = 1;

    // The Writhing Maw's own tile is reserved before anything else rolls: it waits
    // in the middle of the arena, and nothing else may stand there.
    const bossHome = mawFloor ? this.bossArena : undefined;
    // Legacy fixtures can load scene0 with a placeholder Boss class; fall back
    // to one tile when it carries no static footprint.
    const bossFootprint: Footprint = Boss.footprint ?? TILE_FOOTPRINT;
    if (bossHome) {
      // Reserve the Writhing Maw's full footprint so chests and the antidote cannot
      // spawn inside the space the hero is not allowed to enter either. The
      // same helper reserves any future large creature's rectangle.
      reserveFootprint(exclude, bossFootprint, bossHome.x, bossHome.y);
    }

    // The chasm room trades its band-side potion for a random floor position:
    // one guaranteed levitation still shares the ordinary spawn pool.
    const chasmLevitationCount = this.chasmRoom ? 1 : 0;
    const terrain = terrainFor(this.context);
    const tiles = randomWalkableTiles(
      levelArray,
      skeletonCount + goblinCount + ghoulCount + bruteCount + quloptshCount +
        swarmCount + mimicCount + cultistCount + elementalCount + wraithCount +
        frogCount + firePotionThrowerCount +
        antidoteCount + itemCount + progressionCount + chestCount + remainsCount + equipmentCount +
        chasmLevitationCount,
      exclude,
      MAX_VISIBLE_X,
      terrain
    );

    const usedCells = new Set<string>();
    for (const entity of context.entities) {
      if (entity.x !== undefined && entity.y !== undefined) {
        reserveFootprint(usedCells, actorFootprint(entity), entity.x, entity.y);
      }
    }
    const blockedCell = (tx: number, ty: number): boolean =>
      usedCells.has(`${tx},${ty}`) || exclude.has(`${tx},${ty}`);

    const cursor = { index: 0 };
    // Only the shuffle of `tiles` is random; the quota is not. If a map cannot
    // fit the full roster, fall back to a deterministic row-major scan so
    // progression items (especially Scrolls of Upgrade) are never dropped.
    // Every anchor is validated for its whole footprint, then all of its cells
    // are reserved so two large bodies can never overlap.
    const takeCell = (footprint: Footprint = TILE_FOOTPRINT): { x: number; y: number } | undefined => {
      const cell = takeFootprintPlacement(tiles, cursor, footprint, levelArray,
        MAX_VISIBLE_X, terrain, blockedCell);
      if (cell) {
        reserveFootprint(usedCells, footprint, cell.x, cell.y);
        return cell;
      }
      const fallback = firstFreeFootprintAnchor(levelArray, footprint, MAX_VISIBLE_X,
        terrain, blockedCell);
      if (fallback) {
        reserveFootprint(usedCells, footprint, fallback.x, fallback.y);
        return fallback;
      }
      return undefined;
    };

    const spawnGroup = (Cls: any, count: number, footprint: Footprint = TILE_FOOTPRINT) => {
      for (let n = 0; n < count; n++) {
        const cell = takeCell(footprint);
        if (!cell) return;
        context.entities.push(new Cls(context, cell.x, cell.y));
      }
    };

    const spawnOne = (
      make: (x: number, y: number) => Entity, footprint: Footprint = TILE_FOOTPRINT
    ) => {
      const cell = takeCell(footprint);
      if (cell) context.entities.push(make(cell.x, cell.y));
    };

    // Reserve progression, the antidote and the final boss before optional enemies.
    // This only runs on first generation; revisits restore the saved entities.
    // The chasm floor's levitation pays for the island crossing but now lies on
    // a random walkable tile, not on the band beside the moat.
    if (chasmLevitationCount) spawnOne((x, y) => new PotionOfLevitation(context, x, y));
    spawnGroup(PotionOfStrength, progression.strengthPotions);
    const beforeScrolls = context.entities.length;
    spawnGroup(ScrollOfUpgrade, progression.upgradeScrolls);
    if (context.entities.length - beforeScrolls !== progression.upgradeScrolls) {
      dungeon.log(context, 'This floor could not fit all of its guaranteed Scrolls of Upgrade.');
    }
    for (const [Cls, enabled] of [[TieredWeapon, progression.weapon], [TieredArmor, progression.armor]] as const) {
      if (enabled) spawnOne((x, y) => {
        const item = new Cls(context, x, y, progression.tier);
        rollFoundUpgrade(item);
        rollEquipmentGlyph(item);
        return item;
      });
    }
    spawnGroup(Antidote, antidoteCount);
    // The Writhing Maw stands in the middle of its arena rather than on a random
    // floor tile, and the Boss class keeps it asleep until it is disturbed.
    if (mawFloor) {
      const centerFree = bossHome !== undefined &&
        footprintIsFree(levelArray, bossFootprint, bossHome.x, bossHome.y,
          MAX_VISIBLE_X, terrain, (tx, ty) => usedCells.has(`${tx},${ty}`));
      const cell = centerFree ? bossHome : takeCell(bossFootprint);
      if (cell) {
        reserveFootprint(usedCells, bossFootprint, cell.x, cell.y);
        context.entities.push(new Boss(context, cell.x, cell.y));
      }
    }
    spawnGroup(Chest, chestCount);
    spawnGroup(SkeletalRemains, remainsCount);
    if (equipmentCount) spawnOne((x, y) => createEquipmentFind(context, x, y));

    spawnGroup(Skeleton, skeletonCount);
    spawnGroup(Quloptsh, quloptshCount);
    spawnGroup(Goblin, goblinCount);
    spawnGroup(Ghoul, ghoulCount);
    spawnGroup(Brute, bruteCount);
    spawnGroup(SwarmOfFlies, swarmCount);
    spawnGroup(Mimic, mimicCount);
    spawnGroup(Cultist, cultistCount);
    spawnGroup(Wraith, wraithCount);
    spawnGroup(DeadlyFrog, frogCount);
    spawnGroup(FirePotionThrower, firePotionThrowerCount);

    // Initial spawns and reinforcements share the same variant unlocks.
    for (let n = 0; n < elementalCount; n++) {
      spawnOne((x, y) => this.elementalActor(x, y));
    }

    // Random loot drawn from a weighted, SPD-style table. Upgrade scrolls are
    // deliberately absent from this table; their 15-per-run budget is fixed.
    const lootTable = floorLootTable(floor);
    for (let l = 0; l < itemCount; l++) {
      const Loot = weightedPick(lootTable);
      spawnOne((x, y) => {
        const item = Loot === TieredArmor
          ? new Loot(context, x, y, armorLootTier(floor))
          : Loot === TieredWeapon
            ? new Loot(context, x, y, lootTier(floor))
            : new Loot(context, x, y);
        rollFoundUpgrade(item);
        maybeCurse(item);
        rollEquipmentGlyph(item);
        return item;
      });
    }

    // Give hounds their own distant spawn pool after the regular floor quota.
    // Never fall back to the first free tile beside the entrance.
    if (!bossFloor && Math.random() < 0.175) {
      const entry = this.floorRooms?.find(room => spawn.x >= room.x && spawn.x < room.x + room.w &&
        spawn.y >= room.y && spawn.y < room.y + room.h);
      const candidates = randomWalkableTiles(levelArray, 2, exclude, MAX_VISIBLE_X, {
        isBlocking: (x, y) => usedCells.has(`${x},${y}`) || terrain.isBlocking(x, y) ||
          Math.max(Math.abs(x - spawn.x), Math.abs(y - spawn.y)) <= 10 ||
          (!!entry && x >= entry.x && x < entry.x + entry.w && y >= entry.y && y < entry.y + entry.h)
      });
      for (const { x, y } of candidates) context.entities.push(new UndeadDog(context, x, y));
    }
  }

  private endGame(victory: boolean) {
    if (this.ended) return;
    this.ended = true;
    if (!clearRunSave()) this.context.onSaveStatus?.('Unable to clear the completed save. Browser storage is blocked.');

    this.cameras.main.stopFollow();
    if (victory) {
      sfx.victory();
      this.finishGame(false);
      return;
    }
    sfx.playerDeath();
    sfx.gameover();
    // Death keeps the dungeon on screen, frozen around the corpse, until the
    // player dismisses the death view (see enterDeathView/finishGame).
    this.enterDeathView();
  }

  private finishGame(victory: boolean) {
    this.context.onEnd?.({
      victory,
      floor: this.context.floor,
      kills: this.context.kills
    });
  }

  // Freeze the moment of death: the turn scheduler already halts because the
  // hero left the entity list and update() early-returns on `ended`, so here
  // we only cancel targeting/cursor state, clear transient hero overlays,
  // lock the camera onto the corpse and hand control of the exit to the UI
  // banner's Continue button (via context.onDismissGameOver).
  private enterDeathView() {
    const context = this.context;
    const player = context.player;
    if (player) {
      player.inputBuffer = [];
      player.walkPath = [];
      player.zapping = false;
    }
    context.inspectMode = false;
    context.throwMode = false;
    context.terrainActionMode = false;
    context.throwItem = undefined;
    context.cursorX = undefined;
    context.cursorY = undefined;
    context.inspectChoices = undefined;
    context.inspectedEntity = undefined;
    context.inspectedTerrain = undefined;
    context.inspectedTerrainIllustration = undefined;
    context.onInspectModeChange?.(false);
    this.cursor.clear();
    clearSurpriseVisuals(this);
    clearHeroBurning(this);
    clearHeroChilled(this);
    clearHeroLevitating(this);
    clearHeroHaste(this);
    clearHeroBerserk(this);
    clearTargetTelegraphs(this);
    this.activePointers.clear();
    this.panning = false;
    this.lastPinchDist = 0;
    context.panning = false;
    context.pinching = false;
    context.mapGesture = false;
    this.tweens.timeScale = 1;
    dungeon.log(context, 'You died. Everything you carried is now identified.');
    const sprite = player?.sprite;
    if (sprite) {
      const center = typeof sprite.getCenter === 'function' ? sprite.getCenter() : undefined;
      if (center) this.cameras.main.centerOn(center.x, center.y);
      else this.cameras.main.centerOn(sprite.x, sprite.y);
    }
    context.gameOver = true;
    context.onDismissGameOver = () => this.finishGame(false);
    context.onGameOverChange?.(true);
  }
}
