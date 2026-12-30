// Centralised combat model.
//
// `resolveAttack` rolls damage and handles attack-attempt behavior (awareness,
// provocation and cover). combatApplication.ts applies successful results;
// callers retain their animations and attack-specific presentation.

import type { Entity } from "./entity";
import type { GameContext } from "./context";
import { canSee } from "./fov";
import { announceMiss, isEnemyVisible } from './combatFeedback';
import { terrainFor } from './terrain';
import {
  hasEffect,
  createBleedingEffect
} from "./effects";
import type { DamageType, StatusEffect } from "./effects";

export type CombatOptions = {
  damageType?: DamageType;
  isRanged?: boolean;
  onHitEffects?: StatusEffect[];
  // A lazy roll preserves thrown-item RNG timing: misses do not roll damage.
  // Wands pass their already-rolled damage (and spend a charge even on a miss).
  baseDamage?: number | (() => number);
  bonusDamage?: number;
};

export type CombatResult = {
  hit: boolean;
  damage: number;
  // Present even at full HP, when the target absorbs fire but heals for zero.
  fireHealing?: number;
  // Physical damage stopped by the defender's armor (net of resistance and
  // vulnerability, capped at the armor's own protection). Zero for misses
  // and non-physical damage.
  absorbedDamage: number;
  crit: boolean;
  surprise?: boolean;
  damageType: DamageType;
  appliedEffects: StatusEffect[];
};

const CRIT_CHANCE = 0.1;
const CRIT_MULTIPLIER = 1.5;
const SURPRISE_BONUS_DAMAGE = 2;
const SURPRISE_BLEED_CHANCE = 0.5;
const WEAKENED_ATTACK_PENALTY = 1;
// Fallback for Strengthened effects saved before the bonus was stored on the
// effect itself; current effects carry their own (level-scaled) value.
const STRENGTHENED_ATTACK_BONUS = 2;

function log(context: GameContext, text: string): void {
  context.messages.unshift(text);
  context.messages = context.messages.slice(0, 20);
}

export function isSurpriseAttack(
  context: GameContext,
  attacker: Entity,
  defender: Entity
): boolean {
  const tiles = terrainFor(context);
  if (
    attacker.x === undefined ||
    attacker.y === undefined ||
    defender.x === undefined ||
    defender.y === undefined
  ) {
    return false;
  }

  // A player defender is surprised when the attacker is outside the player's
  // current field of view.
  if (defender.type === "player") {
    return !context.visibleTiles.has(`${attacker.x},${attacker.y}`) ||
      tiles.isGrassConcealed(attacker.x, attacker.y, defender.x, defender.y);
  }

  // A monster that just rounded cover has not had a chance to react yet.
  if (attacker.type === "player" &&
      (!defender.awareOfPlayer || hasEffect(attacker, "invisible"))) return true;

  // Also allow ambushes when cover currently blocks line of sight.
  const map = context.currentLevel;
  if (!map) return false;

  return !canSee(
    map,
    defender.x,
    defender.y,
    attacker.x,
    attacker.y,
    defender.visionRadius,
    tiles
  );
}

export function resolveAttack(
  context: GameContext,
  attacker: Entity,
  defender: Entity,
  opts: CombatOptions = {}
): CombatResult {
  const damageType = opts.damageType ?? "physical";
  const appliedEffects: StatusEffect[] = [];
  const surprise = isSurpriseAttack(context, attacker, defender);
  // An attempted attack can provoke a dormant creature even if it misses
  // or armor absorbs all damage. Capture surprise before revealing it.
  defender.onAttacked?.(attacker);

  // An attack reveals the player's location even on a miss. Consume the
  // ambush before the next attack, including multiple fast player actions.
  if (attacker.type === "player" && defender.type === "enemy") {
    defender.awareOfPlayer = true;
    defender.lastSeenX = attacker.x;
    defender.lastSeenY = attacker.y;
  }

  // Hit roll (skipped for surprise attacks, which always connect).
  if (!surprise) {
    const roll = Math.random() * 100;
    const accuracy = attacker.effectiveAccuracy ?? attacker.accuracy;
    const evasion = defender.effectiveEvasion ?? defender.evasion;
    if (roll >= accuracy - evasion) {
      const playerAttack = attacker.type === "player" && defender.type === "enemy";
      if (defender.type === 'player' || (playerAttack && isEnemyVisible(context, defender))) {
        context.onSound?.('miss');
      }
      if (evasion > 0) {
        const text = `${defender.type === "player" ? "You dodge" : `${defender.name} dodges`} ${attacker.type === "player" ? "your" : `${attacker.name}'s`} attack.`;
        if (playerAttack) announceMiss(context, defender, text);
        else log(context, text);
      } else {
        const text = `${attacker.type === "player" ? "You miss" : `${attacker.name} misses`} ${defender.type === "player" ? "you" : defender.name}.`;
        if (playerAttack) announceMiss(context, defender, text);
        else log(context, text);
      }
      return {
        hit: false,
        damage: 0,
        absorbedDamage: 0,
        crit: false,
        damageType,
        appliedEffects
      };
    }
  }

  // Base damage (already aggregates equipped gear for heroes). Ranged attacks
  // use the entity's primary attack; close-quarters strikes use its melee
  // damage, which is weaker for archers that switch to a sidearm. Plain-object
  // test doubles may omit the optional accessor.
  let damage = opts.baseDamage !== undefined
    ? (typeof opts.baseDamage === 'function' ? opts.baseDamage() : opts.baseDamage)
    : opts.isRanged ? attacker.attack() : (attacker.meleeAttack?.() ?? attacker.attack());
  damage += opts.bonusDamage ?? 0;
  if (hasEffect(attacker, "weakened")) {
    damage = Math.max(0, damage - WEAKENED_ATTACK_PENALTY);
  }
  const strengthened = (attacker.effects ?? []).find((e) => e.id === "strengthened");
  if (strengthened) {
    damage += strengthened.damageBonus ?? STRENGTHENED_ATTACK_BONUS;
  }

  // Crit roll. Berserk-Strengthened raises the chance by its stored bonus.
  const critChance = Math.min(1, CRIT_CHANCE + (strengthened?.critBonus ?? 0));
  const crit = Math.random() < critChance;
  if (crit) {
    damage = Math.round(damage * CRIT_MULTIPLIER);
  }

  // Surprise bonus: extra damage and (physical only) a chance to bleed.
  if (surprise) {
    damage += SURPRISE_BONUS_DAMAGE;
    if (damageType === "physical" && Math.random() < SURPRISE_BLEED_CHANCE) {
      appliedEffects.push(createBleedingEffect(2));
    }
  }

  // Attacker-declared on-hit effects (e.g. a ghoul's bleed).
  for (const effect of opts.onHitEffects ?? []) {
    appliedEffects.push(effect);
  }

  // Convert the whole hit before resistance, including on older saves that
  // still have the Fire Elemental's former two points of fire resistance.
  const fireHealing = damageType === 'fire' ? defender.fireHealing?.(damage) : undefined;

  // Reduction: armor (physical only) + resistance, offset by vulnerability.
  const armor = damageType === "physical" ? defender.protection() : 0;
  const resistance = defender.resistance[damageType] ?? 0;
  const vulnerability = defender.vulnerability[damageType] ?? 0;
  const reduction = armor + resistance - vulnerability;

  let absorbedDamage = 0;
  if (reduction > 0) {
    const absorbed = Math.min(damage, reduction);
    // Credit only the defender's armor portion of the stopped damage.
    absorbedDamage = Math.min(absorbed, Math.max(0, armor));
    damage -= absorbed;
    // The attack summary reports final damage; don't add a separate armor log.
  } else if (reduction < 0) {
    damage += -reduction;
  }

  damage = Math.max(0, damage);
  if (surprise) context.onSurpriseAttack?.(defender);

  return {
    hit: true,
    damage: fireHealing === undefined ? damage : 0,
    fireHealing,
    absorbedDamage,
    crit,
    surprise,
    damageType,
    appliedEffects
  };
}
