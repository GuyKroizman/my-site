import type { GameContext } from './context';
import { bodyDistance } from './actorBodies.ts';

export function shouldFetch(context: GameContext) {
  const hp = context.player?.healthPoints ?? 0;
  return !context.dogsFetchedHero && context.floor > 0 && hp > 0 && hp < 15 &&
    !context.pendingFall && !context.pendingTrapArrows && !context.entities.some(e => e.moving);
}

type Point = { x: number; y: number };

// Ignore occupants for the procession, but follow the dungeon corridors.
export function fetchRoute(start: Point, end: Point, passable: (x: number, y: number) => boolean) {
  const queue = [start];
  const previous = new Map<Point, Point>();
  const seen = new Set([`${start.x},${start.y}`]);
  for (const point of queue) {
    if (point.x === end.x && point.y === end.y) {
      const path = [point];
      while (previous.has(path[0])) path.unshift(previous.get(path[0])!);
      return path;
    }
    for (const [dx, dy] of [[1,0], [-1,0], [0,1], [0,-1]]) {
      const x = point.x + dx, y = point.y + dy;
      const key = `${x},${y}`;
      if (seen.has(key) || !passable(x, y)) continue;
      seen.add(key);
      const next = { x, y };
      previous.set(next, point);
      queue.push(next);
    }
  }
  return [];
}

export function clearReturnArea(context: GameContext, canPlace: (actor: GameContext['entities'][number], x: number, y: number) => boolean) {
  const hero = context.player!;
  const cells = context.currentLevel!.flatMap((row, y) =>
    row.flatMap((tile, x) => tile === 0 ? [{ x, y }] : []));
  cells.sort((a, b) => bodyDistance(hero, b) - bodyDistance(hero, a));
  for (const actor of context.entities) {
    if (actor.type !== 'enemy' || actor.isDecoy || actor.healthPoints <= 0 || bodyDistance(hero, actor) > 15) continue;
    const spot = cells.find(({x, y}) =>
      bodyDistance(hero, { x, y, footprint: actor.footprint }) > 15 && canPlace(actor, x, y));
    if (spot) {
      actor.x = spot.x;
      actor.y = spot.y;
      actor.lastSeenX = actor.lastSeenY = undefined;
      actor.awareOfPlayer = false;
    } else {
      // Tiny maps may have no legal destination. Despawn without death rewards.
      context.entities = context.entities.filter(e => e !== actor);
      actor.sprite?.destroy();
    }
  }
}

export function drawDog(scene: Phaser.Scene) {
  if (scene.textures.exists('undead-dog')) return;
  const art = [
    '          k  k  ',
    '         kdkbk  ',
    '         kbbbk  ',
    ' k      kbbgbkkk',
    ' kbkkkkkrkbbssbk',
    '  kbbbbbrrkkkdk ',
    '  kdsbsbsrk  k  ',
    '  kbsbsbsbk     ',
    '  kbkkkkkbk     ',
    ' ksk  kskbk     ',
    ' kbk   kskb k   ',
    ' kbk   kbkbk    ',
    ' kbbk  kbbkdk   ',
  ];
  const colors: Record<string, number> = { k: 0x201827, d: 0x554257, s: 0x99898a,
    b: 0xeee1bc, g: 0x48ffab, r: 0xc04e35 };
  const brush = scene.add.graphics();
  art.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel !== ' ') brush.fillStyle(colors[pixel]).fillRect(x, y + 2, 1, 1);
  }));
  brush.generateTexture('undead-dog', 16, 16);
  brush.destroy();
}
