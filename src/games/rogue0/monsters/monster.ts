import Phaser from "phaser";
import { Entity } from "../entity";
import type { EntityType } from "../entity";
import type { GameContext } from "../context";
import type { DamageType } from "../effects";
import { announceDeath } from "../combatFeedback";
import { enemyTurn, enemyCanSeePlayer } from "../ai";
import { actorOrigin } from "../rendering";
import { playMonsterDeath } from './monsterDeathVisuals';
import Gold from "../items/gold";
import { rollEquipmentGlyph } from '../equipmentGlyphs';
import { stashChasmFallen } from "../chasmDrops";
import { bodyDistance } from "../actorBodies.ts";
import { TILE_FOOTPRINT, resolveFootprint } from "../footprint.ts";
import type { Footprint, FootprintSpec } from "../footprint.ts";
import type { MusicCue } from "../musicState.ts";

export type MonsterConfig = {
  name: string;
  description: string;
  tint?: number;
  healthPoints: number;
  movementSpeed: number;
  attackDelay: number;
  visionRadius: number;
  attackDamage: number;
  protection: number;
  range: number;
  attackTile?: number;
  projectileTexture?: string;
  scale?: number;
  textureKey?: string;
  initiallyAwake?: boolean;
  // Immune to every poison source (clouds, darts and thrown flasks).
  poisonImmune?: boolean;
  loot?: any[];
  xp?: number;
  gold?: number;
  accuracy?: number;
  evasion?: number;
  resistance?: Partial<Record<DamageType, number>>;
  vulnerability?: Partial<Record<DamageType, number>>;
  // Optional sidearm strength for ranged monsters; defaults to half the
  // primary attack (rounded up, minimum 1).
  meleeDamage?: number;
  // Which instrument/motif represents this monster in the music.
  musicCue?: MusicCue;
  // Recorded death clip key (see audio.ts); falls back to the procedural
  // sfx.death() when unset.
  deathSfxKey?: string;
  // Physical rectangle, not artwork. Fixed-size creatures can instead override
  // the `footprint` getter on their class (restore-safe). A configured value is
  // carried on the instance so saved floors keep it.
  footprint?: FootprintSpec;
};

export default class Monster extends Entity {
  type: EntityType = "enemy";
  moving: boolean = false;
  tweens: number = 1;

  name: string;
  description: string;
  healthPoints: number;
  maxHealthPoints: number;
  visionRadius: number;
  attackDamage: number;
  meleeDamage?: number;
  protectionValue: number;
  rangeValue: number;
  loot: any[];
  gold: number;
  // Remaining world ticks, not a wall-clock deadline: saved floors pause sleep.
  sleepTurnsRemaining = 0;
  private spriteScale = 1;
  // Only created when a monster is configured with a non-default footprint.
  // Declared (not initialized) so ordinary monsters pay nothing and the base
  // Entity getter remains the default. Own enumerable data is save-compatible.
  declare private footprintValue?: Footprint;
  // Optional leitmotif identifier; older saves restore without it.
  musicCue?: MusicCue;

  get footprint(): Footprint {
    return this.footprintValue ?? TILE_FOOTPRINT;
  }

  get sleeping(): boolean {
    // Combat marks awareness even on a miss/fully blocked attack.
    return this.sleepTurnsRemaining > 0 && !this.awareOfPlayer;
  }

  constructor(context: GameContext, config: MonsterConfig, x?: number, y?: number) {
    super();

    this.name = config.name;
    this.description = config.description;
    this.tint = config.tint;
    this.textureKey = config.textureKey;
    this.spriteScale = config.scale ?? 1;
    if (config.footprint) this.footprintValue = resolveFootprint(config.footprint);
    // Long dormancy keeps most of a floor asleep until the hero intrudes.
    this.sleepTurnsRemaining = config.initiallyAwake ? 0 : Phaser.Math.Between(8, 24);

    this.healthPoints = config.healthPoints;
    this.maxHealthPoints = config.healthPoints;
    this.movementSpeed = config.movementSpeed;
    this.attackDelay = config.attackDelay;
    this.visionRadius = config.visionRadius;
    this.attackDamage = config.attackDamage;
    this.meleeDamage = config.meleeDamage;
    this.protectionValue = config.protection;
    this.rangeValue = config.range;
    this.attackTile = config.attackTile ?? this.attackTile;
    // `attackTile` only marks the attack as ranged; the visible bolt always
    // comes from `projectileTexture`.
    this.projectileTexture = config.projectileTexture ?? this.projectileTexture;
    this.loot = config.loot ?? [];
    this.gold = config.gold ?? 3;
    this.deathSfxKey = config.deathSfxKey;
    this.xpValue = config.xp ?? 5;
    this.accuracy = config.accuracy ?? 95;
    this.evasion = config.evasion ?? 0;
    this.resistance = config.resistance ?? {};
    this.vulnerability = config.vulnerability ?? {};
    this.poisonImmune = config.poisonImmune ?? false;
    this.musicCue = config.musicCue;

    this.init(context, x, y);

  }

  init(context: GameContext, x?: number, y?: number) {
    super.init(context, x, y);
    // init is also used when returning to a saved floor. Do not reroll sleep.
    const scale = this.spriteScale * this.artworkScale;
    this.sprite?.setScale(scale);
    if (this.sprite) {
      // Scaling happens after Entity.init fixed the origin for the unscaled
      // frame. Re-anchor so a large sprite stays centred over its tile.
      const origin = actorOrigin(
        this.sprite.width ?? 16, this.sprite.height ?? 16, scale
      );
      this.sprite.setOrigin(origin.x, origin.y);
    }
  }

  wakeUp() {
    this.sleepTurnsRemaining = 0;
  }

  beckon(x: number, y: number): void {
    this.wakeUp();
    super.beckon(x, y);
  }

  hearNoise(x: number, y: number): void {
    this.wakeUp();
    super.hearNoise(x, y);
  }

  takeDamage(amount: number, interruptNavigation = true): void {
    super.takeDamage(amount, interruptNavigation);
    if (amount > 0) this.wakeUp();
  }

  protected waitWhileSleeping(): boolean {
    if (this.awareOfPlayer) this.wakeUp();
    if (!this.sleeping) return false;
    const player = this.context.player;
    // Nearby movement wakes a sleeper, but not through walls or invisibility.
    if (player?.x !== undefined && player.y !== undefined &&
        this.x !== undefined && this.y !== undefined &&
        bodyDistance(this, player) <= 2 &&
        enemyCanSeePlayer(this)) {
      this.wakeUp();
      return false;
    }
    this.awareOfPlayer = false;
    this.spendTime("wait");
    return true;
  }

  equip() {
    return;
  }

  refresh() {
    // The scheduler calls refresh once per elapsed world-time unit, regardless
    // of movement speed. Idle input/render frames and inactive floors do not tick.
    if (this.sleeping) this.sleepTurnsRemaining--;
  }

  turn() {
    if (this.waitWhileSleeping()) return;
    enemyTurn(this);
  }

  isOver() {
    return !this.actionReady && !this.moving;
  }

  attack() {
    return this.attackDamage;
  }

  // Archers and casters cannot bring their ranged weapon to bear at touching
  // distance, so they fall back to a weaker sidearm (hilt, claw or dagger).
  // Older saves restore without `meleeDamage`, so the derived half-strength
  // strike keeps old goblins consistent.
  meleeAttack() {
    if (this.rangeValue <= 0) return this.attackDamage;
    return this.meleeDamage ?? Math.max(1, Math.round(this.attackDamage / 2));
  }

  hasMeleeSidearm() {
    return this.rangeValue > 0;
  }

  damage() {
    return 0;
  }

  protection() {
    return this.protectionValue;
  }

  range() {
    return this.rangeValue;
  }

  // Whether an empty item roll still always pays the gold purse. Ordinary
  // monsters leave gold to chance (see onDestroy); treasure-guarding kinds
  // override this on the prototype, so saved instances stay guaranteed too.
  get guaranteedDrop(): boolean {
    return false;
  }

  playDeathAnimation(sprite: Phaser.GameObjects.Sprite): boolean {
    return playMonsterDeath(this.context, sprite, this.name, this.x, this.y, this.footprint);
  }

  onDestroy() {
    this.context.kills = (this.context.kills ?? 0) + 1;
    this.context.player?.gainXp(this.xpValue);
    this.context.player?.artifact?.onMonsterKilled?.();

    const x = this.x;
    const y = this.y;
    // A corpse dragged over the edge drops its loot into the void; the chasm
    // then delivers it to the floor below instead of leaving it hovering over
    // the hole. `fellIntoChasm` is set by dungeon.fallIntoChasm.
    const drop = (instance: Entity): void => {
      rollEquipmentGlyph(instance);
      if (this.fellIntoChasm) {
        const landsBelow = stashChasmFallen(this.context, instance);
        announceDeath(this.context, this, landsBelow
          ? `${this.name} was killed, dropping ${instance.name} into the chasm.`
          : `${this.name} was killed. ${instance.name} is lost in the abyss.`);
        return;
      }
      this.context.entities.push(instance);
      announceDeath(this.context, this, `${this.name} was killed, dropping ${instance.name}.`);
    };

    if (this.loot.length > 0) {
      let lootIndex = Phaser.Math.Between(0, this.loot.length - 1);
      // A Luck weapon glyph improves drops for the whole kill: an empty item
      // roll gets one reroll, and the gold fallback doubles its chance below.
      const lucky = this.context.player?.weapon?.glyph === 'luck';
      if (lucky && !this.loot[lootIndex]) {
        lootIndex = Phaser.Math.Between(0, this.loot.length - 1);
      }
      let item = this.loot[lootIndex];
      // A slot may be a nested group of constructors (e.g. a mimic's
      // wand-or-ring slot): roll down through groups until a constructor
      // remains, choosing a category group before a kind within it.
      while (Array.isArray(item) && item.length > 0) {
        item = item[Phaser.Math.Between(0, item.length - 1)];
      }
      if (item) {
        drop(new item(this.context, x, y));
        return; // An item or gold, never both.
      }
    }

    // If the item roll produced nothing, give a 25% chance of floor currency
    // (50% with a Luck weapon glyph), unless this monster always pays out
    // its purse (guaranteedDrop, e.g. a mimic). Death never credits the
    // wallet; gold uses the normal floor pickup flow.
    const lucky = this.context.player?.weapon?.glyph === 'luck';
    if (this.gold > 0 && (this.guaranteedDrop || Phaser.Math.Between(1, lucky ? 2 : 4) === 1)) {
      drop(new Gold(this.context, x, y, this.gold));
    } else {
      announceDeath(this.context, this, `${this.name} was killed.`);
    }
  }
}
