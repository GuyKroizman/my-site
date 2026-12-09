// Pure rules for the Wand Factory gate, distiller and stairs accident.
// No Phaser, scene or terrain-store access here: callers pass in the damage
// a zap dealt, the current simulation time and the carried items, and get
// plain decisions back. Scene and hero code apply those decisions to the
// live floor.

/** A fire zap must deal at least this damage to raise the gate one step. */
export const GATE_DAMAGE_THRESHOLD = 6;
/** Counting hits needed to lock the gate fully open. */
export const GATE_MAX_HEIGHT = 6;
/**
 * Decay is scheduled just past the next whole turn after a counting hit, so
 * a zap fired exactly one turn later (the normal zap cost) always lands
 * first and resets the clock instead of racing the decay tick.
 */
export const GATE_DECAY_EPSILON = 0.001;
/** Turns the distiller's tray must stand empty before the next flask is ready. */
export const DISTILLER_REFILL_TURNS = 10;
/** Carrying more liquid flame flasks than this across floor 10's stairs shatters them all. */
export const STAIRS_FLASK_LIMIT = 6;

export const LIQUID_FLAME_POTION_NAME = 'Potion of Liquid Flame';

/** Whether one zap's rolled damage raises the gate a step. Fire only, 6+. */
export function gateZapRaises(damageType: string, damage: number): boolean {
  return damageType === 'fire' && Number.isFinite(damage) && damage >= GATE_DAMAGE_THRESHOLD;
}

/** When the raised gate next sinks after a counting hit at `now`. */
export function nextGateDecayAfterHit(now: number): number {
  return now + 1 + GATE_DECAY_EPSILON;
}

/**
 * How many one-step decays fall due by `now` for a gate whose next decay is
 * at `nextDecayAt`, capped at its current height. Used both for the regular
 * per-turn tick and for catching up after time spent on other floors.
 */
export function gateDecaySteps(now: number, nextDecayAt: number, height: number): number {
  if (!Number.isFinite(now) || !Number.isFinite(nextDecayAt) || height <= 0 || now < nextDecayAt) return 0;
  return Math.min(height, Math.floor(now - nextDecayAt) + 1);
}

/** Whether floor 10's upstairs is locked for the hero until the gate locks fully open. */
export function factoryUpstairsLocked(floor: number, gateHeight: number): boolean {
  return floor === 10 && !(Number.isFinite(gateHeight) && gateHeight >= GATE_MAX_HEIGHT);
}

/** When a distiller flask becomes ready, given when its tray last stood empty. */
export function distillerReadyAt(emptySince: number): number {
  return emptySince + DISTILLER_REFILL_TURNS;
}

/** Total flasks of liquid flame among carried items (stacks count per flask). */
export function countLiquidFlameFlasks(items: Array<{ name?: string; count?: number }>): number {
  let total = 0;
  for (const item of items) {
    if (item.name !== LIQUID_FLAME_POTION_NAME) continue;
    const count = Math.floor(item.count ?? 1);
    if (Number.isFinite(count) && count > 0) total += count;
  }
  return total;
}

/** Whether using the stairs across the floor-10 boundary triggers the accident. */
export function stairsAccidentTriggers(carriedFlasks: number): boolean {
  return carriedFlasks > STAIRS_FLASK_LIMIT;
}
