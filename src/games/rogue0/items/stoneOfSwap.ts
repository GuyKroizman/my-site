import GlyphStone from "./glyphStone";
import { GLYPH_STONE_TEXTURES } from "../glyphStoneTextures";
import dungeon from "../dungeon";
import { terrainFor } from "../terrain";
import { actorFootprint, bodyAtTile } from "../actorBodies.ts";
import { footprintTiles, footprintsOverlap } from "../footprint.ts";
import type { Entity } from "../entity";
import type { GameContext } from "../context";

// Thrown at a monster, the hero and that monster trade places and the stone is
// spent. Unlike Blink it only takes effect on a hit: a miss declines here and
// the normal thrown-item landing takes over, so the stone rests on the floor
// (or drops through a chasm to the floor below) ready to be picked up again.
export default class StoneOfSwap extends GlyphStone {
  name = "Stone of Swap";
  description =
    "Throw it at a monster to swap places with it. A miss leaves the stone on the floor to pick up again; thrown into a chasm, it falls to a random spot on the floor below.";
  textureKey = GLYPH_STONE_TEXTURES.swap;
  throwToUse = true;
  // A declined swap that still struck a monster is a clattered stone on the
  // floor, not a splashed flask: see resolveThrowLanding in basicHero.
  landsOnGroundWhenThrown = true;

  constructor(context: GameContext, x?: number, y?: number) {
    super();
    this.init(context, x, y);
  }

  onThrownLand(tx: number, ty: number): boolean {
    const context = this.context;
    const player = context.player;
    if (!player || player.healthPoints <= 0 ||
        player.x === undefined || player.y === undefined) return false;

    // Any living hostile whose body covers the landing cell counts as hit,
    // exactly as for other thrown items; decoys are not real monsters.
    const target = context.entities.find(entity =>
      entity !== player && entity.type === "enemy" && !entity.isDecoy &&
      entity.healthPoints > 0 && entity.x !== undefined && entity.y !== undefined &&
      bodyAtTile(entity, tx, ty)
    );
    // A miss: no monster there. Decline so the caller lands the stone on the
    // floor, or drops it through a chasm to the floor below.
    if (!target) return false;

    if (!canSwap(context, player, target)) {
      dungeon.log(context,
        `The Stone of Swap strikes ${target.name}, but there is no room to trade places.`);
      return false;
    }

    const playerX = player.x!;
    const playerY = player.y!;
    const targetX = target.x!;
    const targetY = target.y!;
    context.onSound?.('teleport');
    moveActor(context, target, playerX, playerY);
    moveActor(context, player, targetX, targetY);
    // The hit wakes the monster where it now stands (a dormant mimic shows
    // itself instead of travelling across the floor still disguised).
    target.onAttacked?.(player);
    dungeon.log(context, `The Stone of Swap trades places with ${target.name}!`);
    return true;
  }
}

// Swapping anchors is only honest when both bodies fit where they land: every
// cell of each footprint must be floor the actor can occupy, and no third
// living actor may be standing there. The two actors themselves are exempt,
// since each is vacating the other's destination.
export function canSwap(
  context: GameContext,
  player: Entity,
  target: Entity
): boolean {
  if (player.x === undefined || player.y === undefined ||
      target.x === undefined || target.y === undefined) return false;
  return footprintFits(context, player, target.x, target.y, player, target) &&
    footprintFits(context, target, player.x, player.y, player, target);
}

function footprintFits(
  context: GameContext,
  actor: Entity,
  anchorX: number,
  anchorY: number,
  exemptA: Entity,
  exemptB: Entity
): boolean {
  const level = context.currentLevel;
  const terrain = terrainFor(context);
  for (const [x, y] of footprintTiles(actorFootprint(actor), anchorX, anchorY)) {
    if (level?.length) {
      if (y < 0 || x < 0 || y >= level.length || x >= level[0].length) return false;
      if (level[y][x] !== 0) return false;
    }
    // A flying actor may cross a chasm; everyone else needs ordinary floor,
    // with no closed door, gate or other blocking feature in the way.
    if (terrain.getFeature(x, y) === "chasm") {
      if (!actor.isFlying) return false;
    } else if (terrain.isBlocking(x, y)) {
      return false;
    }
  }
  return !context.entities.some(other =>
    other !== exemptA && other !== exemptB && other.type !== "item" &&
    other.healthPoints > 0 && other.x !== undefined && other.y !== undefined &&
    footprintsOverlap(
      actorFootprint(actor), anchorX, anchorY,
      actorFootprint(other), other.x, other.y
    )
  );
}

function moveActor(context: GameContext, actor: Entity, x: number, y: number): void {
  actor.x = x;
  actor.y = y;
  if (context.player === actor) {
    context.player.walkPath = [];
    context.player.inputBuffer = [];
  }
  if (context.map && actor.sprite) {
    actor.sprite.setPosition(
      context.map.tileToWorldX(x)!,
      context.map.tileToWorldY(y)!
    );
  }
}
