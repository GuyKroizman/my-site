import type { GameContext } from "./context";
import { terrainFor } from './terrain.ts';

// Ice lifetime, in world-time turns (one normal action).
//
// A frozen tile holds solid for ICE_SOLID_TURNS, then melts gradually over
// ICE_MELT_TURNS turns — one visual melt stage per turn — and becomes water
// at the end of that window. The tile stays feature 'ice' for the entire
// melt, so every ice behaviour is unchanged while melting: grounded entry
// still cripples, shock still does not conduct through it, and a burning
// actor still melts it instantly. Only the stage-4 boundary converts it.
export const ICE_SOLID_TURNS = 20;
export const ICE_MELT_TURNS = 4;
export const ICE_MELT_STAGES = 4;

const EPSILON = 1e-9;

/** Melt stage at age `now - frozenAt`: 0 while solid, 1-4 over the melt. */
export function iceMeltStageAt(frozenAt: number | undefined, now: number): number {
  if (!Number.isFinite(frozenAt) || !Number.isFinite(now)) return 0;
  const age = now - (frozenAt as number);
  if (age < ICE_SOLID_TURNS - EPSILON) return 0;
  return Math.min(ICE_MELT_STAGES, Math.floor(age - ICE_SOLID_TURNS + EPSILON) + 1);
}

/** Whether a tile frozen at `frozenAt` has finished melting by `now`. */
export function iceHasMelted(frozenAt: number | undefined, now: number): boolean {
  return Number.isFinite(frozenAt) && Number.isFinite(now) &&
    now >= (frozenAt as number) + ICE_SOLID_TURNS + ICE_MELT_TURNS - EPSILON;
}

/**
 * Next melt boundary (solid->stage 1, each stage step, melt->water) after
 * `now` for one frozen tile, or Infinity once it has melted.
 */
export function nextIceMeltAt(frozenAt: number | undefined, now: number): number {
  if (!Number.isFinite(frozenAt) || !Number.isFinite(now)) return Infinity;
  for (let step = 0; step <= ICE_MELT_TURNS; step++) {
    const at = (frozenAt as number) + ICE_SOLID_TURNS + step;
    if (at > now + EPSILON) return at;
  }
  return Infinity;
}

/**
 * Soonest ice-melt boundary across the active floor, for the shared
 * terrain-event channel. Legacy ice without a freeze stamp gets a light
 * per-turn check so tickIceMelt can stamp it (and start its clock) promptly.
 */
export function nextIceMeltEvent(context: GameContext): number {
  const now = context.simulationTime ?? 0;
  let next = Infinity;
  terrainFor(context).forEachFeature((_x, _y, tile) => {
    if (tile.feature !== 'ice') return;
    next = Math.min(next, Number.isFinite(tile.iceFrozenAt)
      ? nextIceMeltAt(tile.iceFrozenAt, now)
      : Math.floor(now) + 1);
  });
  return next;
}

/**
 * Advance every ice tile on the active floor to its stage at the current
 * simulation time, converting finished tiles back to water. Returns whether
 * any tile visibly changed (stage step or melt), so the caller can re-sync
 * terrain sprites. Stamping a legacy tile is not a visible change.
 */
export function tickIceMelt(context: GameContext): boolean {
  const now = context.simulationTime ?? 0;
  const tiles = terrainFor(context);
  const iceTiles: Array<{ x: number; y: number; frozenAt?: number; stage: number }> = [];
  tiles.forEachFeature((x, y, tile) => {
    if (tile.feature === 'ice') {
      iceTiles.push({ x, y, frozenAt: tile.iceFrozenAt, stage: tile.iceMeltStage ?? 0 });
    }
  });
  let changed = false;
  for (const tile of iceTiles) {
    if (!Number.isFinite(tile.frozenAt)) {
      tiles.setFeature(tile.x, tile.y, 'ice', { iceFrozenAt: now, iceMeltStage: 0 });
      continue;
    }
    const frozenAt = tile.frozenAt as number;
    if (iceHasMelted(frozenAt, now)) {
      tiles.setFeature(tile.x, tile.y, 'water');
      changed = true;
      continue;
    }
    const stage = iceMeltStageAt(frozenAt, now);
    if (stage !== tile.stage) {
      tiles.setFeature(tile.x, tile.y, 'ice', { iceFrozenAt: frozenAt, iceMeltStage: stage });
      changed = true;
    }
  }
  return changed;
}

/**
 * Pause melt clocks while their floor is inactive (the same treatment gas
 * clouds and actor effects get on floor restore): freeze times shift by the
 * time spent away, so the 20+4 turns are turns on this floor. Legacy ice
 * without a stamp is left alone; it is stamped when next ticked.
 */
export function shiftIceMeltTimers(context: GameContext, pausedTime: number): void {
  if (!Number.isFinite(pausedTime) || pausedTime === 0) return;
  const tiles = terrainFor(context);
  const iceTiles: Array<{ x: number; y: number; frozenAt: number; stage: number }> = [];
  tiles.forEachFeature((x, y, tile) => {
    if (tile.feature === 'ice' && Number.isFinite(tile.iceFrozenAt)) {
      iceTiles.push({ x, y, frozenAt: tile.iceFrozenAt as number, stage: tile.iceMeltStage ?? 0 });
    }
  });
  for (const tile of iceTiles) {
    tiles.setFeature(tile.x, tile.y, 'ice', {
      iceFrozenAt: tile.frozenAt + pausedTime,
      iceMeltStage: tile.stage
    });
  }
}
