import { drawGoblinBow } from './goblinBow';
import type { GameContext } from "./context";
import PF from "pathfinding";
import { dungeonTheme, THEME_TILE_SIZE, floorVariantFrame } from "./dungeonTheme";
import { bresenhamLine, cellsAlongLine } from "./fov";
import type { Entity } from "./entity";
import { removeEntity } from "./entity";
import MirrorImage from "./monsters/mirrorImage";
import { CURSE_PROC_CHANCE } from "./curseData";
import { sfx } from "./audio";
import { GOBLIN_ARROW_TEXTURE } from './projectileTextures';
import { resolveAttack } from "./combat";
import { announceHit, isEnemyVisible } from './combatFeedback';
import { applyAttackResult } from './combatApplication';
import { showFireAbsorption, spawnEntityFloatingText } from "./floatingText";
import { describeTile, describeTileLabel, isBackgroundTerrain } from './tiles';
import { terrainFor } from './terrain';
import { BOOT_RITUAL_ILLUSTRATION_TEXTURE } from './bootRitualIllustration';
import {
  applyEffect,
  createBurningEffect,
  createChilledEffect,
  createFrozenEffect,
  createStunnedEffect,
  createCrippledEffect,
  createConfusedEffect,
  createPoisonedEffect,
  hasEffect,
  removeEffect
} from "./effects";
import type { DamageType, StatusEffect } from "./effects";
import { actorBodyAtTile, actorFootprint, bodyOverlapsAt } from "./actorBodies.ts";
import { footprintBounds, footprintContains, footprintTiles, footprintsOverlap } from "./footprint.ts";
import {
  ARMOR_GLYPH_REFLECT_RATIO
} from "./equipmentGlyphs";

// Tile index of the floor in every theme sheet. The wall index comes from
// dungeonTheme(), so the sheet layout is described in exactly one place.
export const Sprites = {
  floor: 0
};

const tileSize = 16;

// Boss floors are sealed until their own win condition is met. This mirrors
// context.bossSealsFloor without a runtime import, so isolated dungeon suites
// can keep their minimal bindings.
function bossSealsFloor(context: GameContext): boolean {
  const floor = context.floor;
  if (!Number.isInteger(floor) || floor <= 0 || floor % 5 !== 0) return false;
  // The Wand Factory has no seal; its portcullis gate is the physical lock.
  if (floor === 10) return false;
  return !(context.bossesSlain?.has(floor) ?? false);
}

// The same latch moves for footfalls, thrown objects and forced movement.
function pressPlate(context: GameContext, x: number, y: number): boolean {
  const tiles = terrainFor(context);
  if (!tiles.activateTrap(x, y)) return false;
  context.onSound?.('plate', { x, y });
  const kind = tiles.getTileState(x, y)?.trapKind;
  if (kind === 'alarm') context.onSound?.('alarm', { x, y });
  if (kind === 'fire') context.onSound?.('ignite', { x, y });
  if (kind === 'frost') context.onSound?.('freeze', { x, y });
  return true;
}

// Short hops stay snappy, long shots stay readable. The simulation waits out
// this flight, so it is capped well below a single action's worth of time.
function arrowFlightDuration(fromX: number, fromY: number, toX: number, toY: number): number {
  return Math.min(240, 90 + Math.hypot(toX - fromX, toY - fromY) * 22);
}

// Arrow traps hit for twice their original 5 damage on floor 1, then one
// more per deeper floor: 10 on floor 1, 11 on floor 2, and so on. Protection
// is subtracted from this raw damage by the caller.
export function arrowTrapDamageForFloor(floor: number): number {
  if (!Number.isInteger(floor) || floor <= 0) return 10;
  return 10 + (floor - 1);
}

// A geyser shoves its grounded victim this many tiles (stopping early at
// walls, bodies and chasms), resolved tile by tile like a blast push.
const GEYSER_PUSH_DISTANCE = 3;

// Forced displacement into a chasm reserves the victim's logical tile
// synchronously (occupancy, traps and the path grid must never wait on a
// tween), but the sprite still has to be seen travelling there: slide it
// from where it was pushed, then fall. `moving` holds the scheduler for the
// slide, exactly as a walk or blast slide does. Returns false when there is
// no usable sprite/scene to animate (headless test doubles, unseen
// monsters), leaving the caller on the instant path with no wait added.
function slideSpriteTo(context: GameContext, target: Entity, x: number, y: number,
    duration: number, onArrive: () => void, startX?: number, startY?: number): boolean {
  const sprite = target.sprite;
  const scene = context.scene;
  const fromX = startX ?? sprite?.x;
  const fromY = startY ?? sprite?.y;
  if (!scene?.tweens?.add || !sprite || fromX === undefined || fromY === undefined ||
      !Number.isFinite(fromX) || !Number.isFinite(fromY)) return false;
  const endX = context.map?.tileToWorldX(x);
  const endY = context.map?.tileToWorldY(y);
  if (endX === undefined || endY === undefined || (fromX === endX && fromY === endY)) return false;
  scene.tweens.killTweensOf(sprite);
  sprite.setPosition(fromX, fromY);
  target.moving = true;
  scene.tweens.add({
    targets: sprite,
    x: endX,
    y: endY,
    ease: "Linear",
    duration,
    onComplete: () => { target.moving = false; onArrive(); },
  });
  return true;
}

const dungeon = {
  currentLevel: [] as number[][],
  visualMap: null as Phaser.Tilemaps.Tilemap | null,
  layer: null as Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer | null,
  pathGrid: null as PF.Grid | null,
  diagonalFinder: null as PF.AStarFinder | null,
  context: null as GameContext | null,
  onTerrainChanged: null as (() => void) | null,

  initialize: function (context: GameContext, levelArray: number[][]) {
    const tiles = terrainFor(context);
    this.currentLevel = levelArray;
    context.currentLevel = levelArray;
    this.context = context;
    this.pathGrid = new PF.Grid(levelArray);
    // A checkpoint written against a larger map (floor 1 shrank to 50x40) can
    // carry terrain outside the grid. Drop it before building the grid so the
    // floor still loads, and report it so the bad save is not silent.
    const dropped = tiles.pruneToBounds(levelArray[0]?.length ?? 0, levelArray.length);
    if (dropped.length) {
      console.warn(`Rogue0: dropped ${dropped.length} terrain feature(s) outside the ` +
        `${levelArray[0]?.length ?? 0}x${levelArray.length} map on floor ${context.floor}`,
        dropped.slice(0, 5));
    }
    tiles.applyToPathGrid(this.pathGrid);
    this.diagonalFinder = new PF.AStarFinder({
      diagonalMovement: PF.DiagonalMovement.Always
    });

    const theme = dungeonTheme(context.floor);
    const level0 = levelArray.map((r) =>
      r.map((t) => (t == 1 ? theme.wallFrame : Sprites.floor))
    );

    const config = {
      data: level0,
      tileWidth: tileSize,
      tileHeight: tileSize
    };

    if (this.layer) {
      this.layer.destroy();
      this.layer = null;
    }

    this.visualMap?.destroy();
    this.visualMap = null;
    if (context.map) {
      context.map.destroy();
      context.map = undefined;
    }

    context.map = context.scene!.make.tilemap(config);

    // Keep map conversions in 16px world units. Only the rendered layer
    // uses source pixels, including subsequent putTileAt updates.
    const size = THEME_TILE_SIZE;
    const displayMap = context.scene!.make.tilemap({
      tileWidth: size, tileHeight: size,
      data: level0.map((row, y) => row.map((tile, x) =>
        tile === Sprites.floor ? floorVariantFrame(x, y) : tile)),
    });
    this.visualMap = displayMap;
    const tileset = displayMap.addTilesetImage(
      "tiles",
      theme.tiles,
      size,
      size,
      0,
      1
    );

    if (!tileset) {
      console.error("Failed to load tileset named tiles");
      return;
    }

    this.layer = displayMap.createLayer(0, tileset, 0, 0);
    this.layer?.setScale(tileSize / size);
  },

  getCurrentLevel: function (): number[][] {
    return this.currentLevel;
  },

  getPathGrid: function (): PF.Grid {
    return this.pathGrid!;
  },

  // Unrestricted eight-way adjacency: side tiles never block a diagonal.
  // Callers separately check the destination (walls, doors, chasms, actors).
  canStepBetween: function (sx: number, sy: number, tx: number, ty: number, _actor?: Entity): boolean {
    const dx = Math.abs(tx - sx);
    const dy = Math.abs(ty - sy);
    return Math.max(dx, dy) === 1;
  },

  // One physical-occupancy predicate for every actor size. Every cell of the
  // footprint must be in bounds and walkable terrain; living bodies may not
  // overlap. `swept` additionally checks the rectangle the actor leaves behind,
  // which stops a multi-tile body squeezing diagonally through a wall corner.
  canFootprintOccupy: function (
    context: GameContext, actor: Entity | undefined, x: number, y: number,
    options: {
      ignoreActors?: boolean;
      throughClosedDoors?: boolean;
      allowChasm?: boolean;
      swept?: boolean;
    } = {}
  ): boolean {
    const tiles = terrainFor(context);
    const level = this.currentLevel;
    if (!level?.length) return false;
    const fp = actorFootprint(actor);
    const flying = !!actor?.isFlying;

    const terrainFree = (tx: number, ty: number): boolean => {
      if (tx < 0 || ty < 0 || ty >= level.length || tx >= level[0].length) return false;
      if (level[ty][tx] !== 0) return false;
      const state = tiles.getTileState(tx, ty);
      if (tiles.isBlocking(tx, ty)) {
        const throughDoor = options.throughClosedDoors && state?.feature === 'door' &&
          state.door === 'closed';
        const overChasm = (flying || options.allowChasm) && state?.feature === 'chasm';
        if (!throughDoor && !overChasm) return false;
      }
      // `currentLevel` is authoritative: it is rebuilt from the same array as
      // the tilemap and is what every headless simulation uses. Do not consult
      // the rendered layer here; scene tiles can lag during floor transitions.
      return true;
    };

    const rects: Array<{ x: number; y: number }> = [{ x, y }];
    if (options.swept && actor?.x !== undefined && actor.y !== undefined) {
      rects.push({ x: actor.x, y: actor.y });
    }
    // Sweep the bounding union of every rectangle, not just the old and new
    // cells: a diagonal move must not pass through a corner the body would
    // clip on the way. Cardinal moves produce the same union as before.
    const bounds = rects.map(rect => footprintBounds(fp, rect.x, rect.y));
    const x0 = Math.min(...bounds.map(b => b.x0));
    const y0 = Math.min(...bounds.map(b => b.y0));
    const x1 = Math.max(...bounds.map(b => b.x1));
    const y1 = Math.max(...bounds.map(b => b.y1));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!terrainFree(tx, ty)) return false;
      }
    }

    if (!options.ignoreActors) {
      for (const other of context.entities ?? []) {
        if (other === actor || other.type === 'item' || (other.healthPoints ?? 0) <= 0 ||
            other.x === undefined || other.y === undefined) continue;
        if (footprintsOverlap(fp, x, y, actorFootprint(other), other.x, other.y)) return false;
      }
    }
    return true;
  },

  // A legal one-tile step for any actor size, including the swept-corner rule.
  canMoveActor: function (
    context: GameContext, actor: Entity, x: number, y: number
  ): boolean {
    if (actor.x === undefined || actor.y === undefined ||
        !this.canStepBetween(actor.x, actor.y, x, y, actor) ||
        !this.isWalkableTile(context, x, y, actor)) return false;
    const fp = actorFootprint(actor);
    if (fp.width === 1 && fp.height === 1) return true;
    return this.canFootprintOccupy(context, actor, x, y, { swept: true });
  },

  // Pathfinding mutates node state (opened/closed), so always search on a
  // fresh grid clone to avoid stale state between calls.
  // `throughDoors` lets players and pursuing enemies plan routes through
  // closed doors; movement must open the door before entering.
  findPath: function (sx: number, sy: number, tx: number, ty: number, throughDoors = false, avoidTraps = false, actor?: Entity): number[][] {
    const tiles = terrainFor(this.context!);
    const grid = this.pathGrid!.clone();
    const flying = !!actor && actor.isFlying;
    if (flying) {
      tiles.forEachFeature((x, y, s) => {
        if (s.feature === "chasm" && this.currentLevel[y]?.[x] === 0) grid.setWalkableAt(x, y, true);
      });
    }
    if (throughDoors) {
      tiles.forEachFeature((x, y, s) => {
        if (s.feature === "door" && s.door === "closed") {
          grid.setWalkableAt(x, y, true);
        }
      });
    }
    // Only the explicitly selected destination may be a revealed trap.
    // Apply this on every search so newly revealed traps also stop auto-walk.
    if (avoidTraps && !flying) {
      tiles.forEachFeature((x, y, s) => {
        if (s.feature === "trap" && s.trap === "visible" && (x !== tx || y !== ty)) {
          grid.setWalkableAt(x, y, false);
        }
      });
    }
    // A dormant mimic looks and behaves like a treasure chest. For the hero's
    // routes its tile is another fixed obstacle, so planning avoids it instead
    // of feeding a hostile body into stepAutoWalk's bump-attack. The explicitly
    // selected destination is allowed so clicking the mimic still deliberately
    // attacks it. Monster AI keeps planning freely through the dungeon.
    if (actor?.type === 'player') {
      for (const entity of this.context?.entities ?? []) {
        if (entity.isDormantMimic && (entity.healthPoints ?? 0) > 0 &&
            entity.x !== undefined && entity.y !== undefined &&
            grid.isInside(entity.x, entity.y) &&
            !(entity.x === tx && entity.y === ty)) {
          grid.setWalkableAt(entity.x, entity.y, false);
        }
      }
    }
    if (!grid.isInside(sx, sy) || !grid.isInside(tx, ty)) return [];
    const fp = actorFootprint(actor);
    const multi = fp.width > 1 || fp.height > 1;
    // Monsters must plan around other creatures, not just terrain. The path
    // grid otherwise ignores living bodies, so a pursuer whose straight route
    // crosses a sleeping monster or a dormant mimic picks a step that movement
    // later refuses and freezes in place forever. Reserve the mover's own body
    // and the explicit destination (the target stands there); every other
    // living footprint becomes a detour. Items stay passable, matching the
    // movement rules that let creatures walk over loot.
    if (actor?.type === 'enemy') {
      const own = new Set([...footprintTiles(fp, sx, sy)].map(([x, y]) => `${x},${y}`));
      for (const other of this.context?.entities ?? []) {
        if (other === actor || other.type === 'item' || (other.healthPoints ?? 0) <= 0 ||
            other.x === undefined || other.y === undefined) continue;
        for (const [x, y] of footprintTiles(actorFootprint(other), other.x, other.y)) {
          if ((x === tx && y === ty) || own.has(`${x},${y}`)) continue;
          if (grid.isInside(x, y)) grid.setWalkableAt(x, y, false);
        }
      }
    }
    let base: boolean[][] | undefined;
    if (multi) {
      const startWalkable = grid.isWalkableAt(sx, sy);
      // Snapshot walkability after door/trap/flying/actor adjustments. Clearance
      // must be measured against the loaded grid, not against a grid mutated to
      // encode "can this anchor hold the body": that would make neighbouring
      // anchors inherit false negatives from non-anchor cells of the body.
      base = [];
      for (let y = 0; y < grid.height; y++) {
        base[y] = [];
        for (let x = 0; x < grid.width; x++) base[y][x] = grid.isWalkableAt(x, y);
      }
      const fits = (x: number, y: number): boolean => {
        for (const [cx, cy] of footprintTiles(fp, x, y)) {
          if (!grid.isInside(cx, cy) || !base![cy][cx]) return false;
        }
        return true;
      };
      for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
          if (grid.isWalkableAt(x, y) && !fits(x, y)) grid.setWalkableAt(x, y, false);
        }
      }
      // Keep the start node usable even when the body is anchored imperfectly
      // (a restored actor or a doorway); its neighbours still need clearance.
      if (startWalkable) grid.setWalkableAt(sx, sy, true);
    }
    // Only destination walkability matters, including trap avoidance. Always
    // enumerate all eight neighbors, matching manual movement and monster AI.
    const getNeighbors = grid.getNeighbors.bind(grid);
    const terrainFreeCell = (x: number, y: number): boolean => {
      if (!grid.isInside(x, y)) return false;
      return multi ? !!base![y]?.[x] : grid.isWalkableAt(x, y);
    };
    const sweptFits = (sx2: number, sy2: number, tx2: number, ty2: number): boolean => {
      const a = footprintBounds(fp, sx2, sy2);
      const b = footprintBounds(fp, tx2, ty2);
      for (let y = Math.min(a.y0, b.y0); y <= Math.max(a.y1, b.y1); y++) {
        for (let x = Math.min(a.x0, b.x0); x <= Math.max(a.x1, b.x1); x++) {
          if (!terrainFreeCell(x, y)) return false;
        }
      }
      return true;
    };
    grid.getNeighbors = (node) => getNeighbors(node, PF.DiagonalMovement.Always)
      .filter(next => this.canStepBetween(node.x, node.y, next.x, next.y, actor) &&
        (!multi || (node.x === sx && node.y === sy) ||
          sweptFits(node.x, node.y, next.x, next.y)));
    return this.diagonalFinder!.findPath(sx, sy, tx, ty, grid);
  },

  isWalkableTile: function (context: GameContext, x: number, y: number, actor?: Entity): boolean {
    const mover = actor ?? context.player;
    const fp = actorFootprint(mover);
    // Terrain, bounds and living-body overlap for every cell of the footprint.
    if (!this.canFootprintOccupy(context, mover, x, y)) return false;

    // Items and corpses occupy exactly their own cell, even inside a larger
    // destination rectangle. A big creature routes around them instead of
    // standing on top of loot.
    for (const entity of context.entities) {
      if (!entity.sprite || entity === mover ||
          entity.x === undefined || entity.y === undefined) continue;
      const fixed = entity.type === 'item' || (entity.healthPoints ?? 0) <= 0;
      if (fixed && footprintContains(fp, x, y, entity.x, entity.y)) return false;
    }
    return true;
  },

  openDoor: function (x: number, y: number): boolean {
    const tiles = terrainFor(this.context!);
    if (tiles.getFeature(x, y) !== "door") return false;
    if (tiles.getDoorState(x, y) !== "closed") return false;

    tiles.setDoorState(x, y, "open");
    this.pathGrid?.setWalkableAt(x, y, true);
    this.onTerrainChanged?.();

    this.context?.onSound?.('doorOpen', { x, y });
    return true;
  },

  // A wide body may cover more than one closed door. Open every door under the
  // destination rectangle, but only after the caller has confirmed the whole
  // rectangle is passable (canFootprintOccupy throughClosedDoors).
  openDoorsUnderFootprint: function (
    context: GameContext, actor: Entity, x: number, y: number
  ): boolean {
    const tiles = terrainFor(context);
    const fp = actorFootprint(actor);
    let opened = false;
    for (const [tx, ty] of footprintTiles(fp, x, y)) {
      if (tiles.getDoorState(tx, ty) === 'closed' && this.openDoor(tx, ty)) opened = true;
    }
    return opened;
  },

  // Describes a tile for the Inspect command. Purely informational — it does
  // not reveal hidden traps (those stay invisible until stepped on).
  // `label` is a short name for the shared-tile choice list; it is undefined
  // when the terrain is ordinary, so item-only tiles need no extra step.
  // `background` marks scenery the picker skips when inspecting an occupant.
  inspectTileInfo: function (x: number, y: number): { label?: string; description: string; illustration?: string; background?: boolean } {
    const tiles = terrainFor(this.context!);
    const state = tiles.getTileState(x, y);
    const map = this.currentLevel;
    const isWall = !!map && map[y]?.[x] === 1;
    const gas = this.context?.poisonClouds?.some(c => c.x === x && c.y === y &&
      c.expiresAt > (this.context?.simulationTime ?? 0) + 1e-9);
    let description = describeTile(state, isWall);
    let label = describeTileLabel(state, isWall);
    let illustration: string | undefined;
    // A notable override makes the ground worth inspecting on its own again.
    let background = isBackgroundTerrain(state);
    const mural = this.context?.bootRitualMural;
    if (mural && mural.x === x && mural.y === y) {
      label = 'Ritual mural';
      description = 'A mural depicting a ritual: a boot at the center, with Berserk potions to its left and right, and Healing potions above and below it.';
      illustration = BOOT_RITUAL_ILLUSTRATION_TEXTURE;
      background = false;
    }
    description += (gas ? " Poison gas: poisons on entry and while you remain here, even when levitating." : "");
    if (label && gas) label = `${label} (poison gas)`;
    else if (!label && gas) label = 'Poison gas';
    if (gas) background = false;
    return { label, description, illustration, background };
  },

  inspectTile: function (x: number, y: number): string {
    return this.inspectTileInfo(x, y).description;
  },

  // Reveal hidden traps and secret end walls in the surrounding 3x3 area.
  // Returns the total discoveries; terrain callbacks refresh FOV and visuals.
  searchAround: function (x: number, y: number): number {
    const tiles = terrainFor(this.context!);
    const map = this.currentLevel;
    if (!map) return 0;

    let found = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= map[0].length || ny >= map.length) continue;
        const state = tiles.getTileState(nx, ny);
        if (state?.feature === "trap" && state.trap === "hidden") {
          tiles.setTrapState(nx, ny, "visible");
          found++;
        } else if (state?.feature === "secretDoor") {
          map[ny][nx] = 0;
          tiles.setFeature(nx, ny, "door", { door: "closed" });
          this.layer?.putTileAt(Sprites.floor, nx, ny);
          this.pathGrid?.setWalkableAt(nx, ny, false);
          if (this.context) this.log(this.context, "You discover a secret door in the end wall!");
          found++;
        }
      }
    }

    if (found > 0) {
      this.context?.onSound?.('discovery');
      this.onTerrainChanged?.();
    }
    return found;
  },

  // Reveal every secret door on the current floor at once, converting each
  // disguised wall into a closed door exactly as searchAround does locally.
  // Returns how many hidden walls were uncovered; terrain callbacks refresh
  // visuals. Hidden traps are deliberately left hidden.
  revealSecretDoors: function (context: GameContext): number {
    const tiles = terrainFor(context);
    const map = this.currentLevel?.length ? this.currentLevel : context.currentLevel;
    if (!map?.length) return 0;

    const secrets: Array<{ x: number; y: number }> = [];
    tiles.forEachFeature((x, y, state) => {
      if (state?.feature === "secretDoor" && map[y]?.[x] !== undefined) {
        secrets.push({ x, y });
      }
    });

    for (const { x, y } of secrets) {
      map[y][x] = 0;
      tiles.setFeature(x, y, "door", { door: "closed" });
      this.layer?.putTileAt(Sprites.floor, x, y);
      this.pathGrid?.setWalkableAt(x, y, false);
    }

    if (secrets.length > 0) {
      context.onSound?.('discovery');
      this.onTerrainChanged?.();
    }
    return secrets.length;
  },

  // A pressure plate fires once, choosing the nearest living actor of either
  // faction. Walls/closed doors stop the arrow, not the targeting mechanism.
  // The hit lands when the arrow's head reaches its target, never on the
  // firing frame: applying it early let a wounded monster take the damage and
  // walk away while the arrow was still crossing the room, which reads as a
  // miss. While an arrow flies the scheduler waits for it, like a thrown item.
  triggerArrowTrap: function (context: GameContext, x: number, y: number): boolean {
    const tiles = terrainFor(context);
    const state = tiles.getTileState(x, y);
    if (state?.feature !== "trap" || state.trapKind !== "arrow" || state.trap === "triggered") return false;
    if (!pressPlate(context, x, y)) return false;
    this.onTerrainChanged?.();
    const actors = context.entities.filter(e =>
      (e.type === "player" || e.type === "enemy") && e.healthPoints > 0 &&
      e.x !== undefined && e.y !== undefined
    );
    actors.sort((a, b) => Math.hypot(a.x! - x, a.y! - y) - Math.hypot(b.x! - x, b.y! - y));
    const target = actors[0];
    this.log(context, "The arrow trap fires!");
    context.onSound?.('arrow', { x, y });
    if (!target) return true;
    let endX = x, endY = y;
    let victim: Entity | undefined;
    // Chasms/water/grass affect movement or sight, not physical arrows.
    const blocksArrow = (px: number, py: number) =>
      this.currentLevel[py]?.[px] !== 0 || tiles.getDoorState(px, py) === "closed";
    for (const [px, py] of bresenhamLine(x, y, target.x!, target.y!)) {
      if (blocksArrow(px, py)) break;
      if (px !== endX && py !== endY &&
          (blocksArrow(px, endY) || blocksArrow(endX, py))) break;
      endX = px; endY = py;
      victim = actors.find(e => e.x === px && e.y === py);
      if (victim) break;
    }
    // The victim is only seen walking away from an arrow the player can watch
    // reach it, so the hit waits for a visible impact. A shot into the dark
    // resolves at once: there is no flight to sync with.
    const deferred = !!context.scene && !!context.map &&
      context.visibleTiles.has(`${x},${y}`) && context.visibleTiles.has(`${endX},${endY}`);
    // Priced from the floor the trap sits on, when it fires: a deferred arrow
    // lands a beat later and must not pick up a different floor's damage.
    const arrowDamage = arrowTrapDamageForFloor(context.floor);
    let landed = false;
    const land = () => {
      // Tweens and their callers must never apply one arrow's hit twice.
      if (landed) return;
      landed = true;
      if (deferred) context.pendingTrapArrows = Math.max(0, (context.pendingTrapArrows ?? 1) - 1);
      if (victim && victim.healthPoints > 0) {
        const damage = Math.max(1, arrowDamage - victim.protection());
        victim.takeDamage(damage);
        announceHit(context, victim, `The arrow hits ${victim.type === "player" ? "you" : victim.name} for ${damage} damage.`, true);
        if (isEnemyVisible(context, victim)) this.applyHitEffects(context, victim);
        if (victim.healthPoints <= 0) removeEntity(context, victim);
      }
    };
    if (context.scene && context.map && context.visibleTiles.has(`${x},${y}`)) {
      const scene = context.scene, map = context.map;
      const arrow = scene.add.sprite(
        map.tileToWorldX(x)! + 8, map.tileToWorldY(y)! + 8, "bow-arrow"
      ).setOrigin(0.5).setDepth(250).setRotation(Math.atan2(endY - y, endX - x));
      if (deferred) context.pendingTrapArrows = (context.pendingTrapArrows ?? 0) + 1;
      scene.tweens.add({ targets: arrow,
        x: map.tileToWorldX(endX)! + 8, y: map.tileToWorldY(endY)! + 8,
        ease: "Linear", duration: arrowFlightDuration(x, y, endX, endY),
        onComplete: () => { arrow.destroy(); land(); } });
      return true;
    }
    land();
    return true;
  },

  // A landed object presses a fire plate just as it presses an arrow plate:
  // the trap erupts under whoever stands on it and ignites the grass around
  // it; from there the fire spreads through the patch one tile per turn
  // (igniteGrass / tickGrassFire). There is no burning actor to carry the
  // fire onward, so the initial ignition happens now.
  triggerFireTrap: function (context: GameContext, x: number, y: number): boolean {
    const tiles = terrainFor(context);
    const state = tiles.getTileState(x, y);
    if (state?.feature !== "trap" || state.trapKind !== "fire" || state.trap === "triggered") return false;
    if (!pressPlate(context, x, y)) return false;
    this.onTerrainChanged?.();
    this.log(context, "The fire trap fires!");
    this.igniteGrass(context, undefined, x, y);
    // Anyone standing on the plate itself burns, as if they had stepped on
    // it. Actors standing on the burning grass were ignited by igniteGrass.
    for (const other of context.entities ?? []) {
      if ((other.type === "player" || other.type === "enemy") && other.healthPoints > 0 &&
          !other.isFlying && other.x !== undefined && other.y !== undefined &&
          footprintContains(actorFootprint(other), other.x, other.y, x, y)) {
        applyEffect(other, createBurningEffect());
      }
    }
    return true;
  },

  // A thrown object landing on a trap tile presses the plate, whatever kind
  // it is: the trap activates on that exact tile (spent, unless the kind is
  // reusable), just as an actor stepping on it would fire it. Effects aimed
  // at whoever stands on the tile — poison, freeze, confusion, teleport,
  // geyser push — only take hold on a living occupant; the object itself is
  // never affected. Effects with a life of their own — the arrow shot, the
  // summon, the alarm — fire whether or not anyone is standing there.
  // `dirX`/`dirY` are the object's flight direction, which a geyser needs
  // to know which way its occupant was travelling when it erupted.
  triggerTrapOnLanding: function (context: GameContext, x: number, y: number, dirX = 0, dirY = 0): boolean {
    const tiles = terrainFor(context);
    const state = tiles.getTileState(x, y);
    if (state?.feature !== "trap" || state.trap === "triggered") return false;
    const kind = state.trapKind ?? "dart";
    if (kind === "arrow") return this.triggerArrowTrap(context, x, y);
    if (kind === "fire") return this.triggerFireTrap(context, x, y);
    if (!pressPlate(context, x, y)) return false;
    this.onTerrainChanged?.();

    const occupants = (context.entities ?? []).filter(other =>
      (other.type === "player" || other.type === "enemy") && other.healthPoints > 0 &&
      !other.isFlying && other.x !== undefined && other.y !== undefined &&
      footprintContains(actorFootprint(other), other.x, other.y, x, y));

    switch (kind) {
      case "dart":
        this.log(context, "The dart trap fires!");
        for (const occupant of occupants) applyEffect(occupant, createPoisonedEffect());
        break;
      case "frost":
        this.log(context, "The frost trap fires!");
        for (const occupant of occupants) {
          applyEffect(occupant, createFrozenEffect());
          applyEffect(occupant, createChilledEffect());
        }
        break;
      case "confusion":
        this.log(context, "The confusion trap fires!");
        for (const occupant of occupants) {
          applyEffect(occupant, createConfusedEffect());
          if (occupant === context.player) {
            context.player.walkPath = [];
            context.player.inputBuffer = [];
          }
        }
        break;
      case "teleport": {
        this.log(context, "The teleport trap fires!");
        for (const occupant of occupants) {
          const tile = this.randomWalkableTile(context, x, y);
          if (!tile || !this.canFootprintOccupy(context, occupant, tile.x, tile.y)) continue;
          if (isEnemyVisible(context, occupant)) context.onSound?.('teleport');
          occupant.x = tile.x;
          occupant.y = tile.y;
          if (context.map && occupant.sprite) {
            occupant.sprite.setPosition(
              context.map.tileToWorldX(tile.x)!, context.map.tileToWorldY(tile.y)!
            );
          }
          if (occupant === context.player) {
            context.player.walkPath = [];
            context.player.inputBuffer = [];
          }
          this.log(context, occupant.type === "player"
            ? "The trap teleports you to a new location!"
            : `The trap teleports ${occupant.name} to a new location!`);
        }
        break;
      }
      case "geyser": {
        this.log(context, "The geyser trap fires!");
        // Diagonal entries choose the horizontal component, exactly as a
        // stepped-on geyser does, so the push never cuts a wall corner.
        const dx = Math.sign(dirX);
        const dy = dx === 0 ? Math.sign(dirY) : 0;
        if (dx !== 0 || dy !== 0) {
          for (const occupant of occupants) this.geyserPush(context, occupant, dx, dy);
        }
        break;
      }
      case "summon":
        this.log(context, "The summoning trap fires!");
        this.log(context, context.onSummonTrap?.(x, y)
          ? "The trap summons a Skeleton!"
          : "The summoning trap fizzles: no room for a Skeleton.");
        break;
      case "alarm":
        this.log(context, "The alarm trap fires!");
        for (const enemy of context.entities ?? []) {
          if (enemy.type === "enemy" && enemy.healthPoints > 0 &&
              enemy.x !== undefined && enemy.y !== undefined &&
              Math.max(Math.abs(enemy.x - x), Math.abs(enemy.y - y)) <= 8) {
            enemy.hearNoise?.(x, y);
          }
        }
        this.log(context, "An alarm rings out! Nearby enemies investigate the noise.");
        break;
    }
    return true;
  },

  // Resolve the actor occupying a cell. Items stay one-cell objects; every
  // other living actor is found anywhere inside its footprint, so a tap or a
  // bolt on any body cell reaches the creature rather than the floor beneath.
  entityAtTile: function (context: GameContext, x: number, y: number): Entity | undefined {
    let item: Entity | undefined;
    let corpse: Entity | undefined;
    for (const entity of context.entities) {
      if (!entity.sprite || entity.x === undefined || entity.y === undefined) continue;
      if (entity.type === "item") {
        if (!item && entity.x === x && entity.y === y) item = entity;
        continue;
      }
      if (!footprintContains(actorFootprint(entity), entity.x, entity.y, x, y)) continue;
      // A living creature always beats loot resting on the same cell.
      if ((entity.healthPoints ?? 0) > 0) return entity;
      if (!corpse) corpse = entity;
    }
    return item ?? corpse;
  },

  itemPicked: function (entity: Entity): void {
    if (entity.goldAmount > 0) entity.context.onSound?.('gold');
    else sfx.pickup();
    if (entity.sprite) {
      entity.context.scene?.tweens.killTweensOf(entity.sprite);
      entity.sprite.destroy();
    }
    entity.sprite = undefined;
    entity.x = undefined;
    entity.y = undefined;
  },

  distanceBetweenEntities: function (entity1: Entity, entity2: Entity): number {
    if (
      entity1.x == undefined ||
      entity1.y == undefined ||
      entity2.x == undefined ||
      entity2.y == undefined
    ) {
      throw new Error(
        `Error in distanceBetweenEntities: entity ${entity1.name} or ${entity2.name} x or y is undefined`
      );
    }
    const finder = this.diagonalFinder!;
    const path = finder.findPath(
      entity1.x,
      entity1.y,
      entity2.x,
      entity2.y,
      this.pathGrid!.clone()
    );
    return path.length >= 2 ? path.length : 0;
  },

  // Returns true when a movement attempt was consumed, even if the random
  // step hits a blocker. Never retries until a safe direction is found.
  confusedMove: function (context: GameContext, actor: Entity): boolean {
    const tiles = terrainFor(context);
    if (!hasEffect(actor, "confused") || hasEffect(actor, "rooted") || actor.moving ||
        actor.healthPoints <= 0 || actor.x === undefined || actor.y === undefined) return false;
    if (actor === context.player) {
      context.player.walkPath = [];
      context.player.inputBuffer = [];
    }
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)];
    const x = actor.x + dx;
    const y = actor.y + dy;
    actor.spendTime("move");
    const fp = actorFootprint(actor);
    const chasm = [...footprintTiles(fp, x, y)].some(([tx, ty]) => tiles.getFeature(tx, ty) === "chasm");
    if (!this.canFootprintOccupy(context, actor, x, y, { swept: true, allowChasm: true })) {
      this.log(context, `${actor.type === "player" ? "You stumble" : `${actor.name} stumbles`} in confusion but cannot move.`);
      return true;
    }
    this.log(context, `${actor.type === "player" ? "You stumble" : `${actor.name} stumbles`} in confusion!`);
    const falling = chasm && !actor.isFlying;
    this.moveEntityTo(context, actor, x, y, falling);
    // A confused stumble is still distance walked in the worn armor, with
    // the wielded weapon in hand.
    if (!falling && actor.type === "player" && actor.x === x && actor.y === y) {
      context.player?.armor?.learnArmorFromStep?.();
      context.player?.weapon?.learnWeaponFromStep?.();
    }
    if (falling) this.fallIntoChasm(context, actor);
    return true;
  },

  // Environmental impact damage bypasses attack rolls/armor and uses normal
  // death handling, so wall kills award loot/XP and hero deaths end the run.
  // Damage scales with how close the victim started to the wall: 3 less per
  // extra tile of gap from the 20 maximum, floored at 5. A victim already on
  // the tile next to the wall (gap of 1) is blocked on the first step and
  // never travels into the slam, so it takes a third (7) instead.
  // Brittle creatures (skeletons) take their multiplier on top of that.
  // `gapTiles` defaults to 1 for direct/one-tile knockback slams.
  wallImpact: function (context: GameContext, target: Entity, gapTiles = 1,
    onVisibleSlam = () => context.onSound?.('wallSlam')): void {
    const gap = Number.isFinite(gapTiles) ? Math.max(1, Math.floor(gapTiles)) : 1;
    const baseDamage = gap === 1 ? Math.round(20 / 3) : Math.min(20, Math.max(5, 20 - 3 * (gap - 1)));
    const damage = baseDamage * (target.wallSlamDamageMultiplier ?? 1);
    target.hearNoise(target.x!, target.y!);
    target.takeDamage(damage);
    if (isEnemyVisible(context, target)) {
      onVisibleSlam();
      // Slam damage floats like a hero's hit, so a blast-into-wall reads at a glance.
      spawnEntityFloatingText(target, `-${damage}`);
      this.log(context, `${target.type === "player" ? "You slam" : `${target.name} slams`} into a wall for ${damage} damage!`);
    }
    if (target.healthPoints <= 0) removeEntity(context, target);
  },

  // Effect-level forced movement, NOT a player ability. A trap or other effect
  // supplies a one-tile direction; it owns its action cost. The victim gets
  // no free action and loses no scheduled action. Shared path grids stay intact.
  knockback: function (context: GameContext, target: Entity, dx: number, dy: number): boolean {
    const tiles = terrainFor(context);
    if (target.healthPoints <= 0 || (target.type !== "enemy" && target.type !== "player") ||
        !context.entities.includes(target) || target.x === undefined || target.y === undefined ||
        target.moving || target.pushImmune || hasEffect(target, "rooted")) return false;
    if (!Number.isInteger(dx) || !Number.isInteger(dy) || Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
    const x = target.x + dx;
    const y = target.y + dy;
    const options = { swept: true, allowChasm: true };
    if (!this.canFootprintOccupy(context, target, x, y, options)) {
      if (!this.canFootprintOccupy(context, target, x, y, { ...options, ignoreActors: true })) {
        this.wallImpact(context, target, 1);
      }
      return false;
    }
    const fp = actorFootprint(target);
    const chasm = [...footprintTiles(fp, x, y)].some(([tx, ty]) => tiles.getFeature(tx, ty) === "chasm");
    // Wake monsters without granting magical knowledge of the player's position.
    target.hearNoise(target.x, target.y);
    this.log(context, `${target.type === "player" ? "You are" : `${target.name} is`} knocked back!`);
    if (chasm && !target.isFlying) {
      const fall = () => {
        this.log(context, `${target.type === "player" ? "You fall" : `${target.name} falls`} into the chasm!`);
        this.fallIntoChasm(context, target);
      };
      // Reserve the chasm tile logically at once, then slide the sprite
      // there and fall only on arrival — snapping straight to the chasm
      // (and, for the hero, on to the next floor the same frame) hid the
      // whole push. Unseen monsters keep the instant path: nobody waits
      // for an animation they cannot see.
      const startX = target.sprite?.x;
      const startY = target.sprite?.y;
      const visible = isEnemyVisible(context, target) || context.visibleTiles?.has(`${x},${y}`);
      this.moveEntityTo(context, target, x, y, true, true);
      if (!visible || target.x !== x || target.y !== y ||
          !slideSpriteTo(context, target, x, y, 100, fall, startX, startY)) fall();
    } else {
      this.moveEntityTo(context, target, x, y);
    }
    return true;
  },

  // Resolve each tile synchronously so walls, bodies, traps and the first
  // chasm stop the blast; never leap over hazards to the final destination.
  blastPush: function (context: GameContext, target: Entity, dx: number, dy: number, distance: number, stunOnWallImpact = true): void {
    if (target.healthPoints <= 0 || target.moving || target.pushImmune || hasEffect(target, "rooted") ||
        !context.entities.includes(target) || target.x === undefined || target.y === undefined ||
        !Number.isInteger(dx) || !Number.isInteger(dy) || Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return;
    target.hearNoise(target.x, target.y);
    if (target === context.player) {
      context.player.walkPath = [];
      context.player.inputBuffer = [];
    }
    const tiles = terrainFor(context);
    // Logic stays synchronous per tile, but the sprite slides visually from
    // its start tile to where it ends up instead of snapping (teleporting).
    const sprite = target.sprite;
    const spriteStartX = sprite?.x;
    const spriteStartY = sprite?.y;
    // Captured before the logical tiles move: once the victim stands on the
    // chasm, only the start tile can still prove it was seen leaving.
    const startVisible = isEnemyVisible(context, target);
    // Damage resolves now; time the thud to the end of the slide, if any.
    let audibleSlam = false;
    let movedTiles = 0;
    for (let step = 0; step < distance; step++) {
      const x: number = target.x! + dx;
      const y: number = target.y! + dy;
      const options = { swept: true, allowChasm: true };
      if (!this.canFootprintOccupy(context, target, x, y, options)) {
        // Bodies and roots stop the push without impact damage or stun.
        // Closed doors and the map boundary count as solid walls.
        if (!this.canFootprintOccupy(context, target, x, y, { ...options, ignoreActors: true })) {
          if (stunOnWallImpact) applyEffect(target, createStunnedEffect(3));
          // Gap at push start: tiles moved before the blocked step, plus that step.
          this.wallImpact(context, target, movedTiles + 1, () => { audibleSlam = true; });
        }
        break;
      }
      this.moveEntityTo(context, target, x, y, true, true);
      movedTiles++;
      if (target.healthPoints <= 0 || !context.entities.includes(target)) return;
      const falling = !target.isFlying && [...footprintTiles(actorFootprint(target), target.x!, target.y!)]
        .some(([tx, ty]) => tiles.getFeature(tx, ty) === "chasm");
      if (falling) {
        const fall = () => {
          if (isEnemyVisible(context, target)) this.log(context, `${target.type === "player" ? "You fall" : `${target.name} falls`} into the chasm!`);
          this.fallIntoChasm(context, target);
        };
        // Same visible push as a blast that stops on solid ground: slide
        // from the push's start tile to the chasm, then fall. Snapping
        // here teleported the hero straight to the floor below.
        const visible = startVisible || context.visibleTiles?.has(`${target.x},${target.y}`);
        if (!visible || !slideSpriteTo(context, target, target.x!, target.y!,
            Math.max(100, movedTiles * 60), fall, spriteStartX, spriteStartY)) fall();
        return;
      }
      // A teleport/geyser owns the rest of its displacement, not this ray.
      if (target.x !== x || target.y !== y || target.moving || context.pendingFall) return;
    }
    const scene = context.scene;
    if (scene && sprite && spriteStartX !== undefined && spriteStartY !== undefined && movedTiles > 0 &&
        context.entities.includes(target) && target.healthPoints > 0 && !target.moving && !context.pendingFall) {
      const endX = sprite.x;
      const endY = sprite.y;
      if (endX !== spriteStartX || endY !== spriteStartY) {
        scene.tweens.killTweensOf(sprite);
        sprite.setPosition(spriteStartX, spriteStartY);
        target.moving = true;
        scene.tweens.add({
          targets: sprite,
          x: endX,
          y: endY,
          ease: "Linear",
          duration: Math.max(100, movedTiles * 60),
          onComplete: () => {
            target.moving = false;
            if (audibleSlam) context.onSound?.('wallSlam');
          },
        });
        return;
      }
    }
    // Immediately blocked or lethal hits don't have a slide tween.
    if (audibleSlam) context.onSound?.('wallSlam');
  },

  // A geyser's three-tile shove. Keeps the one-tile knockback's refusal and
  // logging rules (an immediately blocked victim is slammed for gap-1
  // damage or stopped by a body, with no "knocked back" line), but travels
  // tile by tile via blastPush — walls, bodies, chasms, terrain contacts and
  // chained geysers all stop or redirect it exactly as they do a blast.
  // Geyser slams never stun. Returns true only when the victim displaced.
  geyserPush: function (context: GameContext, target: Entity, dx: number, dy: number): boolean {
    if (target.healthPoints <= 0 || (target.type !== "enemy" && target.type !== "player") ||
        !context.entities.includes(target) || target.x === undefined || target.y === undefined ||
        target.moving || target.pushImmune || hasEffect(target, "rooted")) return false;
    if (!Number.isInteger(dx) || !Number.isInteger(dy) || Math.abs(dx) + Math.abs(dy) !== 1) return false;
    const x = target.x + dx;
    const y = target.y + dy;
    const options = { swept: true, allowChasm: true };
    if (!this.canFootprintOccupy(context, target, x, y, options)) {
      if (!this.canFootprintOccupy(context, target, x, y, { ...options, ignoreActors: true })) {
        this.wallImpact(context, target, 1);
      }
      return false;
    }
    const startX = target.x;
    const startY = target.y;
    target.hearNoise(startX, startY);
    this.log(context, `${target.type === "player" ? "You are" : `${target.name} is`} knocked back!`);
    this.blastPush(context, target, dx, dy, GEYSER_PUSH_DISTANCE, false);
    return target.x !== startX || target.y !== startY;
  },

  canEnterChasm: function (context: GameContext, actor: Entity, x: number, y: number): boolean {
    const tiles = terrainFor(context);
    const fp = actorFootprint(actor);
    const multi = fp.width > 1 || fp.height > 1;
    if (actor.type !== "player" || actor.healthPoints <= 0 || actor.x === undefined || actor.y === undefined ||
        hasEffect(actor, "rooted") || actor.isFlying ||
        Math.max(Math.abs(actor.x - x), Math.abs(actor.y - y)) !== 1 ||
        bossSealsFloor(context) ||
        !this.canStepBetween(actor.x, actor.y, x, y, actor) ||
        tiles.getFeature(x, y) !== "chasm" ||
        !this.canFootprintOccupy(context, actor, x, y, { allowChasm: true, swept: multi })) return false;
    return true;
  },

  stepIntoChasm: function (context: GameContext, actor: Entity, x: number, y: number): boolean {
    if (!this.canEnterChasm(context, actor, x, y)) return false;
    this.moveEntityTo(context, actor, x, y, true);
    this.log(context, "You step into the chasm!");
    this.fallIntoChasm(context, actor);
    return true;
  },

  expireLevitation: function (context: GameContext, entity: Entity): void {
    this.fallIntoChasm(context, entity);
  },

  fallIntoChasm: function (context: GameContext, entity: Entity): void {
    const tiles = terrainFor(context);
    if (entity.x === undefined || entity.y === undefined || entity.healthPoints <= 0 ||
        ![...footprintTiles(actorFootprint(entity), entity.x, entity.y)]
          .some(([x, y]) => tiles.getFeature(x, y) === "chasm")) return;
    if (entity.type === "player") {
      if (bossSealsFloor(context)) {
        this.log(context, "The Writhing Maw's seal holds you above the abyss.");
        return;
      }
      if (context.pendingFall) return;
      context.pendingFall = true;
      context.onSound?.('fall');
      entity.actionReady = false;
      const sprite = entity.sprite;
      if (sprite && context.scene?.tweens?.add &&
          Number.isFinite(sprite.x) && Number.isFinite(sprite.y)) {
        // Drop into the dark like a falling monster or thrown item before
        // the floor below is built: `pendingFall` holds the scheduler and
        // the scene waits out `moving`, so the descent cannot jump-cut
        // ahead of the fall the player is watching. The sprite crosses
        // floors, so its pre-fall look is restored on landing here rather
        // than left shrunk on the new floor.
        const startAlpha = sprite.alpha ?? 1;
        const startScaleX = sprite.scaleX ?? 1;
        const startScaleY = sprite.scaleY ?? 1;
        entity.moving = true;
        context.scene.tweens.add({
          targets: sprite,
          alpha: 0,
          scaleX: startScaleX * 0.2,
          scaleY: startScaleY * 0.2,
          duration: 160,
          ease: "Sine.easeIn",
          onComplete: () => {
            sprite.setAlpha?.(startAlpha);
            sprite.setScale?.(startScaleX, startScaleY);
            entity.moving = false;
          },
        });
      }
    } else if (entity.type === "enemy") {
      // Killed by the fall: loot drops into the chasm, not onto the void tile.
      if (entity.fellIntoChasm) return;
      entity.fellIntoChasm = true;
      if (isEnemyVisible(context, entity)) context.onSound?.('monsterFall');
      const sprite = entity.sprite;
      if (sprite && context.scene) {
        // Like a thrown item falling out of sight, the monster shrinks and
        // fades as it drops into the dark; death lands when it is gone.
        // `moving` keeps the scheduler from giving it (or anyone else) a
        // turn while it is still visibly falling.
        entity.moving = true;
        context.scene.tweens.add({
          targets: sprite,
          alpha: 0,
          scaleX: 0.2,
          scaleY: 0.2,
          duration: 160,
          ease: "Sine.easeIn",
          onComplete: () => {
            entity.moving = false;
            if (!context.entities.includes(entity)) return;
            entity.takeDamage(entity.healthPoints);
            removeEntity(context, entity);
          },
        });
      } else {
        entity.takeDamage(entity.healthPoints);
        removeEntity(context, entity);
      }
    }
  },

  moveEntityTo: function (context: GameContext, entity: Entity, x: number, y: number, instant = false, allowChasm = false): void {
    const tiles = terrainFor(context);
    if (context.map == undefined || context.scene == undefined) {
      throw new Error("context.map is undefined");
    }

    // Enforce actor occupancy here too, not just in individual AI paths. A
    // wider body cannot be squeezed onto a cell next to another actor, and a
    // multi-tile body must fit every destination cell without cutting a
    // diagonal corner. Single-cell actors keep their legacy fast path.
    if (entity.type !== "item") {
      const fp = actorFootprint(entity);
      if ((fp.width > 1 || fp.height > 1) &&
          !this.canFootprintOccupy(context, entity, x, y, { swept: true, allowChasm })) return;
    }
    if (entity.type !== "item" && context.entities.some(other =>
      other !== entity && other.type !== "item" && other.healthPoints > 0 &&
      bodyOverlapsAt(entity, x, y, other)
    )) return;

    const oldX = entity.x;
    const oldY = entity.y;
    const entering = oldX !== x || oldY !== y;
    const closeDoorBehind = () => {
      if (oldX === undefined || oldY === undefined ||
          (oldX === entity.x && oldY === entity.y) ||
          tiles.getDoorState(oldX, oldY) !== "open") return;
      // Items dropped in a doorway prop it open.
      if (context.entities.some(e => e !== entity && e.sprite &&
          e.x === oldX && e.y === oldY)) return;
      tiles.setDoorState(oldX, oldY, "closed");
      context.onSound?.('doorClose', { x: oldX, y: oldY });
      this.pathGrid?.setWalkableAt(oldX, oldY, false);
      this.onTerrainChanged?.();
    };
    let destX = x;
    let destY = y;

    const flying = entity.isFlying;
    const entryTile = tiles.getTileState(destX, destY);
    if (entering && !flying && entity.type !== "item" && entity.healthPoints > 0 &&
        oldX !== undefined && oldY !== undefined && entryTile?.feature === "trap" &&
        entryTile.trapKind === "geyser" && entryTile.trap !== "triggered") {
      pressPlate(context, destX, destY);
      this.onTerrainChanged?.();
      // Reserve the pressure plate before applying forced movement. Resolve it
      // synchronously, never from a tween callback or a second actor action.
      entity.x = destX;
      entity.y = destY;
      context.onGasContact?.(entity);
      closeDoorBehind();
      entity.sprite?.setPosition(context.map.tileToWorldX(destX)!, context.map.tileToWorldY(destY)!);
      if (entity.healthPoints <= 0) return;
      if (entity.type === "player") sfx.step();
      if (entity === context.player) {
        context.player.walkPath = [];
        context.player.inputBuffer = [];
      }
      this.log(context, `A geyser erupts beneath ${entity.type === "player" ? "you" : entity.name}!`);
      // Diagonal entries choose the horizontal component, so every blast has
      // a predictable cardinal direction and never cuts a wall corner.
      const dx = Math.sign(destX - oldX);
      const dy = dx === 0 ? Math.sign(destY - oldY) : 0;
      if (!this.geyserPush(context, entity, dx, dy)) {
        this.log(context, `${entity.type === "player" ? "You" : entity.name} cannot be displaced by the geyser.`);
      }
      return;
    }
    // Flying actors do not contact water, ice, vegetation or pressure plates.
    if (entity.type !== "item" && !flying && entering && tiles.getFeature(destX, destY) === "ice") {
      if (hasEffect(entity, "burning")) {
        tiles.setFeature(destX, destY, "water");
        this.onTerrainChanged?.();
        this.log(context, "The ice melts back into water.");
      } else {
        applyEffect(entity, createCrippledEffect(2));
      }
    }
    if (!flying && tiles.getFeature(destX, destY) === "water" && hasEffect(entity, "burning")) {
      removeEffect(entity, "burning");
      this.log(context, `${entity.type === "player" ? "You step" : `${entity.name} steps`} into water and the flames go out.`);
    }

    // Confusion and frost plates affect either side; other ordinary traps
    // (darts, fire, teleport, summon, alarm) remain player-only.
    if ((entity.type === "player" || (entity.type === "enemy" &&
        (entryTile?.trapKind === "confusion" || entryTile?.trapKind === "frost"))) &&
        !flying && entering) {
      const state = tiles.getTileState(destX, destY);
      if (state && state.feature === "trap" && state.trapKind !== "arrow" && state.trap !== "triggered") {
        pressPlate(context, destX, destY);
        this.onTerrainChanged?.();

        const kind = state.trapKind ?? "dart";
        this.log(context, entity.type === "player" ? `You step on a ${kind} trap!` : `${entity.name} steps on a ${kind} trap!`);

        switch (kind) {
          case "confusion":
            applyEffect(entity, createConfusedEffect());
            if (entity === context.player) {
              context.player.walkPath = [];
              context.player.inputBuffer = [];
            }
            break;
          case "summon":
            this.log(context, context.onSummonTrap?.(destX, destY)
              ? "The trap summons a Skeleton!"
              : "The summoning trap fizzles: no room for a Skeleton.");
            break;
          case "alarm":
            for (const enemy of context.entities) {
              if (enemy.type === "enemy" && enemy.healthPoints > 0 &&
                  enemy.x !== undefined && enemy.y !== undefined &&
                  Math.max(Math.abs(enemy.x - destX), Math.abs(enemy.y - destY)) <= 8) {
                enemy.hearNoise(destX, destY);
              }
            }
            this.log(context, "An alarm rings out! Nearby enemies investigate the noise.");
            break;
          case "dart":
            applyEffect(entity, createPoisonedEffect());
            break;
          case "fire":
            applyEffect(entity, createBurningEffect());
            break;
          case "frost":
            applyEffect(entity, createFrozenEffect());
            // The skip alone is easy to shrug off in an empty room; the slow
            // makes the trap a real tempo cost wherever it sits.
            applyEffect(entity, createChilledEffect());
            break;
          case "teleport": {
            const tile = this.randomWalkableTile(context, destX, destY);
            if (tile) {
              context.onSound?.('teleport');
              destX = tile.x;
              destY = tile.y;
              this.log(context, "The trap teleports you to a new location!");
            }
            break;
          }
        }
      }
    }

    // Tall grass is trampled by walking through it. Entering the tile flattens
    // the blades into bare floor, so nobody can stand hidden in it after a
    // move; hide BEHIND a patch instead. Burning actors ignite it instead:
    // fire is the other way to clear grass.
    if (entering && !flying && entity.type !== "item" && entity.healthPoints > 0 &&
        !hasEffect(entity, "burning") && tiles.getFeature(destX, destY) === "grass") {
      tiles.clearFeature(destX, destY);
      this.onTerrainChanged?.();
      // Only the hero disturbs hidden stones; monster-driven trampling must not
      // create unannounced loot across the floor.
      if (entity.type === "player") {
        context.onGrassTrampled?.(entity, destX, destY);
      }
    }

    // Grass is flammable: a burning creature marks the grass on or next to
    // it — where it stood and where it lands — and that grass catches fire
    // on the turn after, at the creature's next burning tick, even if the
    // creature has moved on by then. The tick itself lives in effects.ts.
    if (!flying && hasEffect(entity, "burning")) {
      if (entering && oldX !== undefined && oldY !== undefined) {
        this.queueGrassIgnition(context, entity, oldX, oldY);
      }
      this.queueGrassIgnition(context, entity, destX, destY);
    }

    if (entity.type === 'player' && entering && !flying && destX === x && destY === y) {
      if (tiles.getFeature(x, y) === 'water') context.onSound?.('waterStep');
      // Grass may have been trampled away during entry.
      else if (entryTile?.feature === 'grass') context.onSound?.('grassStep');
      else if (entryTile?.feature !== 'chasm') sfx.step();
    }
    // Unseen monsters should not make the player wait for invisible walk
    // animations. Keep animations when either endpoint is visible.
    if (instant || (entity.type === "enemy" &&
        !context.visibleTiles.has(`${entity.x},${entity.y}`) &&
        !context.visibleTiles.has(`${destX},${destY}`))) {
      entity.x = destX;
      entity.y = destY;
      if (entering) context.onGasContact?.(entity);
      if (!flying && entering) this.triggerArrowTrap(context, destX, destY);
      closeDoorBehind();
      entity.sprite?.setPosition(
        context.map.tileToWorldX(destX)!, context.map.tileToWorldY(destY)!
      );
      return;
    }
    // Reserve the destination before another actor can choose its move.
    // The sprite animates independently of the logical tile coordinates.
    entity.x = destX;
    entity.y = destY;
    if (entering) context.onGasContact?.(entity);
    if (entity.type !== "item" && !flying && entering) this.triggerArrowTrap(context, destX, destY);
    if (entity.healthPoints <= 0 && entity.type !== "item") {
      closeDoorBehind();
      return;
    }
    entity.moving = true;

    const walk = context.scene.tweens.add({
      targets: entity.sprite!,
      onComplete: () => {
        delete entity.walkTween;
        entity.moving = false;
        closeDoorBehind();
      },
      x: context.map.tileToWorldX(destX)!,
      y: context.map.tileToWorldY(destY)!,
      ease: "Linear",
      duration: 100
    });
    if (entity === context.player && entity.moving && entering && !flying && destX === x && destY === y) {
      entity.walkTween = walk;
    }
  },

  // Returns a random walkable, unoccupied, feature-unblocked tile. Used by
  // the teleport trap. Keeps x < 67 so the player never lands under the UI.
  randomWalkableTile: function (
    context: GameContext,
    excludeX: number,
    excludeY: number,
    { avoidExit = false } = {}
  ): { x: number; y: number } | null {
    const tiles = terrainFor(context);
    const level = this.currentLevel;
    if (!level) return null;

    // The factory exit chamber is entirely north of the gate. Its floor
    // tiles are walkable, but teleportation must not bypass the puzzle.
    let firstRow = 0;
    if (context.floor === 10) {
      tiles.forEachFeature((x, y, tile) => {
        if (tile.feature === 'gate' && tiles.isBlocking(x, y)) firstRow = y + 1;
      });
    }
    const cells: Array<{ x: number; y: number }> = [];
    for (let y = firstRow; y < level.length; y++) {
      for (let x = 0; x < level[0].length; x++) {
        if (x >= 67) continue;
        if (level[y][x] !== 0) continue;
        if (x === excludeX && y === excludeY) continue;
        if (avoidExit && x === context.stairsX && y === context.stairsY) continue;
        if (tiles.isBlocking(x, y)) continue;

        const occupied = context.entities.some(
          (e) => e.sprite && e.x === x && e.y === y
        );
        if (occupied || actorBodyAtTile(context.entities, x, y)) continue;

        cells.push({ x, y });
      }
    }

    if (cells.length === 0) return null;
    return cells[Math.floor(Math.random() * cells.length)];
  },

  // One empty, walkable, feature-unblocked cardinal neighbour. Used to place
  // a mirror image without overlapping another actor or a hazard.
  adjacentEmptyTile: function (
    context: GameContext,
    x: number,
    y: number
  ): { x: number; y: number } | null {
    const tiles = terrainFor(context);
    const level = this.currentLevel;
    if (!level) return null;
    const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }
    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (level[ny]?.[nx] !== 0) continue;
      if (tiles.isBlocking(nx, ny)) continue;
      if (context.entities.some(e => e.sprite && e.x === nx && e.y === ny)) continue;
      if (actorBodyAtTile(context.entities, nx, ny)) continue;
      return { x: nx, y: ny };
    }
    return null;
  },

  // Armor curse proc: fires once per successful enemy hit against the hero.
  // Passive armor curses (Metabolism, Bulk) are handled by basicHero.
  procArmorCurse: function (context: GameContext, victim: Entity): void {
    const tiles = terrainFor(context);
    const armor = (victim as any).armor as Entity | undefined;
    if (!armor?.cursed || !armor.curseId) return;
    const id = armor.curseId;
    if (id === "metabolism" || id === "bulk") return;
    if (Math.random() >= CURSE_PROC_CHANCE) return;

    if (id === "displacement") {
      if (victim.x === undefined || victim.y === undefined) return;
      const tile = this.randomWalkableTile(context, victim.x, victim.y);
      if (!tile) return;
      context.onSound?.('teleport');
      victim.x = tile.x;
      victim.y = tile.y;
      if (context.map && victim.sprite) {
        victim.sprite.setPosition(
          context.map.tileToWorldX(tile.x)!,
          context.map.tileToWorldY(tile.y)!
        );
      }
      const player = context.player;
      if (victim === player) {
        player.walkPath = [];
        player.inputBuffer = [];
      }
      this.log(context, "Your cursed armor displaces you!");
    } else if (id === "multiplicity") {
      if (victim.x === undefined || victim.y === undefined) return;
      const spot = this.adjacentEmptyTile(context, victim.x, victim.y);
      if (!spot) return;
      context.entities.push(new MirrorImage(context, spot.x, spot.y, victim));
      this.log(context, "Your cursed armor conjures a mirror image!");
    } else if (id === "anti-entropy") {
      applyEffect(victim, createBurningEffect());
      if (victim.x !== undefined && victim.y !== undefined) {
        const vx = victim.x;
        const vy = victim.y;
        const targets = context.entities.filter(e =>
          e.type === "enemy" && !e.isDecoy && e.healthPoints > 0 &&
          e.x !== undefined && e.y !== undefined &&
          ((e.x === vx && Math.abs(e.y - vy) === 1) ||
           (e.y === vy && Math.abs(e.x - vx) === 1)));
        for (const enemy of targets) applyEffect(enemy, createFrozenEffect());
        this.log(context, targets.length
          ? "Your cursed armor sears you and freezes nearby enemies!"
          : "Your cursed armor sears you!");
      }
    } else if (id === "corrosion") {
      applyEffect(victim, createPoisonedEffect());
      this.log(context, "Your cursed armor splashes you with caustic ooze!");
    } else if (id === "stench") {
      if (victim.x !== undefined && victim.y !== undefined) {
        const count = context.onCreatePoisonGas?.(victim.x, victim.y) ?? 0;
        if (count) this.log(context, "Your cursed armor releases a cloud of toxic gas!");
      }
    } else if (id === "overgrowth") {
      if (victim.x !== undefined && victim.y !== undefined) {
        let grown = 0;
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = victim.x + dx;
          const ny = victim.y + dy;
          if (this.currentLevel[ny]?.[nx] === 0 &&
              tiles.getFeature(nx, ny) === undefined && !tiles.isBlocking(nx, ny)) {
            tiles.setFeature(nx, ny, "grass");
            grown++;
          }
        }
        if (grown) {
          this.onTerrainChanged?.();
          this.log(context, "Your cursed armor makes grass sprout around you!");
        }
      }
    }
  },

  // Weapon curse proc: fires once per successful player hit. Passive weapon
  // curses (Wayward, Polarized) are handled by basicHero / tieredEquipment.
  procWeaponCurse: function (context: GameContext, attacker: Entity, victim: Entity, damageDealt: number): void {
    const weapon = (attacker as any).weapon as Entity | undefined;
    if (!weapon?.cursed || !weapon.curseId) return;
    const id = weapon.curseId;
    if (id === "wayward" || id === "polarized") return;

    if (id === "sacrificial") {
      if (damageDealt <= 0) return;
      const cost = Math.max(1, Math.ceil(damageDealt * 0.25));
      attacker.takeDamage(cost);
      spawnEntityFloatingText(attacker, `-${cost}`);
      this.log(context, "Your cursed weapon drains your life force!");
      if (attacker.healthPoints <= 0) removeEntity(context, attacker);
      return;
    }
    if (Math.random() >= CURSE_PROC_CHANCE) return;

    if (id === "displacing") {
      if (victim.x === undefined || victim.y === undefined) return;
      const tile = this.randomWalkableTile(context, victim.x, victim.y);
      if (!tile) return;
      if (isEnemyVisible(context, victim)) context.onSound?.('teleport');
      victim.x = tile.x;
      victim.y = tile.y;
      victim.sprite?.setPosition(
        context.map ? context.map.tileToWorldX(tile.x)! : tile.x * 16,
        context.map ? context.map.tileToWorldY(tile.y)! : tile.y * 16
      );
      this.log(context, "Your cursed weapon flings the enemy away!");
    } else if (id === "annoying") {
      if (attacker.x === undefined || attacker.y === undefined) return;
      let woke = 0;
      for (const e of context.entities) {
        if (e.type === "enemy" && !e.isDecoy && e.healthPoints > 0 &&
            e.x !== undefined && e.y !== undefined &&
            Math.max(Math.abs(e.x - attacker.x), Math.abs(e.y - attacker.y)) <= 8) {
          e.hearNoise(attacker.x, attacker.y);
          woke++;
        }
      }
      if (woke) this.log(context, "Your cursed weapon draws enemies to you!");
    } else if (id === "exhausting") {
      applyEffect(attacker, createCrippledEffect());
      this.log(context, "Your cursed weapon exhausts you!");
    }
  },

  // Weapon glyph proc: fires once per successful player weapon hit. Passive
  // glyphs (luck, range) need no proc and are handled elsewhere.
  procWeaponGlyph: function (context: GameContext, attacker: Entity, victim: Entity, _damageDealt: number): void {
    const weapon = (attacker as any).weapon as Entity | undefined;
    const glyph = weapon?.glyph as string | undefined;
    if (!weapon || !glyph || attacker.healthPoints <= 0 ||
        victim.healthPoints <= 0 || victim.type !== "enemy") return;

    if (glyph === "fire") {
      applyEffect(victim, createBurningEffect(9));
      if (isEnemyVisible(context, victim)) this.log(context, `${weapon.displayName} sets ${victim.name} on fire!`);
    } else if (glyph === "frost") {
      applyEffect(victim, createFrozenEffect(1));
      applyEffect(victim, createChilledEffect());
      if (isEnemyVisible(context, victim)) this.log(context, `${weapon.displayName} chills ${victim.name}!`);
    } else if (glyph === "push") {
      if (attacker.x === undefined || attacker.y === undefined ||
          victim.x === undefined || victim.y === undefined) return;
      const dx = Math.sign(victim.x - attacker.x);
      const dy = Math.sign(victim.y - attacker.y);
      if (!dx && !dy) return;
      this.knockback(context, victim, dx, dy);
    }
  },

  // Armor glyph proc: contact-only reactions to a successful enemy hit against
  // the hero. Ranged attacks do not trigger thorns or push.
  procArmorGlyph: function (context: GameContext, victim: Entity, attacker: Entity, damageDealt: number, rangedAttack: number): void {
    const armor = (victim as any).armor as Entity | undefined;
    const glyph = armor?.glyph as string | undefined;
    if (!armor || !glyph || rangedAttack || victim.healthPoints <= 0 ||
        attacker.healthPoints <= 0 || victim.type !== "player" || attacker.type !== "enemy") return;

    if (glyph === "thorns") {
      if (damageDealt <= 0) return;
      const reflected = Math.max(1, Math.round(damageDealt * ARMOR_GLYPH_REFLECT_RATIO));
      attacker.takeDamage(reflected);
      if (isEnemyVisible(context, attacker)) spawnEntityFloatingText(attacker, `-${reflected}`);
      announceHit(context, attacker, `${armor.displayName} returns ${reflected} damage to ${attacker.name}!`, true);
      if (attacker.healthPoints <= 0) removeEntity(context, attacker);
    } else if (glyph === "push") {
      if (attacker.x === undefined || attacker.y === undefined ||
          victim.x === undefined || victim.y === undefined) return;
      const dx = Math.sign(attacker.x - victim.x);
      const dy = Math.sign(attacker.y - victim.y);
      if (!dx && !dy) return;
      this.knockback(context, attacker, dx, dy);
    }
  },

  // Wand curse proc: a cursed wand may redirect its own magic onto the caster
  // instead of the target. The charge is still spent; only the effect flips.
  procWandCurse: function (context: GameContext, caster: Entity, wand: Entity): boolean {
    if (!wand?.cursed || wand.curseId !== "backfiring") return false;
    if (Math.random() >= CURSE_PROC_CHANCE) return false;
    const source = wand as unknown as {
      wandEffects?: () => StatusEffect[];
      wandEffect?: () => StatusEffect;
    };
    const effects = source.wandEffects?.() ?? (source.wandEffect ? [source.wandEffect()] : []);
    for (const effect of effects) applyEffect(caster, effect);
    this.log(context, "Your cursed wand backfires!");
    return true;
  },

  conductShock: function (context: GameContext, target: Entity, primaryDamage: number, excluded: ReadonlySet<Entity> = new Set()): void {
    const tiles = terrainFor(context);
    if (!Number.isFinite(primaryDamage) || primaryDamage <= 0 ||
        target.x === undefined || target.y === undefined || target.isFlying ||
        tiles.getFeature(target.x, target.y) !== "water") return;
    const connected = new Set<string>();
    const pending: Array<[number, number]> = [[target.x, target.y]];
    for (let index = 0; index < pending.length; index++) {
      const [x, y] = pending[index];
      const key = `${x},${y}`;
      if (connected.has(key) || this.currentLevel[y]?.[x] !== 0 || tiles.getFeature(x, y) !== "water") continue;
      connected.add(key);
      pending.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    // Snapshot victims before deaths/drop hooks mutate the entity list. No recursive
    // attacks, hit effects, crits or accuracy rolls: each secondary victim is hit once.
    const victims = context.entities.filter(e => e !== target && !excluded.has(e) &&
      (e.type === "player" || e.type === "enemy") && e.healthPoints > 0 &&
      e.x !== undefined && e.y !== undefined && connected.has(`${e.x},${e.y}`) &&
      !e.isFlying);
    const baseDamage = Math.ceil(primaryDamage / 2);
    for (const victim of victims) {
      if (!context.entities.includes(victim) || victim.healthPoints <= 0) continue;
      const damage = Math.max(0, baseDamage - (victim.resistance.shock ?? 0) + (victim.vulnerability.shock ?? 0));
      if (damage > 0) victim.takeDamage(damage);
      context.onShockArc?.({ fromX: target.x, fromY: target.y, toX: victim.x!, toY: victim.y!, damageType: "shock" });
      announceHit(context, victim,
        `Water conducts lightning into ${victim.type === "player" ? "you" : victim.name} for ${damage} shock damage.`, damage > 0);
      if (victim.healthPoints <= 0) removeEntity(context, victim);
    }
  },

  // Airborne actors can be struck by direct arcs too. Water extends the splash
  // to grounded actors throughout the connected pool. Adjacent actors take the
  // stronger 150% arc instead of stacking it with the 50% water hit. Snapshot
  // before death hooks run; no recursive arcs, extra charges or action cost.
  conductShockAdjacent: function (context: GameContext, target: Entity, primaryDamage: number): void {
    if (!Number.isFinite(primaryDamage) || primaryDamage <= 0 ||
        target.x === undefined || target.y === undefined) return;
    const tx = target.x;
    const ty = target.y;
    const victims = context.entities.filter(e => e !== target &&
      (e.type === "player" || e.type === "enemy") && e.healthPoints > 0 &&
      e.x !== undefined && e.y !== undefined &&
      Math.max(Math.abs(e.x - tx), Math.abs(e.y - ty)) <= 1);
    this.conductShock(context, target, primaryDamage, new Set(victims));
    const baseDamage = Math.ceil(primaryDamage * 1.5);
    for (const victim of victims) {
      if (!context.entities.includes(victim) || victim.healthPoints <= 0) continue;
      const damage = Math.max(0, baseDamage - (victim.resistance.shock ?? 0) + (victim.vulnerability.shock ?? 0));
      if (damage > 0) victim.takeDamage(damage);
      context.onShockArc?.({ fromX: tx, fromY: ty, toX: victim.x!, toY: victim.y!, damageType: "shock" });
      announceHit(context, victim,
        `Lightning arcs into ${victim.type === "player" ? "you" : victim.name} for ${damage} shock damage.`, damage > 0);
      if (victim.healthPoints <= 0) removeEntity(context, victim);
    }
  },

  freezeWater: function (context: GameContext, x: number, y: number): number {
    const tiles = terrainFor(context);
    // A cardinal splash cannot freeze through corners, doors or walls.
    let count = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (this.currentLevel[ny]?.[nx] !== 0 || tiles.getFeature(nx, ny) !== "water") continue;
      tiles.setFeature(nx, ny, "ice", { iceFrozenAt: context.simulationTime ?? 0, iceMeltStage: 0 });
      context.onSound?.('freeze', { x: nx, y: ny });
      count++;
    }
    if (count) {
      this.onTerrainChanged?.();
      // Do not announce offscreen enemy frost activity.
      if (context.visibleTiles.has(`${x},${y}`)) this.log(context, "The water freezes into ice.");
    }
    return count;
  },

  // Mark grass underfoot or cardinally adjacent to (x, y) to catch fire at
  // the burning actor's next tick. Queued on the burning effect instance
  // (reassigned, never mutated in place, so reusable effect templates and
  // save/load keep working); tiles are deduplicated.
  queueGrassIgnition: function (
    context: GameContext,
    entity: Entity,
    x: number,
    y: number
  ): void {
    const effect = entity.effects?.find(e => e.id === "burning");
    if (!effect) return;
    const tiles = terrainFor(context);
    if (typeof tiles?.getFeature !== "function") return;
    const queued = new Map((effect.pendingGrassIgnition ?? [])
      .map(tile => [`${tile.x},${tile.y}`, tile] as const));
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (this.currentLevel?.[ny]?.[nx] !== 0 || tiles.getFeature(nx, ny) !== "grass") continue;
      queued.set(`${nx},${ny}`, { x: nx, y: ny });
    }
    if (queued.size) effect.pendingGrassIgnition = [...queued.values()];
  },

  // Schedule the grass cardinally adjacent to freshly burned tiles to catch
  // fire one turn later. Fire therefore crosses a field tile by tile, one
  // ring per turn, instead of consuming the whole patch at once. The
  // earliest scheduled turn wins when several fronts reach the same tile.
  scheduleGrassFireSpread: function (
    context: GameContext,
    burned: Array<{ x: number; y: number }>
  ): void {
    const tiles = terrainFor(context);
    if (typeof tiles?.getFeature !== "function" || typeof tiles?.setFeature !== "function") return;
    const at = (context.simulationTime ?? 0) + 1;
    for (const cell of burned) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cell.x + dx;
        const ny = cell.y + dy;
        if (this.currentLevel?.[ny]?.[nx] !== 0 || tiles.getFeature(nx, ny) !== "grass") continue;
        const existing = typeof tiles.getTileState === "function"
          ? tiles.getTileState(nx, ny)?.grassIgnitesAt : undefined;
        if (existing !== undefined && Number.isFinite(existing) && existing <= at) continue;
        tiles.setFeature(nx, ny, "grass", { grassIgnitesAt: at });
      }
    }
  },

  // Burn the given grass tiles now: clear them, ignite grounded occupants,
  // show the flames, and schedule neighbouring grass for the next turn.
  burnGrassTiles: function (
    context: GameContext,
    cells: Array<{ x: number; y: number }>,
    entity: Entity | undefined
  ): Array<{ x: number; y: number }> {
    const tiles = terrainFor(context);
    const burned: Array<{ x: number; y: number }> = [];
    const seen = new Set<string>();
    for (const { x, y } of cells) {
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (this.currentLevel?.[y]?.[x] !== 0 || tiles.getFeature(x, y) !== "grass") continue;
      tiles.clearFeature(x, y);
      burned.push({ x, y });
    }
    if (!burned.length) return burned;

    const burnedKeys = new Set(burned.map(cell => `${cell.x},${cell.y}`));
    // Terrain contact is logical, independent of sprites or current visibility.
    for (const other of context.entities ?? []) {
      if (other !== entity && (other.type === "player" || other.type === "enemy") &&
          other.healthPoints > 0 && other.x !== undefined && other.y !== undefined &&
          burnedKeys.has(`${other.x},${other.y}`) && !other.isFlying &&
          !hasEffect(other, "burning")) {
        applyEffect(other, createBurningEffect());
      }
    }
    this.scheduleGrassFireSpread(context, burned);
    context.onGrassBurn?.(burned);
    this.onTerrainChanged?.();
    return burned;
  },

  // Ignite grass at (x, y) right now — or, when (x, y) itself is not grass
  // (a fire trap plate), the grass cardinally adjacent to it. The flames
  // then spread from each burned tile to its grass neighbours one turn at
  // a time (scheduleGrassFireSpread / tickGrassFire).
  igniteGrass: function (
    context: GameContext,
    entity: Entity | undefined,
    x: number,
    y: number
  ): void {
    const tiles = terrainFor(context);
    if (!this.currentLevel) return;

    const dirs: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const seeds = tiles.getFeature(x, y) === "grass"
      ? [{ x, y }]
      : dirs.map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
    const burned = this.burnGrassTiles(context, seeds, entity);
    if (!burned.length) return;
    this.log(context, `Fire burns through ${burned.length} grass tile${burned.length === 1 ? "" : "s"}!`);
  },

  nextGrassFireEvent: function (context: GameContext): number {
    const tiles = terrainFor(context);
    if (typeof tiles?.forEachFeature !== "function") return Infinity;
    let next = Infinity;
    tiles.forEachFeature((_x, _y, tile) => {
      if (tile.feature === "grass" && Number.isFinite(tile.grassIgnitesAt)) {
        next = Math.min(next, tile.grassIgnitesAt as number);
      }
    });
    return next;
  },

  // Burn every grass tile scheduled for now, scheduling each fresh burn's
  // neighbours for the next turn. Returns whether anything burned.
  tickGrassFire: function (context: GameContext): boolean {
    const tiles = terrainFor(context);
    if (typeof tiles?.forEachFeature !== "function") return false;
    const now = context.simulationTime ?? 0;
    const due: Array<{ x: number; y: number }> = [];
    tiles.forEachFeature((x, y, tile) => {
      if (tile.feature === "grass" && Number.isFinite(tile.grassIgnitesAt) &&
          (tile.grassIgnitesAt as number) <= now + 1e-9) {
        due.push({ x, y });
      }
    });
    if (!due.length) return false;
    this.burnGrassTiles(context, due, undefined);
    return true;
  },

  // Pause grass-fire clocks while their floor is inactive (the same
  // treatment ice melt gets): shift scheduled burns by the time away.
  shiftGrassFireTimers: function (context: GameContext, pausedTime: number): void {
    if (!Number.isFinite(pausedTime)) return;
    const tiles = terrainFor(context);
    if (typeof tiles?.forEachFeature !== "function" || typeof tiles?.setFeature !== "function") return;
    const scheduled: Array<{ x: number; y: number; at: number }> = [];
    tiles.forEachFeature((x, y, tile) => {
      if (tile.feature === "grass" && Number.isFinite(tile.grassIgnitesAt)) {
        scheduled.push({ x, y, at: tile.grassIgnitesAt as number });
      }
    });
    for (const tile of scheduled) {
      tiles.setFeature(tile.x, tile.y, "grass", { grassIgnitesAt: tile.at + pausedTime });
    }
  },

  // Trace in travel order, not entity-list order. Items and dead actors
  // do not stop projectiles, and the launch tile is excluded. Grid cells the
  // line clips at a corner count, so an ally standing diagonally in a doorway
  // still blocks the shot rather than letting it slip past on a tie-break.
  firstActorInPath: function (
    context: GameContext,
    attacker: Entity,
    tx: number,
    ty: number
  ): Entity | undefined {
    if (attacker.x === undefined || attacker.y === undefined) return undefined;
    const points = cellsAlongLine(attacker.x, attacker.y, tx, ty);
    for (const [x, y] of points.slice(1)) {
      const actor = context.entities.find(e => {
        if (e === attacker || (e.type !== "enemy" && e.type !== "player") ||
            e.healthPoints <= 0 || e.x === undefined || e.y === undefined) return false;
        // A wide body intercepts the bolt on any of its cells, not only when
        // the exact line passes through its anchor.
        return footprintContains(actorFootprint(e), e.x, e.y, x, y);
      });
      if (actor) return actor;
    }
    return undefined;
  },

  attackEntity: function (
    context: GameContext,
    attacker: Entity,
    victim: Entity,
    rangedAttack: number,
    tint: number | undefined,
    damageType?: DamageType
  ): void {
    if (!context.scene || !context.map) {
      throw new Error("context scene or map are missing");
    }
    if (rangedAttack) {
      victim = this.firstActorInPath(context, attacker, victim.x!, victim.y!) ?? victim;
    }
    attacker.moving = true;
    attacker.tweens = attacker.tweens || 0;
    attacker.tweens += 1;

    if (!rangedAttack) {
      const strike = attacker === context.player;
      const dx = victim.x! - attacker.x!;
      const dy = victim.y! - attacker.y!;
      const tween = context.scene.tweens.add({
        targets: attacker.sprite!,
        onComplete: () => {
          if (strike) delete attacker.meleePose;
          attacker.sprite!.x = context.map!.tileToWorldX(attacker.x!)!;
          attacker.sprite!.y = context.map!.tileToWorldY(attacker.y!)!;
          attacker.moving = false;
          attacker.tweens -= 1;

          this.resolveAndApplyAttack(
            context,
            attacker,
            victim,
            rangedAttack,
            damageType
          );
        },
        // Leave room between combatants for the Warrior's extended weapon.
        x: strike ? attacker.sprite!.x + 4 * Math.sign(dx) : context.map.tileToWorldX(victim.x!)!,
        y: strike ? attacker.sprite!.y + 4 * Math.sign(dy) : context.map.tileToWorldY(victim.y!)!,
        ease: "Power2",
        hold: 0,
        duration: 50,
        delay: 0,
        yoyo: true
      });
      if (strike && attacker.moving) attacker.meleePose = { dx, dy, tween };
    } else {
      const x = context.map.tileToWorldX(attacker.x!)!;
      const y = context.map.tileToWorldY(attacker.y!)!;
      const projectileTexture = attacker === context.player
        ? context.player.currentWeapon()?.projectileTexture
        : attacker.projectileTexture;
      // Every ranged attack carries generated bolt art. Without it there is
      // nothing sensible to draw, so resolve at once instead of showing a
      // borrowed atlas frame.
      if (!projectileTexture) {
        attacker.moving = false;
        attacker.tweens -= 1;
        this.resolveAndApplyAttack(context, attacker, victim, rangedAttack, damageType);
        return;
      }
      if (projectileTexture === GOBLIN_ARROW_TEXTURE && isEnemyVisible(context, attacker)) {
        context.onSound?.('arrow');
      }
      const targetX = context.map.tileToWorldX(victim.x!)!;
      const targetY = context.map.tileToWorldY(victim.y!)!;
      const offset = tileSize / 2;
      const sprite = context.scene.add
        .sprite(x + offset, y + offset, projectileTexture, 0)
        .setOrigin(0.5)
        .setDepth(250);
      sprite.setRotation(Math.atan2(targetY - y, targetX - x));
      const bowShot = attacker.textureKey === 'goblin' && !!attacker.sprite;
      if (bowShot) {
        drawGoblinBow(context.scene, attacker.sprite!, targetX, targetY);
        sprite.setVisible(false);
      }
      if (tint) {
        sprite.tint = tint;
      }

      context.scene.tweens.add({
        targets: sprite,
        delay: bowShot ? 117 : 0,
        onStart: () => sprite.setVisible(true),
        onComplete: () => {
          attacker.moving = false;
          attacker.tweens -= 1;

          this.resolveAndApplyAttack(
            context,
            attacker,
            victim,
            rangedAttack,
            damageType
          );
          sprite.destroy();
        },
        x: targetX + offset,
        y: targetY + offset,
        ease: "Power2",
        hold: 0,
        duration: 120
      });
    }
  },

  resolveAndApplyAttack: function (
    context: GameContext,
    attacker: Entity,
    victim: Entity,
    rangedAttack: number,
    damageType?: DamageType
  ): void {
    const result = resolveAttack(context, attacker, victim, {
      damageType: damageType ?? "physical",
      isRanged: rangedAttack ? true : false,
      // Sidearm strikes can skip abilities that belong to the primary attack.
      onHitEffects: attacker.onHitEffects(!!rangedAttack)
    });

    applyAttackResult(context, attacker, victim, result, {
      applyEffect: (target, effect) => applyEffect(target, effect),
      removeEffect: (target, id) => removeEffect(target, id),
      removeEntity: (ctx, target) => removeEntity(ctx, target),
      onHit: () => {
        const attackNote = [result.surprise ? "Surprise" : "", result.crit ? "Critical" : ""].filter(Boolean).join(", ");
        const prefix = attackNote ? `${attackNote}! ` : "";
        const seenVictim = isEnemyVisible(context, victim);
        if (result.fireHealing !== undefined) {
          showFireAbsorption(victim, result.fireHealing);
        } else if (result.damage > 0) {
          if (seenVictim) spawnEntityFloatingText(victim, `-${result.damage}`);
          announceHit(context, victim,
            `${prefix}${attacker.type === "player" ? "You hit" : `${attacker.name} hits`} ${victim.type === "player" ? "you" : victim.name} for ${result.damage} ${result.damageType} damage.`, true);
        } else {
          announceHit(context, victim,
            `${prefix}${attacker.type === "player" ? "You hit" : `${attacker.name} hits`} ${victim.type === "player" ? "you" : victim.name} for no damage.`);
        }
        // Absorbed hits still get impact audio, but no wound visuals.
        if (seenVictim) this.applyHitEffects(context, victim, result.surprise, result.damage > 0, result.crit);
        // Ordinary weapon attacks retain curse procs; throws/wands do not.
        if (victim.type === "player") this.procArmorCurse(context, victim);
        if (attacker.type === "player") this.procWeaponCurse(context, attacker, victim, result.damage);
        // Glyphs ride the same successful-hit hook as curses. Weapon glyphs
        // trigger only when the player lands a weapon hit; armor glyphs only
        // answer adjacent enemy strikes.
        if (attacker.type === "player") this.procWeaponGlyph(context, attacker, victim, result.damage);
        if (victim.type === "player") this.procArmorGlyph(context, victim, attacker, result.damage, rangedAttack);
        // Unknown physical gear becomes familiar from real combat use. A weapon
        // learns from a landed swing; armor learns from blows taken and from
        // the physical damage it absorbs.
        if (attacker.type === "player") context.player?.currentWeapon?.()?.learnEquipmentFromUse?.();
        if (victim.type === "player") {
          const armor = context.player?.armor;
          armor?.learnEquipmentFromUse?.();
          const armorProtection = typeof armor?.protection === "function" ? armor.protection() : 0;
          const absorbedByArmor = Math.min(
            Math.max(0, result.absorbedDamage ?? 0),
            Math.max(0, armorProtection)
          );
          armor?.learnArmorFromAbsorbedDamage?.(absorbedByArmor);
        }
      }
    });
  },

  log: function (context: GameContext, text: string): void {
    context.messages.unshift(text);
    context.messages = context.messages.slice(0, 20);
  },

  applyHitEffects: function (context: GameContext, victim: Entity, surprise = false, damaged = true, critical = false): void {
    if (!context.scene) return;
    if (critical && damaged) context.onSound?.('critical');

    if (victim.type === "player") {
      if (damaged) sfx.hurt();
      else sfx.deflect();
    } else if (surprise) {
      sfx.surpriseHit();
    } else {
      sfx.hit();
    }

    // A fully absorbed hit only carries sound; no wound visuals are shown.
    if (!damaged) return;

    // White flash on the victim's sprite.
    if (victim.sprite) {
      const prevTint = victim.sprite.tint;
      victim.sprite.setTint(0xffffff);
      context.scene.time.delayedCall(90, () => {
        if (victim.sprite) victim.sprite.setTint(prevTint);
      });
    }

    // Red impact sparks at the victim's position.
    if (context.map && victim.x !== undefined && victim.y !== undefined) {
      const wx = context.map.tileToWorldX(victim.x)! + 8;
      const wy = context.map.tileToWorldY(victim.y)! + 8;
      const emitter = context.scene.add.particles(wx, wy, "spark", {
        speed: { min: 20, max: 70 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.2, end: 0 },
        lifespan: 260,
        quantity: 6,
        tint: 0xff6a6a,
        emitting: false
      });
      emitter.explode(6);
      context.scene.time.delayedCall(400, () => emitter.destroy());
    }
  }
};

export default dungeon;
