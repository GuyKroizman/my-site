// TypeScript errors after site migration - ignoring for game functionality
import Phaser from "phaser";
import { actorOrigin, presentFloorItem, worldDepth } from './rendering';
import { forgetInspectedEntity } from "./context.ts";
import type { GameContext } from "./context";
import { sfx, playSfxBuffer } from "./audio";
import type { DamageType, StatusEffect } from "./effects";
import { tickEffects as tickStatusEffects } from "./effectLifecycle.ts";
import { actionCost, type ActionKind } from "./timing";
import { CURSE_NAMES, CURSE_FLAVOR } from "./curseData";
import type { CurseId } from "./curseData";
import { TILE_FOOTPRINT } from "./footprint.ts";
import type { Footprint } from "./footprint.ts";
import {
  equipmentGlyphDescription,
  equipmentGlyphName,
  glyphEligible
} from "./equipmentGlyphs";
import type { EquipmentGlyph } from "./equipmentGlyphs";

export type EntityType = "player" | "enemy" | "item";

// Unknown equipment becomes familiar after this many real uses: a landed
// attack for a weapon, a blow taken for armor, one world-time tick worn for a
// ring or artifact, or one charged zap for a wand. A Scroll of Identify reveals
// it immediately, but equipping alone only reveals the curse status.
export const EQUIPMENT_IDENTIFY_USES = 30;
// Armor also becomes familiar from the distance the hero walks in it and
// from physical damage it absorbs (scaled by tier, so deeper-floor armor
// needs proportionally more absorbed damage). Whichever route completes
// first identifies the piece.
export const ARMOR_IDENTIFY_BLOWS = 15;
export const ARMOR_IDENTIFY_STEPS = 200;
export const ARMOR_IDENTIFY_ABSORBED_PER_TIER = 20;
// A wielded weapon likewise becomes familiar from landed attacks or from
// the distance walked with it in hand.
export const WEAPON_IDENTIFY_HITS = 15;
export const WEAPON_IDENTIFY_STEPS = 200;

// Independent rolls using the resulting level: +1 = 10%, +2 = 20%, …
// Capped at 100% from +10 onward; found upgrades count toward this level too.
export const UPGRADE_REMOVAL_PERCENT_PER_LEVEL = 10;

export type EquipSlot =
  | "weapon"
  | "armor"
  | "ring"
  | "artifact"
  | "consumable"
  | "junk";

// One shuffled, one-to-one appearance assignment per run, shared by all copies.
const consumableAppearances = new WeakMap<GameContext, Map<string, string>>();
// Kinds the hero has identified this run. Potions, scrolls, wands and rings all
// share their identity across copies, so learning one teaches every copy.
const knownConsumables = new WeakMap<GameContext, Set<string>>();
function consumableKind(item: Entity): string | undefined {
  const category = item.textureKey?.startsWith('potion-') ? 'potion'
    // Scroll classes carry the generic 'scroll' marker; 'scroll_1'… and legacy
    // 'scroll-<type>' save markers are recognised too (see SCROLL_APPEARANCES).
    : item.textureKey?.startsWith('scroll') ? 'scroll'
    : item.textureKey?.startsWith('wand-') ? 'wand'
    // Rings carry the generic gold-ring marker; their gem colour is assigned
    // per run, so key their knowledge by their true name instead.
    : item.equipSlot === 'ring' ? 'ring' : undefined;
  return category ? `${category}:${item.name}` : undefined;
}
export function resetConsumableAppearances(context: GameContext): void {
  consumableAppearances.delete(context);
  knownConsumables.delete(context);
}
export function saveConsumableKnowledge(context: GameContext) {
  return { appearances: [...(consumableAppearances.get(context) ?? new Map())],
    known: [...(knownConsumables.get(context) ?? new Set<string>())] };
}
// Scroll artwork is a shuffled appearance pool, so its files/textures use
// neutral numbered names (scroll_1…scroll_11, assets/items/scrolls/scroll_*.png).
// They must not be named after scroll types: the glyph assigned to a type is
// rerolled every run, so a type-named file would falsely imply a fixed mapping.
export const SCROLL_APPEARANCES: readonly string[] =
  Array.from({ length: 11 }, (_, i) => `scroll_${i + 1}`);
// Legacy saves stored appearances as scroll-<glyph>; each old name mapped to
// the renamed file holding that same artwork (scroll-fireball.png → scroll_1.png…).
const LEGACY_SCROLL_APPEARANCES: Readonly<Record<string, string>> = {
  'scroll-fireball': 'scroll_1',
  'scroll-lightning': 'scroll_2',
  'scroll-identify': 'scroll_3',
  'scroll-upgrade': 'scroll_4',
  'scroll-remove-curse': 'scroll_5',
  'scroll-teleport': 'scroll_6',
  'scroll-rage': 'scroll_7',
  'scroll-terror': 'scroll_8',
  'scroll-recharging': 'scroll_9',
  'scroll-beckoning': 'scroll_10',
};
export function restoreConsumableKnowledge(context: GameContext, data: ReturnType<typeof saveConsumableKnowledge>) {
  // Older saves stored scroll appearances under type-named glyphs
  // (scroll-fireball, …). Map each onto the neutral scroll_1…scroll_10 file
  // holding the same artwork, so a restored run keeps its established look.
  consumableAppearances.set(context, new Map(data.appearances.map(([kind, appearance]) =>
    [kind, kind.startsWith('scroll:') ? (LEGACY_SCROLL_APPEARANCES[appearance] ?? appearance) : appearance])));
  knownConsumables.set(context, new Set(data.known));
}

// Preserve knowledge from older saves that identified wands and rings
// instance-by-instance. Keep the saved knowledge format (and the old export
// name) compatible with those runs.
export function rememberIdentifiedTypes(context: GameContext, items: Iterable<Entity>): void {
  let known = knownConsumables.get(context);
  if (!known) knownConsumables.set(context, known = new Set());
  for (const item of items) {
    const kind = consumableKind(item);
    if ((kind?.startsWith('wand:') || kind?.startsWith('ring:')) && item.identified) known.add(kind);
  }
}
export const rememberIdentifiedWandTypes = rememberIdentifiedTypes;

// Rings use the same shuffled-appearance rule as potions: the gem colour says
// which ring it is, but the colour-to-ring mapping is rerolled for every run.
// Keep this list in step with RING_GEM_COLORS in ringTextures.ts.
export const RING_APPEARANCES: readonly string[] =
  Array.from({ length: 8 }, (_, i) => `ring-${i}`);

// Any item category whose artwork is a run-specific shuffled appearance.
export type AppearanceCategory = 'potion' | 'scroll' | 'ring';
export type ConsumableCategory = 'potion' | 'scroll';

// Every potion and scroll that can be generated, by true name. The knowledge
// page lists all of them from the first turn (each with its run-specific
// appearance alias), so a kind must be added here when a new consumable item
// class is created. scripts/test-rogue0-consumable-knowledge.mjs keeps this
// list in sync with items/.
export const CONSUMABLE_NAMES: Record<ConsumableCategory, readonly string[]> = {
  potion: [
    'Berserk Potion',
    'Potion of Experience',
    'Potion of Frost',
    'Potion of Haste',
    'Potion of Healing',
    'Potion of Invisibility',
    'Potion of Levitation',
    'Potion of Liquid Flame',
    'Potion of Monster Detection',
    'Potion of Strength',
    'Potion of Toxic Gas'
  ],
  scroll: [
    'Scroll of Beckoning',
    'Scroll of Fireball',
    'Scroll of Identify',
    'Scroll of Lightning',
    'Scroll of Mapping',
    'Scroll of Rage',
    'Scroll of Recharging',
    'Scroll of Remove Curse',
    'Scroll of Teleport',
    'Scroll of Terror',
    'Scroll of Upgrade'
  ]
};

// One entry per potion/scroll kind in the dungeon. The alias is derived from
// the shuffled appearance, never from the real name, so an unidentified entry
// cannot leak what the item is.
export type ConsumableKnowledgeEntry = {
  category: ConsumableCategory;
  // Texture key of the appearance shown on the floor and in the backpack.
  appearance: string;
  // The item's real name (only meaningful once `identified`).
  name: string;
  identified: boolean;
  alias: string;
};

// Scrambled, stable label for a shuffled appearance (or any identity string).
// Potions, scrolls and legacy wands all derive their unknown names here so the
// label never changes when the same item is seen again.
export function appearanceLabel(identity: string): string {
  let hash = 2166136261;
  for (const char of identity) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  }
  const syllables = ['ba', 'zu', 'kir', 'vo', 'nel', 'sha', 'dor', 'mi',
    'fen', 'ra', 'tol', 'xi', 'gub', 'po', 'vek', 'lun'];
  let label = '';
  for (let i = 0; i < 5; i++) {
    label += syllables[hash & 15];
    hash >>>= 4;
  }
  return label[0].toUpperCase() + label.slice(1);
}

// Every potion and scroll in the dungeon, split by category, in a fixed order
// for the run so a row stays put when its real name is revealed. A kind is
// shown by its real name once identified and by its appearance alias until
// then; copies found later share the same row.
export function consumableKnowledge(context: GameContext, category: ConsumableCategory): ConsumableKnowledgeEntry[] {
  const assignments = consumableAppearances.get(context);
  const known = knownConsumables.get(context);
  const kinds = new Set<string>();
  for (const name of CONSUMABLE_NAMES[category]) kinds.add(`${category}:${name}`);
  // Preserve extra kinds from older saves whose names left the catalogue.
  for (const kind of assignments?.keys() ?? []) {
    const separator = kind.indexOf(':');
    if (separator >= 0 && kind.slice(0, separator) === category) kinds.add(kind);
  }
  const entries = [...kinds].map(kind => {
    const name = kind.slice(kind.indexOf(':') + 1);
    const appearance = assignments?.get(kind) ?? assignConsumableAppearance(context, category, name);
    return {
      category,
      appearance,
      name,
      identified: !!known?.has(kind),
      alias: appearanceLabel(appearance)
    };
  });
  // Order by appearance, which is shuffled per run: stable while playing and
  // no hint about the alphabetical order of the real names.
  return entries.sort((a, b) => a.appearance.localeCompare(b.appearance));
}

// Give every catalogue kind its run-specific appearance up front, so the
// labels seen in the dungeon always match the knowledge page and cannot be
// rerolled by opening it.
export function prewarmConsumableAppearances(context: GameContext): void {
  for (const category of Object.keys(CONSUMABLE_NAMES) as ConsumableCategory[]) {
    for (const name of CONSUMABLE_NAMES[category]) {
      assignConsumableAppearance(context, category, name);
    }
  }
}

function itemAppearanceCategory(item: Entity): AppearanceCategory | undefined {
  const key = item.textureKey;
  if (key?.startsWith('potion-')) return 'potion';
  // Generic 'scroll' class marker, neutral 'scroll_1'… appearances, and legacy
  // 'scroll-<type>' markers from older saves all mean the scroll category.
  if (key?.startsWith('scroll')) return 'scroll';
  if (key?.startsWith('ring-')) return 'ring';
  // Rings use the shared gold-ring marker before and after identification;
  // their gem colour comes from the per-run assignment, not the marker.
  if (item.equipSlot === 'ring' && (key === undefined || key === 'unknown-ring')) return 'ring';
  return undefined;
}

// Shuffled appearance for this item's kind, or undefined when the item uses
// bespoke artwork (wands, artifacts, physical gear).
function appearanceIdentity(item: Entity): string | undefined {
  const category = itemAppearanceCategory(item);
  if (!category || !item.context) return undefined;
  return assignConsumableAppearance(item.context, category, item.name);
}

function consumableAppearance(item: Entity): string | undefined {
  return appearanceIdentity(item) ?? item.textureKey;
}

// One-to-one appearance assignment per run, shared by all copies of a kind.
function assignConsumableAppearance(
  context: GameContext,
  category: AppearanceCategory,
  name: string
): string {
  let assignments = consumableAppearances.get(context);
  if (!assignments) {
    assignments = new Map();
    consumableAppearances.set(context, assignments);
  }
  const kind = `${category}:${name}`;
  const assigned = assignments.get(kind);
  if (assigned) return assigned;
  const keys = category === 'potion'
    ? Array.from({ length: 12 }, (_, i) => `potion-${i}`)
    : category === 'ring' ? RING_APPEARANCES
    : SCROLL_APPEARANCES;
  const used = new Set(assignments.values());
  const available = keys.filter(key => !used.has(key));
  if (!available.length) throw new Error(`No unused ${category} appearances`);
  const key = available[Math.floor(Math.random() * available.length)];
  assignments.set(kind, key);
  return key;
}

export abstract class Entity {
  healthPoints: number = 0;
  maxHealthPoints: number = 0;
  movementSpeed: number = 1;
  // Naturally airborne actors (e.g. swarm of flies) ignore ground hazards and
  // cross chasms. The levitating status effect grants the same temporarily.
  flying: boolean = false;
  // Poison-immune creatures (e.g. the Deadly Frog) ignore the poisoned status.
  poisonImmune: boolean = false;
  // Gas-only immunity leaves other poison sources, such as darts, effective.
  get poisonGasImmune(): boolean { return false; }
  // HP a fire hit or Burning tick would restore instead of dealing damage.
  fireHealing?(amount: number): number;
  // Prototype getters keep innate immunities intact when restoring saves.
  get terrorImmune(): boolean { return false; }
  get freezeImmune(): boolean { return false; }
  // Push-immune actors refuse forced movement entirely (knockback and
  // blast pushes): no displacement, wall slam or recoil. Prototype getter,
  // like terrorImmune, so restored saves keep it.
  get pushImmune(): boolean { return false; }
  // Brittle-boned creatures (skeletons) shatter for multiplied wall-slam
  // damage. A prototype getter, like terrorImmune, so restored saves keep it.
  get wallSlamDamageMultiplier(): number { return 1; }
  // Time required for an attack; weapons override this independently of walking.
  attackDelay: number = 1;
  nextActionTime: number = 0;
  actionReady: boolean = false;
  visionRadius: number = 0;
  tweens: number = 0;
  x?: number;
  y?: number;
  moving: boolean = false;
  // Transient presentation state for the player's movement and melee tweens.
  declare walkTween?: Phaser.Tweens.Tween;
  declare direction?: 'front' | 'back' | 'side';
  declare meleePose?: { dx: number; dy: number; tween: Phaser.Tweens.Tween };
  sprite: Phaser.GameObjects.Sprite | undefined;
  name: string = "Unknown Entity";
  description: string = "Unknown Entity Description";
  type: EntityType = "enemy";
  UISprite?: Phaser.GameObjects.Sprite;
  UIText?: Phaser.GameObjects.Text;
  context!: GameContext;
  /** Truthy marker that an entity attacks at range; the bolt art lives in
   * `projectileTexture`, never in an atlas frame. */
  attackTile: number = 1;
  projectileTexture?: string;
  tint: number | undefined = undefined;
  // Dedicated texture key (generated or a checked-in PNG). Without one the
  // sprite falls back to the generated "unknown-item" marker.
  textureKey?: string;
  consumable: boolean = false;
  isContainer = false;
  // Chests and mimics rise above the grass they stand on, so that tile does
  // not hide them. Grass elsewhere along the sight line still blocks the FOV.
  // A prototype getter (not an instance field) also works for restored saves.
  get visibleAboveGrass(): boolean { return false; }
  // Mind Vision never reveals these actors (no clear 3x3 around them):
  // spectral monsters (wraiths) have no living mind for the sense to read. A prototype getter,
  // like visibleAboveGrass, so restored saves keep the exemption.
  get hiddenFromMindVision(): boolean { return false; }
  openContainer(): boolean { return false; }
  requiresItemTarget = false;
  itemTargetTitle = "CLEANSE: CHOOSE ITEM";
  noItemTargetsMessage = "You have no cursed items to cleanse.";
  // Using this item opens throw targeting instead of consuming it in place.
  throwToUse = false;
  // The hero knows this item's curse without identifying it: a Stone of Detect
  // Curse read it, a cursed wand revealed it when first zapped, equipping revealed
  // it, or a Scroll of Remove Curse reported the outcome. Permanent knowledge.
  curseScanned = false;
  curseEffectId?: string;
  canTargetItem(_target: Entity): boolean { return false; }
  useOnItem(_target: Entity): boolean { return false; }
  // Resolve a special landing effect (e.g. a Stone of Blink). True means the
  // throw is fully handled and the item never rests on the floor.
  onThrownLand?(_tx: number, _ty: number): boolean;
  // For thrown items with a landing hook: when the hook declines on a hostile
  // (a miss), the item is a physical object that clatters to the floor rather
  // than a flask splashing its contents over the target (Stone of Swap).
  landsOnGroundWhenThrown = false;
  onUncursed(): void {}
  onUpgrade(): void {}
  onAttacked(_attacker: Entity): void {}
  // Called after a successful attack lands and its damage is applied, before
  // death cleanup. Lets victims react to the exact hit (e.g. a swarm splits).
  onHitBy?(_attacker: Entity, _damageType: DamageType, _damage: number): void;
  // Sight at the start of the last decision, not after moving into view.
  // Pursuit memory is separate: a hunting enemy can still be ambushed.
  awareOfPlayer: boolean = false;
  // An actor that fell (or was dragged, or was killed while flying) over a
  // chasm. Its loot goes down the hole instead of resting on the void tile.
  fellIntoChasm: boolean = false;
  lastSeenX?: number;
  lastSeenY?: number;
  // A fixed, saved investigation destination, not awareness of the hero.
  beckoningTarget?: { x: number; y: number };

  beckon(x: number, y: number): void {
    this.beckoningTarget = { x, y };
    this.lastSeenX = undefined;
    this.lastSeenY = undefined;
  }

  hearNoise(x: number, y: number): void {
    // An investigation target, not magical awareness of the player's position.
    this.lastSeenX = x;
    this.lastSeenY = y;
  }
  xpValue: number = 0;

  // The map cells this actor physically occupies. Ordinary actors are one
  // cell; a large creature overrides this with its rectangle. Artwork is not
  // consulted: a round drawing inside a 3x3 footprint still owns all 9 cells.
  get footprint(): Footprint {
    return TILE_FOOTPRINT;
  }

  // Item model v2 (G3). Optional with defaults so existing items still
  // compile without setting them.
  tier: number = 1;
  // Opt-in for physical weapons/armor; wands and utility gear are exempt.
  usesStrength: boolean = false;

  get baseRequiredStrength(): number {
    return this.usesStrength ? 8 + 2 * this.tier : 0;
  }

  get requiredStrength(): number {
    if (!this.usesStrength) return 0;
    // Upgrade milestones +1, +3, +6, +10, ... each remove one requirement.
    const reduction = Math.floor((Math.sqrt(8 * Math.max(0, this.level) + 1) - 1) / 2);
    return Math.max(0, this.baseRequiredStrength - reduction);
  }

  strengthDescription(strength: number): string {
    if (!this.usesStrength) return "";
    const deficit = Math.max(0, this.requiredStrength - strength);
    const warning = deficit > 0
      ? this.equipSlot === "weapon"
        ? ` Under-strength by ${deficit}: reduced accuracy and slower attacks.`
        : ` Under-strength by ${deficit}: reduced evasion and slower movement.`
      : "";
    return `Tier ${this.tier}; requires ${this.requiredStrength} Strength.${warning}`;
  }

  get effectiveAccuracy(): number { return this.accuracy; }
  get effectiveEvasion(): number { return this.evasion; }
  get isFlying(): boolean {
    return this.flying || this.effects.some((e) => e.id === "levitating");
  }
  movementCostMultiplier(): number { return 1; }
  attackCostMultiplier(): number { return 1; }
  protected locallyIdentified: boolean = true;
  get identified(): boolean {
    const kind = consumableKind(this);
    return this.locallyIdentified || !!(kind && this.context && knownConsumables.get(this.context)?.has(kind));
  }
  set identified(value: boolean) { this.locallyIdentified = value; }

  // A target picker spends its consumable as soon as it opens, so cancelling
  // cannot reveal the item's type for free. The spend is settled once a target
  // is chosen; direct useOnItem calls (no picker) still spend it themselves.
  targetPickerSpent = false;

  // Spend one copy when the target picker opens. Returns false when the item is
  // not actually carried, so callers can refuse to open the picker as before.
  spendForTargetPicker(): boolean {
    const player = this.context?.player;
    if (!player?.getAllItems().includes(this)) return false;
    // A stale spend belongs to a cancelled picker; every opening spends afresh.
    this.targetPickerSpent = false;
    if (!this.identified) identify(this);
    const last = this.count === 1;
    player.removeItem(this);
    if (last) removeEntity(this.context, this);
    this.targetPickerSpent = true;
    return true;
  }

  // Call after a chosen target was successfully acted on. Returns true when the
  // caller still owes a spend itself (useOnItem reached without a picker).
  settleTargetPickerSpend(): boolean {
    if (!this.targetPickerSpent) return true;
    this.targetPickerSpent = false;
    return false;
  }

  cursed: boolean = false;
  // Named SPD-style curse rolled at generation (see curseData.ts). Empty
  // means the item is uncursed or has a legacy unnamed curse.
  curseId: string = "";
  // Single magical mark on physical weapons/armor. Empty means no glyph.
  glyph: EquipmentGlyph | "" = "";
  // Friendly actor (mirror image) rendered as an enemy but never hostile.
  isDecoy: boolean = false;
  // A dormant mimic is disguised as a chest. While disguised it is a fixed
  // obstacle for the hero's route planning, just like real loot, so auto-walk
  // bends around it instead of bumping into (and provoking) it. Only Mimic
  // overrides this.
  get isDormantMimic(): boolean { return false; }
  // Recorded death clip key for enemies that have one (see loadSfxBuffers /
  // playSfxBuffer in audio.ts). Undefined falls back to the procedural
  // sfx.death().
  deathSfxKey?: string;
  blessed: boolean = false;
  level: number = 0;
  // Successful uses since the item was found. Tracked for unknown equipment
  // so its upgrade level and item type stay secret until it has been used.
  equipmentUses: number = 0;
  // Armor-specific familiarity: tiles walked while worn and physical damage
  // absorbed while worn. Either can identify the armor before its blows.
  armorStepsWalked: number = 0;
  armorAbsorbedDamage: number = 0;
  // Tiles walked with this weapon wielded; can identify it before its hits.
  weaponStepsWalked: number = 0;
  maxLevel: number = Number.POSITIVE_INFINITY;
  charges: number = 0;
  equipSlot: EquipSlot = "junk";
  // Number of identical items stacked in this one slot (consumables).
  count: number = 1;
  // Floor currency is collected into the wallet, never into backpack slots.
  goldAmount: number = 0;

  // Status effects and combat stats used by effects.ts / combat.ts.
  effects: StatusEffect[] = [];
  // After losing an action to frost, guarantee one real action before refreezing.
  freezeRecovery = false;
  accuracy: number = 95;
  evasion: number = 0;
  resistance: Partial<Record<DamageType, number>> = {};
  vulnerability: Partial<Record<DamageType, number>> = {};
  damageType: DamageType = "physical";

  // Items override only their content; curse status is shared by every kind.
  get baseDescription(): string {
    return this.description;
  }

  // Equipment slots lock cursed items on until the curse is lifted. Wands are
  // backpack tools and are never "equipped", so they get no lock-on warning.
  private get curseLockMessage(): string {
    if (this.equipSlot === "weapon" || this.equipSlot === "armor" ||
        this.equipSlot === "ring" || this.equipSlot === "artifact") {
      return "It cannot be removed while equipped until the curse is lifted.";
    }
    return "";
  }

  // A lifted curse leaves no trace here: a cleansed item is simply an ordinary
  // item, and the scroll's own message already reports the cleansing.
  get curseDescription(): string {
    // Curses on unidentified items are shown by the inventory's "(cursed)"
    // marker, not by extra description text, so nothing is added here.
    if (!this.identified) {
      return '';
    }
    if (this.cursed) {
      const name = this.curseId ? CURSE_NAMES[this.curseId as CurseId] : '';
      if (name) {
        const lock = this.curseLockMessage ? ` ${this.curseLockMessage}` : '';
        return `${name}: ${CURSE_FLAVOR[this.curseId as CurseId]}${lock}`;
      }
      // An unnamed legacy curse is still lock-on gear until it is lifted.
      return 'Cursed: cannot be removed while equipped until the curse is lifted.';
    }
    return '';
  }

  // Recognizable gear can show its level-zero stats without exposing upgrades.
  get unupgradedDescription(): string {
    return "You recognize the make, but its upgrade level stays hidden until you have used it in combat.";
  }

  // A glyph is a visible mark: it is shown even before an item is identified,
  // while upgrade level and curse knowledge keep their existing secrecy.
  get glyphName(): string {
    return equipmentGlyphName(this.glyph);
  }

  get glyphDescription(): string {
    const slot = this.equipSlot === "weapon" ? "weapon"
      : this.equipSlot === "armor" ? "armor" : undefined;
    return equipmentGlyphDescription(this.glyph, slot);
  }

  get displayDescription(): string {
    // Artifact flavor describes its normal power without leaking level-scaled
    // stats or curse-dependent effects from baseDescription.
    const description = !this.identified && this.equipSlot === "artifact"
      ? this.description
      : this.isPhysicalEquipment && !this.identified
        ? this.unupgradedDescription : this.baseDescription;
    return [description, this.glyphDescription, this.curseDescription].filter(Boolean).join('\n\n');
  }

  // True for items whose upgrade level is a meaningful, hidden property.
  get isUpgradable(): boolean {
    return this.isPhysicalEquipment || this.equipSlot === "ring" ||
      this.equipSlot === "artifact" || !!this.textureKey?.startsWith("wand-");
  }

  // Learn an unknown item's true quality through actual use. Equipping only
  // reveals the curse status; the upgrade level and item type need this.
  learnEquipmentFromUse(): void {
    if (this.identified || !this.isUpgradable) return;
    this.equipmentUses = (this.equipmentUses ?? 0) + 1;
    // Wands need half as many uses as other equipment to reveal their magic.
    // Weapons and armor need fewer combat events than the generic threshold:
    // being hit is the rarer, riskier event for armor, and 15 landed attacks
    // is long enough to reveal a weapon's upgrade.
    const requiredUses = this.equipSlot === 'armor'
      ? ARMOR_IDENTIFY_BLOWS
      : this.equipSlot === 'weapon' && this.isPhysicalEquipment
        ? WEAPON_IDENTIFY_HITS
        : this.textureKey?.startsWith('wand-')
          ? EQUIPMENT_IDENTIFY_USES / 2 : EQUIPMENT_IDENTIFY_USES;
    if (this.equipmentUses >= requiredUses) identify(this);
  }

  // Armor worn while travelling becomes familiar from the walking itself.
  learnArmorFromStep(): void {
    if (this.identified || this.equipSlot !== 'armor') return;
    this.armorStepsWalked = (this.armorStepsWalked ?? 0) + 1;
    if (this.armorStepsWalked >= ARMOR_IDENTIFY_STEPS) identify(this);
  }

  // A wielded weapon becomes familiar from the distance the hero walks
  // with it in hand, without needing to land attacks.
  learnWeaponFromStep(): void {
    if (this.identified || this.equipSlot !== 'weapon' || !this.isPhysicalEquipment) return;
    this.weaponStepsWalked = (this.weaponStepsWalked ?? 0) + 1;
    if (this.weaponStepsWalked >= WEAPON_IDENTIFY_STEPS) identify(this);
  }

  // Physical damage stopped by this armor teaches it faster when blows land
  // hard. The total needed scales with tier.
  learnArmorFromAbsorbedDamage(amount: number): void {
    if (this.identified || this.equipSlot !== 'armor' ||
        !Number.isFinite(amount) || amount <= 0) return;
    this.armorAbsorbedDamage = (this.armorAbsorbedDamage ?? 0) + amount;
    const required = ARMOR_IDENTIFY_ABSORBED_PER_TIER * Math.max(1, this.tier);
    if (this.armorAbsorbedDamage >= required) identify(this);
  }

  // Consumable labels follow their shuffled appearance, not their true identity.
  // Copies, floor changes and stack splits retain the same label within a run.
  get unidentifiedName(): string {
    // Wands keep their existing type-based aliases, independent of charges,
    // upgrades, location or equipment slot. Do not assign them potion artwork.
    const identity = this.textureKey?.startsWith('wand-') ? `junk:${this.name}`
      : appearanceIdentity(this) ?? `${this.equipSlot}:${this.name}`;
    return appearanceLabel(identity);
  }

  // Physical equipment is recognizable; identification reveals its upgrades,
  // not whether it is a sword, axe, or suit of armor. Rings keep
  // even their type hidden until identified.
  get isPhysicalEquipment(): boolean {
    return this.type === "item" && (this.equipSlot === "weapon" || this.equipSlot === "armor");
  }

  // Physical gear and artifacts are recognizable on sight, but recognizing
  // their type does not reveal their upgrade level or curse status.
  get isRecognizableEquipment(): boolean {
    return this.isPhysicalEquipment || (this.type === "item" && this.equipSlot === "artifact");
  }

  get displayName(): string {
    if (this.isPhysicalEquipment) {
      // The make and tier are recognizable, but an unknown upgrade level must
      // not leak through the name before the item has been used or identified.
      const level = this.identified ? (this.level > 0 ? ` +${this.level}` : "") : " ?";
      const glyph = this.glyph ? ` [${this.glyphName}]` : "";
      return `${this.name}${level} (Tier ${this.tier})${glyph}`;
    }
    if (!this.identified && this.isRecognizableEquipment) {
      return `${this.name} ?`;
    }
    if (this.identified) {
      return this.type === "item" && this.level > 0 ? `${this.name} +${this.level}` : this.name;
    }
    const hiddenUpgrade = this.isUpgradable ? " ?" : "";
    const category = this.equipSlot === "weapon"
      ? (/wand/i.test(this.name) ? "Wand" : "Weapon")
      : this.equipSlot === "consumable"
        ? (/scroll/i.test(this.name) ? "Scroll" : "Potion")
        : ({ armor: "Armor", ring: "Ring", artifact: "Artifact", junk: "Item" }[this.equipSlot]);
    return `${category} “${this.unidentifiedName}”${hiddenUpgrade}`;

  }

  // Generic icon used while an item is unidentified (distinguishes category
  // without revealing what the item is).
  get unidentifiedTextureKey(): string {
    // Preserve visible scroll glyphs and potion colours before identification,
    // while still hiding the item's name/effect.
    if (this.textureKey?.startsWith("scroll") || this.textureKey?.startsWith("potion-")) {
      return this.spriteTextureKey;
    }
    switch (this.equipSlot) {
      case "consumable":
        return /scroll/i.test(this.name) ? "unknown-scroll" : "unknown-potion";
      case "weapon":
        return /wand/i.test(this.name) ? "unknown-wand" : "unknown-item";
      case "ring":
        // Keep the assigned gem colour, like potion colour, before and after
        // identification. Bare rings without artwork use the plain marker.
        return this.textureKey ? this.spriteTextureKey : "unknown-ring";
      case "artifact":
        return "unknown-artifact";
      default:
        return "unknown-item";
    }
  }

  // Texture + frame to use when rendering this entity's sprite.
  get spriteTextureKey(): string {
    return consumableAppearance(this) ?? "unknown-item";
  }

  // Every entity now draws a dedicated texture, whose only frame is 0.
  get spriteFrame(): number {
    return 0;
  }

  protected get artworkScale(): number {
    switch (this.spriteTextureKey) {
      case 'hero-color':
      case 'brute':
      case 'ghoul':
      case 'quloptsh':
      case 'cultist':
      case 'goblin':
      case 'skeleton':
      case 'chest-closed':
      case 'mimic-revealed':
      case 'monster-fire-elemental':
      case 'monster-ice-elemental':
      case 'monster-lightning-elemental':
      case 'monster-deadly-frog':
      case 'monster-fly-swarm':
      case 'monster-wraith':
      case 'monster-fire-potion-thrower':
        return 0.5;
      default:
        return 1;
    }
  }

  init(context: GameContext, x?: number, y?: number) {

    this.x = x;
    this.y = y;
    this.context = context;

    // x, y are not provided if the entity is an item carried (equipped) by the player
    // (not on the map)
    if (this.x !== undefined && this.y !== undefined) {
      this.sprite = createSprite(context, this.x, this.y, this.spriteFrame, this.tint, this.spriteTextureKey);
      // Depth follows the cell anchor, before small artwork is inset.
      this.sprite.setDepth(worldDepth(this.sprite.y, this.type === "item" ? "item" : "actor"));
      // Anchor feet, not the top of the artwork. Tall actors overlap the
      // preceding row without floating above the floor or moving their grid.
      if (this.type !== 'item') {
        if (this.artworkScale !== 1) this.sprite.setScale(this.artworkScale);
        const origin = actorOrigin(this.sprite.width ?? 16, this.sprite.height ?? 16, this.artworkScale);
        this.sprite.setOrigin(origin.x, origin.y);
      } else {
        presentFloorItem(this.sprite, this.spriteTextureKey);
      }

      // Floor items pulse gently so they stand out.
      if (this.type === "item" && !this.isContainer && this.sprite) {
        context.scene?.tweens.add({
          targets: this.sprite,
          alpha: { from: 0.7, to: 1 },
          duration: 700,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut"
        });
      }
    } else {
      this.sprite = undefined;
    }
  }

  takeDamage(amount: number, interruptNavigation = true): void {
    if (this.type === 'player' && this.context?.dogFetchActive) return;
    this.healthPoints -= amount;
    const player = this.context?.player;
    if (interruptNavigation && amount > 0 && player && (player as Entity) === this) {
      player.walkPath = [];
    }
  }

  spendTime(action: ActionKind, weaponDelay = this.attackDelay): void {
    this.freezeRecovery = false;
    this.nextActionTime += actionCost(this, action, weaponDelay);
    this.actionReady = false;
  }

  abstract equip(): void;

  // Optional hook called when this item is removed from an equipment slot.
  unequip?(): void;

  abstract refresh(): void;

  abstract turn(): void;

  abstract isOver(): boolean;

  abstract attack(): number;

  // Damage for a close-quarters strike. Most entities hit as hard in melee as
  // with their main attack; ranged attackers (bows, spells) override this with
  // a weaker sidearm and opt in via `hasMeleeSidearm`.
  meleeAttack(): number {
    return this.attack();
  }

  // True when this entity should answer an adjacent target with `meleeAttack`
  // instead of firing its primary ranged attack point-blank.
  hasMeleeSidearm(): boolean {
    return false;
  }

  abstract protection(): number;

  abstract range(): number;

  abstract damage(): number;

  // Equipped artifacts may react to the same monster deaths that award XP.
  onMonsterKilled?(): void;

  abstract onDestroy(): void;

  // Presentation-only override. Returning true transfers sprite cleanup to it.
  playDeathAnimation?(sprite: Phaser.GameObjects.Sprite): boolean;

  createUI?(options: { scene: Phaser.Scene, x: number, y: number, width?: number }): number;

  // Ticks this entity's status effects once per unit of world time. Death from a status
  // tick (burn/poison/bleed) is cleaned up here via removeEntity.
  tickEffects(): void {
    tickStatusEffects(this, this.context);
    if (this.type !== "item" && this.healthPoints <= 0) {
      removeEntity(this.context, this);
    }
  }

  // Status effects this entity applies on a successful attack. Overridden by
  // monsters with on-hit abilities (e.g. Ghoul bleeding). `isRanged` lets an
  // ability belong to the primary attack only (e.g. barbed arrows bleed, but a
  // goblin's close-quarters dagger does not).
  onHitEffects(_isRanged: boolean = true): StatusEffect[] {
    return [];
  }
}

export function removeEntity(context: GameContext, entity: Entity) {
  if (entity === context.player && entity.healthPoints <= 0 && (entity as any).tryRevive?.()) {
    return;
  }
  const victimIndexInEntities = context.entities.findIndex((e) => e === entity);
  if (victimIndexInEntities === -1) {
    return;
  }

  context.entities.splice(victimIndexInEntities, 1);

  const sprite = entity.sprite;
  entity.sprite = undefined;

  if (sprite) {
    context.scene?.tweens.killTweensOf(sprite);

    if (!entity.playDeathAnimation?.(sprite)) {
      // Other entities retain the default fade and shrink.
      context.scene?.tweens.add({
        targets: sprite,
        alpha: 0,
        scaleX: 0.5,
        scaleY: 0.5,
        duration: 180,
        onComplete: () => sprite.destroy()
      });
    }
  }

  // Final player death (the revival intercept above already returned when a
  // shoe saves the hero): lay the hero's belongings bare so the death-view
  // inventory shows what was actually carried, upgrades and curses included.
  // The hero owns the list of its belongings (getAllItems); the optional call
  // matches the tryRevive duck-typing above for plain-Entity players.
  if (entity === context.player) {
    for (const item of (entity as any).getAllItems?.() ?? []) identify(item, false);
  }

  // onDestroy may drop loot at the entity's position, so keep x/y intact
  // until after it has run.
  entity.onDestroy();

  // A chasm fall owns its audio from the rim onward. Don't cover the fading
  // cry with a second, close-up death sound when the sprite disappears.
  if (entity.type === "enemy" && !entity.isDecoy && !entity.fellIntoChasm) {
    if (!(entity.deathSfxKey && playSfxBuffer(entity.deathSfxKey))) sfx.death();
  }

  // The scene checks whether this was the floor's last monster and, if so,
  // sends reinforcements elsewhere. Run after loot/XP so the wave cannot
  // replace the dead monster's drops.
  if (entity.type === "enemy" && !entity.isDecoy) {
    context.onMonsterRemoved?.(entity);
  }

  entity.x = undefined;
  entity.y = undefined;

  forgetInspectedEntity(context, entity);
}

function logMessage(context: GameContext, text: string): void {
  context.messages.unshift(text);
  context.messages = context.messages.slice(0, 20);
}

// Reveals an item's real name and description (the G3 identify loop).
// `announce` is false for the mass reveal at death, where one summary line
// replaces a log full of per-item "Identified:" entries.
export function identify(item: Entity, announce = true): void {
  const kind = consumableKind(item);
  if (kind && item.context) {
    let known = knownConsumables.get(item.context);
    if (!known) knownConsumables.set(item.context, known = new Set());
    known.add(kind);
  }
  item.identified = true;
  if (announce) logMessage(item.context, `Identified: ${item.name}`);
}

// Upgrade rule: +1 `level`, never +1 tier. Physical weapons gain +1 minimum
// and +(tier + 1) maximum damage; armor gains +tier protection per level.
// Other item families keep their own upgrade curves. Physical gear also rolls
// independently to cleanse its curse and erase its glyph, without identifying
// hidden upgrades or rerolling marks on freshly generated equipment.
export function upgrade(item: Entity, random: () => number = Math.random): void {
  if (item.level >= item.maxLevel) {
    logMessage(item.context, item.identified
      ? `${item.name} is already at its maximum level (${item.maxLevel}).`
      : `${item.displayName} is already at its maximum level.`);
    return;
  }
  item.level += 1;
  if (glyphEligible(item)) {
    const removalChance = Math.min(1, item.level * UPGRADE_REMOVAL_PERCENT_PER_LEVEL / 100);
    if (item.cursed && random() < removalChance) {
      item.cursed = false;
      item.curseId = '';
      item.onUncursed?.();
      logMessage(item.context, `The upgrade lifts the curse from ${item.displayName}.`);
    }
    if (item.glyph && random() < removalChance) {
      const glyphName = equipmentGlyphName(item.glyph);
      item.glyph = '';
      logMessage(item.context, `The upgrade erases the ${glyphName} glyph from ${item.displayName}.`);
    }
  }
  item.onUpgrade?.();
  logMessage(item.context, item.identified
    ? `${item.name} upgraded to level ${item.level}.`
    : `${item.displayName} upgraded.`);
}

function createSprite(context: GameContext, x: number, y: number, tile: number, tint?: number, textureKey?: string): Phaser.GameObjects.Sprite {
  const xx = context.map!.tileToWorldX(x);
  const yy = context.map!.tileToWorldY(y);
  const sprite = context.scene!.add.sprite(
    xx || 0,
    yy || 0,
    textureKey ?? "unknown-item",
    tile
  );
  sprite.setOrigin(0);
  if (tint) {
    sprite.tint = tint;
  }
  return sprite;
}
