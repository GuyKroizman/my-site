// Body-aware visibility and grass concealment.
//
// Rendering and combat feedback used to key off `entity.x/y` alone. The 3x3
// Writhing Maw's centre can be two tiles away (hidden by tall grass) while its
// exposed edge is adjacent to the hero and in melee range. A creature is
// visible when any occupied cell is visible, and is concealed only when every
// occupied cell is grass-concealed.
import { actorFootprint } from './actorBodies.ts';
import { footprintTiles } from './footprint.ts';

type Positioned = {
  x?: number;
  y?: number;
  footprint?: { width: number; height: number; originX: number; originY: number };
  bodyRadius?: number;
  // Chests and mimics stand above grass on their own tile.
  visibleAboveGrass?: boolean;
};

export type ConcealmentTest = (x: number, y: number) => boolean;

/** Any one occupied cell is inside the current field of view. */
export function actorHasVisibleTile(
  actor: Positioned, visibleTiles: ReadonlySet<string>
): boolean {
  if (actor.x === undefined || actor.y === undefined) return false;
  for (const [x, y] of footprintTiles(actorFootprint(actor), actor.x, actor.y)) {
    if (visibleTiles.has(`${x},${y}`)) return true;
  }
  return false;
}

/** True only when every occupied cell is grass-concealed. */
export function actorIsConcealed(
  actor: Positioned, isConcealed: ConcealmentTest
): boolean {
  if (actor.x === undefined || actor.y === undefined) return true;
  for (const [x, y] of footprintTiles(actorFootprint(actor), actor.x, actor.y)) {
    if (!entityIsGrassConcealed(actor, x, y, isConcealed)) return false;
  }
  return true;
}

/** Visibility for monsters and immediate combat feedback: at least one
 * occupied cell must be both currently visible and not grass-concealed.
 * Concealment of unseen cells must not reveal a body whose only visible cell
 * is the grass-covered centre. */
export function actorIsVisible(
  actor: Positioned, visibleTiles: ReadonlySet<string>, isConcealed: ConcealmentTest
): boolean {
  if (actor.x === undefined || actor.y === undefined) return false;
  for (const [x, y] of footprintTiles(actorFootprint(actor), actor.x, actor.y)) {
    if (visibleTiles.has(`${x},${y}`) && !entityIsGrassConcealed(actor, x, y, isConcealed)) return true;
  }
  return false;
}

export type MindVisionActor = Positioned & {
  type: string;
  healthPoints?: number;
  isDecoy?: boolean;
  hiddenFromMindVision?: boolean;
};

/** Whether Mind Vision senses this actor at all. Every living monster on
 * the floor qualifies — through walls, fog and concealment — except
 * illusory decoys (mirror images) and actors hidden from the sense entirely
 * (spectral wraiths; see `hiddenFromMindVision`). */
export function mindVisionSenses(entity: {
  type: string;
  healthPoints?: number;
  isDecoy?: boolean;
  hiddenFromMindVision?: boolean;
}): boolean {
  return entity.type === 'enemy'
    && (entity.healthPoints ?? 0) > 0
    && !entity.isDecoy
    && !entity.hiddenFromMindVision;
}

/** Tiles Mind Vision clears around sensed monsters: each occupied tile plus
 * its surrounding ring (a 3x3 for ordinary monsters; the footprint expanded
 * by one tile for wide ones), regardless of walls. Recomputed from current
 * positions, so the clear window follows monsters as they move each turn.
 * Presentation only — the caller keeps these out of exploration memory and
 * optical targeting sight. */
export function mindVisionRevealTiles(entities: Iterable<MindVisionActor>): Set<string> {
  const tiles = new Set<string>();
  for (const entity of entities) {
    if (!mindVisionSenses(entity) || entity.x === undefined || entity.y === undefined) continue;
    for (const [x, y] of footprintTiles(actorFootprint(entity), entity.x, entity.y)) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) tiles.add(`${x + dx},${y + dy}`);
      }
    }
  }
  return tiles;
}

export type RenderedEntity = Positioned & {
  type: string;
  moving?: boolean;
  sprite?: { x: number; y: number };
};

/** The grass directly under a tall object does not hide its occupant: a chest
 * or mimic shows over it. Grass elsewhere is still handled by the FOV, which
 * keeps tiles past it out of `visibleTiles`. */
export function entityIsGrassConcealed(
  entity: Positioned, x: number | undefined, y: number | undefined,
  isConcealed: ConcealmentTest
): boolean {
  if (entity.visibleAboveGrass || x === undefined || y === undefined) return false;
  return isConcealed(x, y);
}

/** Scene0's reveal rule as a pure helper so it can be tested without Phaser.
 * `visible` is the caller's render set (optical sight, plus Mind Vision
 * reveal tiles when that effect is active); `rendered` also needs an in-view
 * cell (or an already-known tile for remembered items) and an unblocked
 * foreground slot. */
export function resolveEntityVisibility(
  entity: RenderedEntity,
  options: {
    visibleTiles: ReadonlySet<string>;
    isSeen: (x: number, y: number) => boolean;
    isGrassConcealed: ConcealmentTest;
    foreground: ReadonlySet<object>;
  }
): { visible: boolean; rendered: boolean } {
  if (entity.x === undefined || entity.y === undefined) {
    return { visible: false, rendered: false };
  }
  const concealed: ConcealmentTest = (x, y) =>
    entityIsGrassConcealed(entity, x, y, options.isGrassConcealed);
  // Movement reserves logical x/y before its tween starts. In particular a
  // blast can reserve a tile well outside sight while the entire creature is
  // still on screen. Follow the animated tile anchor for rendering only, so
  // the body slides out of (or into) view instead of disappearing/popping in
  // at impact. Combat, targeting and occupancy still use logical coordinates.
  // Sprite anchors use 16px tiles, including the centre-anchored 3x3 Maw.
  const body = entity.moving && entity.sprite
    ? { x: Math.round(entity.sprite.x / 16), y: Math.round(entity.sprite.y / 16),
      footprint: actorFootprint(entity), visibleAboveGrass: entity.visibleAboveGrass }
    : entity;
  const visible = entity.type === 'enemy'
    ? actorIsVisible(body, options.visibleTiles, options.isGrassConcealed)
    : options.visibleTiles.has(`${entity.x},${entity.y}`) && !concealed(entity.x, entity.y);
  const revealed = entity.type === 'enemy'
    ? visible
    : options.isSeen(entity.x, entity.y) && !concealed(entity.x, entity.y);
  return { visible, rendered: options.foreground.has(entity) && revealed };
}
