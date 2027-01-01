// Status-effect system.
//
// Effects tick once per unit of elapsed simulation time, independently of
// movement/attack speed. Speed modifiers are read when actions are scheduled;
// rooted/terrified are enforced when actors choose an action. Frozen consumes
// one scheduled action. Combat modifiers are read by combat.resolveAttack.

import type { Entity } from "./entity";
import type { GameContext } from "./context";
import { showFireAbsorption, spawnEntityFloatingText } from "./floatingText";
import { terrainFor } from './terrain';
import { announceHit, isEnemyVisible } from './combatFeedback';
import dungeon from "./dungeon";
import { actorFootprint } from "./actorBodies.ts";
import { footprintContains } from "./footprint.ts";
import { logStatusEffect as log, removeEffect as removeStatusEffect, tickEffects as tickStatusEffects } from './effectLifecycle.ts';

export type DamageType =
  | "physical"
  | "fire"
  | "ice"
  | "shock"
  | "poison"
  | "magic";

export type StatusEffect = {
  id: string;
  name: string;
  duration: number;
  // Short, human-readable explanation shown in the character modal/tooltip.
  description?: string;
  // Haste buffs can carry their own movement multiplier (the usual buff is 2x).
  speedMultiplier?: number;
  // Each buff has its own tick phase, so a buff applied at t=0.5 lasts
  // its full duration rather than expiring at the next integer boundary.
  nextTick?: number;
  // When true, `tickEffects` does not auto-decrement `duration`; the effect
  // is expected to remove itself (see `frozen`).
  manualExpiry?: boolean;
  // Serializable state used to undo blindness without a closure-only value.
  originalAccuracy?: number;
  // Potion of Healing bookkeeping: health still to be delivered and the
  // amount each tick pays out. Kept on the effect so a save/load resumes with
  // the unspent healing intact.
  remainingHeal?: number;
  healPerTick?: number;
  // Strong frog toxin persists through save/load; omitted in legacy poison.
  poisonDamage?: number;
  // Per-turn damage of a fall wound, scaled to the floor it was earned on.
  woundDamage?: number;
  // Grass tiles a burning actor has stood on or next to since its last tick.
  // They catch fire at the next burning tick — the turn after the actor
  // caught fire or moved beside them — even if it has since moved away.
  // Plain data only, so a pending burn survives save/load with the effect.
  pendingGrassIgnition?: Array<{ x: number; y: number }>;
  // Per-hit bonuses carried by the Strengthened effect: flat attack damage and
  // extra critical chance (a fraction, so 0.15 means +15 percentage points).
  // Kept on the effect so a save/load preserves the values rolled when the
  // buff began; absent on effects from older saves, which fall back to the
  // original flat bonus in combat.
  damageBonus?: number;
  critBonus?: number;
  apply?(entity: Entity, context: GameContext): void;
  tick?(entity: Entity, context: GameContext): void;
  remove?(entity: Entity, context: GameContext): void;
};

// Damage ticks are worth a distant sound even when the victim is unseen, while
// a status application or expiry stays silent off screen.
function logDamage(entity: Entity, text: string): void {
  announceHit(entity.context, entity, text, true);
}

function showFloatingDamage(entity: Entity): boolean {
  return isEnemyVisible(entity.context, entity);
}

// The original flat Strengthened bonus. Still the default for sources that
// pass no explicit bonus (the Brute's enrage) and the fallback combat uses
// for effects saved before bonuses were stored on the effect.
export const STRENGTHENED_DEFAULT_DAMAGE_BONUS = 2;

// Extra critical chance while Berserk-Strengthened, on top of combat's 10%.
export const BERSERK_CRIT_BONUS = 0.15;

// Berserk damage grows with the hero: +2 at levels 1-2, then +1 every two
// levels (level 10 hits for +6, level 19 for +11), roughly tracking the
// hero's own +1 base attack per level without doubling full damage.
export function berserkDamageBonusForLevel(heroLevel: number): number {
  const level = Number.isFinite(heroLevel) ? Math.max(1, Math.floor(heroLevel)) : 1;
  return STRENGTHENED_DEFAULT_DAMAGE_BONUS + Math.floor((level - 1) / 2);
}

export function hasEffect(entity: Entity, effectId: string): boolean {
  return entity.effects.some((e) => e.id === effectId);
}

export function applyEffect(entity: Entity, effect: StatusEffect, affectTerrain = true): void {
  if (entity.type === 'player' && entity.context?.dogFetchActive) return;
  // A poison-immune creature (e.g. the Deadly Frog) shrugs off every poison
  // source, not just the cloud it exhales.
  if (effect.id === "poisoned" && entity.poisonImmune) return;
  if (effect.id === "terrified" && entity.terrorImmune) return;
  // Area splashes handle their own bounded terrain footprint. Other frost
  // sources still affect nearby water, even if the actor cannot be frozen.
  if (affectTerrain && effect.id === "frozen" && entity.x !== undefined && entity.y !== undefined) {
    entity.context.onFrostTerrain?.(entity.x, entity.y);
  }
  // Recovery lasts until an actual action is committed, not a timer: even
  // multiple fast frost attackers cannot take away the victim's next action.
  if (effect.id === "frozen" && (entity.freezeImmune || entity.freezeRecovery)) return;
  const existing = entity.effects.find((e) => e.id === effect.id);
  if (existing) {
    existing.duration = Math.max(existing.duration, effect.duration);
    // A stronger haste replaces a weaker one; refreshing with a weaker buff
    // must not cancel the 4x speed from a Potion of Haste.
    if (effect.id === "haste" && (effect.speedMultiplier ?? 2) > (existing.speedMultiplier ?? 2)) {
      existing.speedMultiplier = effect.speedMultiplier;
      existing.description = effect.description;
    }
    if (effect.id === "poisoned") {
      existing.poisonDamage = Math.max(existing.poisonDamage ?? 1, effect.poisonDamage ?? 1);
    }
    if (effect.id === "wounded") {
      existing.woundDamage = Math.max(existing.woundDamage ?? 1, effect.woundDamage ?? 1);
    }
    if (effect.id === "strengthened") {
      // Re-drinking while buffed can only raise the stakes, never dilute a
      // stronger roll (e.g. after levelling up mid-buff).
      existing.damageBonus = Math.max(
        existing.damageBonus ?? STRENGTHENED_DEFAULT_DAMAGE_BONUS,
        effect.damageBonus ?? STRENGTHENED_DEFAULT_DAMAGE_BONUS
      );
      existing.critBonus = Math.max(existing.critBonus ?? 0, effect.critBonus ?? 0);
    }
    existing.nextTick = (entity.context.simulationTime ?? 0) + 1;
    // Refresh silently; the active status remains visible.
    return;
  }

  const applied: StatusEffect = {
    ...effect,
    nextTick: (entity.context.simulationTime ?? 0) + 1
  };
  entity.effects.push(applied);
  if ((effect.id === 'burning' || effect.id === 'frozen') && isEnemyVisible(entity.context, entity)) {
    entity.context.onSound?.(effect.id === 'burning' ? 'ignite' : 'freeze');
  }
  applied.apply?.(entity, entity.context);
  log(entity, `${entity.type === "player" ? "You are" : `${entity.name} is`} ${applied.name}.`);
}

export function removeEffect(entity: Entity, effectId: string): void {
  removeStatusEffect(entity, effectId);
}

export function tickEffects(entity: Entity, context: GameContext): void {
  tickStatusEffects(entity, context);
}

// Grass underfoot or cardinally adjacent to a tile. Diagonal contact never
// ignites grass, matching the spread rule in dungeon.igniteGrass.
function grassTilesAtOrAdjacentTo(context: GameContext, x: number, y: number): Array<{ x: number; y: number }> {
  const tiles = terrainFor(context);
  if (typeof tiles?.getFeature !== "function") return [];
  const found: Array<{ x: number; y: number }> = [];
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = x + dx;
    const ny = y + dy;
    if (tiles.getFeature(nx, ny) === "grass") found.push({ x: nx, y: ny });
  }
  return found;
}

// Queue tiles on the effect instance itself. Always reassign, never mutate in
// place: applyEffect shallow-copies the factory object, so a shared array
// would leak one actor's pending burn into the next application.
export function queueGrassIgnition(effect: StatusEffect, tiles: Array<{ x: number; y: number }>): void {
  if (!tiles.length) return;
  const queued = new Map((effect.pendingGrassIgnition ?? [])
    .map(tile => [`${tile.x},${tile.y}`, tile] as const));
  for (const tile of tiles) queued.set(`${tile.x},${tile.y}`, tile);
  effect.pendingGrassIgnition = [...queued.values()];
}

export function createBurningEffect(duration = 9): StatusEffect {
  return {
    id: "burning",
    name: "Burning",
    duration,
    apply(entity, context) {
      if (entity.x === undefined || entity.y === undefined || entity.isFlying) return;
      queueGrassIgnition(this, grassTilesAtOrAdjacentTo(context, entity.x, entity.y));
    },
    tick(entity, context) {
      // Adjacent grass catches fire on the turn after: at this tick, ignite
      // the grass queued when the actor caught fire or moved (even if it has
      // since moved away), plus whatever grass is underfoot or cardinally
      // adjacent right now. A grounded actor in water is doused instead.
      // Headless fixtures may load this module without the dungeon binding;
      // the typeof guard keeps the tick a plain damage tick there.
      if ((entity.type === "player" || entity.type === "enemy") &&
          entity.healthPoints > 0 && !entity.isFlying &&
          entity.x !== undefined && entity.y !== undefined &&
          context && typeof dungeon !== "undefined" && typeof dungeon.igniteGrass === "function") {
        const queued = this.pendingGrassIgnition ?? [];
        this.pendingGrassIgnition = undefined;
        const tiles = terrainFor(context);
        const inWater = typeof tiles?.getFeature === "function" &&
          tiles.getFeature(entity.x, entity.y) === "water";
        const toIgnite = inWater ? []
          : [...queued, ...grassTilesAtOrAdjacentTo(context, entity.x, entity.y)];
        // Ignite before the damage below: the actor is alive at the tick that
        // spreads its fire, even when that same tick kills it.
        const seen = new Set<string>();
        for (const tile of toIgnite) {
          const key = `${tile.x},${tile.y}`;
          if (seen.has(key)) continue;
          seen.add(key);
          dungeon.igniteGrass(context, entity, tile.x, tile.y);
        }
      }
      const amount = 1;
      if (entity.fireHealing) {
        const healed = entity.fireHealing(amount);
        entity.healthPoints += healed;
        if (healed > 0 && isEnemyVisible(context, entity)) showFireAbsorption(entity, healed);
        return;
      }
      entity.takeDamage(amount);
      if (showFloatingDamage(entity)) spawnEntityFloatingText(entity, `-${amount}`);
      logDamage(entity, `${entity.type === "player" ? "You burn" : `${entity.name} burns`} for ${amount} fire damage.`);
    }
  };
}

export function createPoisonedEffect(duration = 3, poisonDamage = 1): StatusEffect {
  return {
    id: "poisoned",
    name: "Poisoned",
    duration,
    poisonDamage,
    tick(entity) {
      const amount = this.poisonDamage ?? 1;
      entity.takeDamage(amount);
      if (showFloatingDamage(entity)) spawnEntityFloatingText(entity, `-${amount}`);
      logDamage(entity, `${entity.type === "player" ? "You take" : `${entity.name} takes`} ${amount} poison damage.`);
    }
  };
}

export function createBleedingEffect(duration = 3): StatusEffect {
  return {
    id: "bleeding",
    name: "Bleeding",
    duration,
    tick(entity) {
      const amount = 1;
      entity.takeDamage(amount);
      if (showFloatingDamage(entity)) spawnEntityFloatingText(entity, `-${amount}`);
      logDamage(entity, `${entity.type === "player" ? "You bleed" : `${entity.name} bleeds`} for ${amount} physical damage.`);
    }
  };
}

// Lingering damage from a chasm fall. Kept distinct from `bleeding` so a fall
// is visible as its own status, and deliberately not curable by a Potion of
// Healing: the hero has to reach the next floor and live with the wounds.
export function createWoundedEffect(duration = 7, woundDamage = 1): StatusEffect {
  return {
    id: "wounded",
    name: "Wounded",
    duration,
    woundDamage,
    tick(entity) {
      const amount = this.woundDamage ?? 1;
      entity.takeDamage(amount);
      if (showFloatingDamage(entity)) spawnEntityFloatingText(entity, `-${amount}`);
      logDamage(entity, `${entity.type === "player" ? "Your wounds bleed" : `${entity.name}'s wounds bleed`} for ${amount} damage.`);
    }
  };
}

export function createRegenerationEffect(duration = 4): StatusEffect {
  return {
    id: "regeneration",
    name: "Regeneration",
    duration,
    tick(entity) {
      if (entity.healthPoints >= entity.maxHealthPoints) return;

      const amount = 1;
      entity.healthPoints = Math.min(
        entity.maxHealthPoints,
        entity.healthPoints + amount
      );
      spawnEntityFloatingText(entity, `+${amount}`, "#6aff6a");
      // Routine healing is reflected in the health display.
    }
  };
}

// Potion of Healing: the banked remainder is paid out over a handful of turns
// after the immediate burst, so a flask drunk mid-fight keeps mending. The
// amount was already capped to the hero's missing health when it was drunk.
// manualExpiry keeps unspent healing from evaporating at full health.
export const POTION_HEAL_TICKS = 10;

export function createPotionHealingEffect(duration = POTION_HEAL_TICKS, totalHeal = 0): StatusEffect {
  return {
    id: "potion-healing",
    name: "Mending",
    description: "Recovering health over time from a Potion of Healing.",
    duration,
    manualExpiry: true,
    remainingHeal: totalHeal,
    healPerTick: Math.max(1, Math.ceil(totalHeal / duration)),
    tick(entity) {
      if (!this.remainingHeal || this.remainingHeal <= 0) {
        removeEffect(entity, "potion-healing");
        return;
      }
      if (entity.healthPoints >= entity.maxHealthPoints) return;

      const amount = Math.min(
        this.healPerTick ?? 1,
        this.remainingHeal,
        entity.maxHealthPoints - entity.healthPoints
      );
      entity.healthPoints += amount;
      this.remainingHeal -= amount;
      spawnEntityFloatingText(entity, `+${amount}`, "#6aff6a");
      if (this.remainingHeal <= 0) removeEffect(entity, "potion-healing");
    }
  };
}

// Timed penalties a Potion of Healing washes away immediately. Permanent or
// structural conditions (curses, the frozen action lock, levitation) are
// deliberately absent: the flask cures, it does not dispel everything.
const CURABLE_DEBUFF_IDS = new Set([
  "burning", "poisoned", "bleeding", "chilled", "weakened", "crippled",
  "blinded", "rooted", "confused", "terrified", "stunned"
]);

export function cureDebuffs(entity: Entity): string[] {
  const cured: string[] = [];
  for (const effect of [...entity.effects]) {
    if (!CURABLE_DEBUFF_IDS.has(effect.id)) continue;
    const index = entity.effects.indexOf(effect);
    if (index === -1) continue;
    entity.effects.splice(index, 1);
    effect.remove?.(entity, entity.context);
    cured.push(effect.name);
  }
  return cured;
}

export function createFrozenEffect(duration = 1): StatusEffect {
  return {
    id: "frozen",
    name: "Frozen",
    duration,
    manualExpiry: true
  };
}

// Frost trap's lasting bite: every move and attack costs twice as long (see
// timing.actionCost). Ticks per world-time unit like other buffs, so 10 units
// cover roughly five slowed moves. Applied by the trap independently of
// `frozen`, so the recovery window above never blocks the slow.
export function createChilledEffect(duration = 10): StatusEffect {
  return {
    id: "chilled",
    name: "Chilled",
    duration
  };
}

export function createWeakenedEffect(duration = 3): StatusEffect {
  return {
    id: "weakened",
    name: "Weakened",
    duration
  };
}

export function createCrippledEffect(duration = 3): StatusEffect {
  return {
    id: "crippled",
    name: "Crippled",
    duration
  };
}

// Extra timed buff behind the Berserk Potion and the Brute's enrage.
// Defaults keep the original flat +2 with no crit bonus for monster sources;
// the potion passes its level-scaled bonus and crit bonus explicitly.
export function createStrengthenedEffect(
  duration = 10,
  damageBonus = STRENGTHENED_DEFAULT_DAMAGE_BONUS,
  critBonus = 0
): StatusEffect {
  return {
    id: "strengthened",
    name: "Strengthened",
    duration,
    damageBonus,
    critBonus
  };
}

// Ongoing penalty applied by cursed gear while it stays
// equipped. `manualExpiry` keeps it active until the curse is lifted with a
// Scroll of Remove Curse and the item is unequipped.
export function createCursedEffect(): StatusEffect {
  return {
    id: "cursed",
    name: "Cursed",
    duration: Number.POSITIVE_INFINITY,
    manualExpiry: true,
    tick(entity) {
      const amount = 1;
      entity.takeDamage(amount);
      if (showFloatingDamage(entity)) spawnEntityFloatingText(entity, `-${amount}`);
      logDamage(entity, `${entity.type === "player" ? "You are cursed and take" : `${entity.name} is cursed and takes`} ${amount} damage.`);
    }
  };
}

// --- Phase 6 / 11 additive effect factories ---

// Makes the entity fade out while it lasts. True stealth (monsters ignoring
// the player) lives in ai.ts and is intentionally not wired here.
export function createInvisibleEffect(duration = 10): StatusEffect {
  return {
    id: "invisible",
    name: "Invisible",
    duration,
    apply(entity) {
      entity.sprite?.setAlpha(0.4);
    },
    remove(entity) {
      entity.sprite?.setAlpha(1);
    }
  };
}

// Speeds up movement (never attacks) by the given multiplier while active.
// The default 2x keeps the ordinary Haste buff behavior; the Potion of Haste
// uses 4x with a longer duration.
export function createHasteEffect(duration = 8, speedMultiplier = 2): StatusEffect {
  return {
    id: "haste",
    name: "Haste",
    duration,
    speedMultiplier,
    description: speedMultiplier === 2
      ? "Doubles movement speed."
      : `Moves at ${speedMultiplier}× speed.`
  };
}

// Flight bypasses ground contact. Expiry over a chasm queues a fall; floor
// transitions resolve outside the scheduler's current actor/effect iteration.
export function createLevitatingEffect(duration = 20): StatusEffect {
  return {
    id: "levitating",
    name: "Levitating",
    duration,
    remove(entity, context) {
      dungeon.expireLevitation(context, entity);
    }
  };
}

// Feared monsters run away from the player. Fleeing is a minimal, self-
// contained implementation that moves the monster one walkable tile away and
// skips the rest of its turn.
export function createTerrifiedEffect(duration = 4): StatusEffect {
  return {
    id: "terrified",
    name: "Terrified",
    duration
  };
}

// Charmed monsters refuse to fight or chase (see ai.ts). Timed like other
// debuffs; no sprite changes, the AI reads `hasEffect(entity, "charmed")`.
export function createCharmedEffect(duration = 4): StatusEffect {
  return {
    id: "charmed",
    name: "Charmed",
    duration
  };
}

export function createConfusedEffect(duration = 4): StatusEffect {
  return { id: "confused", name: "Confused", duration };
}

// Vision effects are resolved dynamically by scene0; expiry restores normal sight.
export function createTorchEffect(duration = 100): StatusEffect {
  return { id: "torch", name: "Torchlight", duration };
}

export function createMagicalSightEffect(duration = 20): StatusEffect {
  return { id: "magical-sight", name: "Magical Sight", duration };
}

export function createMindVisionEffect(duration = 20): StatusEffect {
  return { id: "mind-vision", name: "Mind Vision", duration };
}

// Reduces sight to the current cell and lowers accuracy until expiry.
export function createBlindedEffect(duration = 4): StatusEffect {
  return {
    id: "blinded",
    name: "Blinded",
    duration,
    apply(entity) {
      this.originalAccuracy = entity.accuracy;
      entity.accuracy = Math.max(0, entity.accuracy - 25);
    },
    remove(entity) {
      if (this.originalAccuracy !== undefined) {
        entity.accuracy = this.originalAccuracy;
        this.originalAccuracy = undefined;
      }
    }
  };
}

// Prevents movement (but not attacking) while active.
export function createRootedEffect(duration = 3): StatusEffect {
  return {
    id: "rooted",
    name: "Rooted",
    duration
  };
}

// Unlike frozen, a wall stun consumes several actions, independent of speed.
export function createStunnedEffect(duration = 3): StatusEffect {
  return { id: "stunned", name: "Stunned", duration, manualExpiry: true };
}

const EFFECT_DESCRIPTIONS: Record<string, string> = {
  burning: "Takes 1 fire damage per turn. Grass underfoot or next to the burning actor catches fire on the following turn, and flames then spread through grass one tile per turn.",
  poisoned: "Takes 1 poison damage per turn.",
  bleeding: "Takes 1 physical damage per turn.",
  wounded: "Takes damage per turn from a fall.",
  regeneration: "Restores 1 health per turn.",
  "potion-healing": "Recovers health over time from a Potion of Healing.",
  frozen: "Loses one scheduled action.",
  stunned: "Cannot act; duration counts remaining skipped actions.",
  chilled: "Moves and attacks at half speed.",
  weakened: "Deals 1 less attack damage.",
  crippled: "Moves at half speed.",
  cursed: "Takes 1 damage per turn while cursed.",
  invisible: "Monsters cannot see you until you attack.",
  haste: "Doubles movement speed.",
  levitating: "Floats over chasms and ground hazards.",
  terrified: "Flees from the player.",
  charmed: "Refuses to fight or chase.",
  confused: "Movement picks a random direction.",
  torch: "Lights the area on dark floors.",
  "magical-sight": "Sees through walls in a 12-tile radius.",
  "mind-vision": "Reveals living monsters and the tiles around them through fog. Wraiths cannot be sensed.",
  blinded: "Sight reduced to your tile; accuracy -25.",
  rooted: "Cannot move.",
  "chalice-nourishment": "Restores suppression over time from the Chalice of Suppression.",
  "chalice-drain": "Lets the evil affliction gnaw suppression over time from a cursed Chalice of Suppression."
};

export function describeEffect(effect: StatusEffect): string {
  if (effect.id === "poisoned" && !effect.description) {
    return `Takes ${effect.poisonDamage ?? 1} poison damage per turn.`;
  }
  if (effect.id === "wounded" && !effect.description) {
    return `Takes ${effect.woundDamage ?? 1} damage per turn from a fall.`;
  }
  if (effect.id === "strengthened") {
    const damageBonus = effect.damageBonus ?? STRENGTHENED_DEFAULT_DAMAGE_BONUS;
    const critBonus = effect.critBonus ?? 0;
    return critBonus > 0
      ? `Deals ${damageBonus} bonus attack damage; critical chance +${Math.round(critBonus * 100)}%.`
      : `Deals ${damageBonus} bonus attack damage.`;
  }
  return effect.description ?? EFFECT_DESCRIPTIONS[effect.id] ?? "";
}

// The cinematic reserves a round of destinations before animating the crowd.
// Ordinary terror turns move the sprite immediately via fleeStep below.
export function fleeDestination(entity: Entity, context: GameContext,
  accept?: (x: number, y: number) => boolean): { x: number; y: number } | undefined {
  const { isBlocking } = terrainFor(context);
  const player = context.player;
  const map = context.currentLevel;
  if (!player || !map) return;
  if (player.x === undefined || player.y === undefined) return;
  if (entity.x === undefined || entity.y === undefined) return;

  const ex = entity.x;
  const ey = entity.y;
  const px = player.x;
  const py = player.y;
  const w = map[0].length;
  const h = map.length;

  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [-1, -1], [1, -1], [-1, 1], [1, 1]
  ];

  // Prefer the step that increases distance from the player the most.
  dirs.sort((a, b) => {
    const da = (ex + a[0] - px) ** 2 + (ey + a[1] - py) ** 2;
    const db = (ex + b[0] - px) ** 2 + (ey + b[1] - py) ** 2;
    return db - da;
  });

  for (const [dx, dy] of dirs) {
    const nx = ex + dx;
    const ny = ey + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    if (map[ny][nx] !== 0 || isBlocking(nx, ny)) continue;
    if (dx && dy && (map[ey][nx] !== 0 || map[ny][ex] !== 0 ||
        isBlocking(nx, ey) || isBlocking(ex, ny))) continue;

    const fp = actorFootprint(entity);
    const multi = fp.width > 1 || fp.height > 1;
    const occupied = multi
      ? context.entities.some(o => o !== entity && !!o.sprite &&
          o.x !== undefined && o.y !== undefined && footprintContains(fp, nx, ny, o.x, o.y))
      : context.entities.some(o => o !== entity && !!o.sprite && o.x === nx && o.y === ny);
    if (occupied) continue;
    if (multi && !dungeon.canFootprintOccupy(context, entity, nx, ny, { swept: true })) continue;

    if (!accept || accept(nx, ny)) return { x: nx, y: ny };
  }
}

export function fleeStep(entity: Entity, context: GameContext): boolean {
  const step = fleeDestination(entity, context);
  if (!step) return false;
  entity.x = step.x;
  entity.y = step.y;
  if (entity.sprite && context.map) {
    entity.sprite.setPosition(context.map.tileToWorldX(step.x)!, context.map.tileToWorldY(step.y)!);
  }
  return true;
}
