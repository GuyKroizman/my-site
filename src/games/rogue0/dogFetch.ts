import { isBossFloor } from './progression.ts';
import type { Room } from './mapgen';
import type { GameContext } from './context';
import { bodyDistance } from './actorBodies.ts';

export function shouldFetch(context: GameContext) {
  if (!context.player) return false;
  const { healthPoints: hp, maxHealthPoints } = context.player;
  return !context.dogsFetchedHero && context.floor > 0 && !isBossFloor(context.floor) && hp > 0 && hp < maxHealthPoints / 10 &&
    !context.pendingFall && !context.pendingTrapArrows && !context.entities.some(e => e.moving);
}

type Point = { x: number; y: number };
type Cell = Point & { neighbors: Cell[]; distance: number; previous?: Cell };
type Frame = { hero: Point; dogs: Point[] };
const key = (p: Point) => `${p.x},${p.y}`;
const gap = (a: Point, b: Point) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const directions = [[1,0], [-1,0], [0,1], [0,-1], [1,1], [-1,1], [1,-1], [-1,-1]];

export const FETCH_RADIUS = 15;

// One spot per hound, in tile offsets from the body. Leave the scientist,
// equipment and staircase clear. Fill the inner pairs first on small maps.
export const LAB_PACK = [
  [-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1],
  [-2, 0], [2, 0], [-2, 1], [2, 1], [-3, 0], [3, 0],
] as const;

type Actor = GameContext['entities'][number];

export function scatterMonsters(context: GameContext, rounds: number,
  canFlee: (actor: Actor) => boolean, chooseStep: (actor: Actor) => Point | undefined) {
  const hero = context.player!;
  const tracks = context.entities.filter(actor =>
    actor.type === 'enemy' && actor.healthPoints > 0 && !actor.isDecoy && !actor.terrorImmune &&
    !actor.isDormantMimic && bodyDistance(hero, actor) <= FETCH_RADIUS && canFlee(actor))
    .map(actor => ({ actor, path: [{ x: actor.x!, y: actor.y! }] }));

  for (let i = 0; i < rounds; i++) {
    // Let the outside ranks vacate tiles before those behind them choose.
    tracks.sort((a, b) => bodyDistance(hero, b.actor) - bodyDistance(hero, a.actor));
    for (const { actor, path } of tracks) {
      const step = chooseStep(actor) ?? path[i];
      actor.x = step.x;
      actor.y = step.y;
      path.push(step);
    }
  }
  return tracks;
}

// One flood from the body gives every dog a verified route. The dungeon
// supplies the same terrain, footprint and step checks as pursuing monsters.
export function planFetch(origin: Point, stairs: Point, rooms: readonly Room[],
  visible: Set<string>, passable: (x: number, y: number) => boolean,
  canStep: (from: Point, to: Point) => boolean, canSpawn: (p: Point) => boolean) {
  const root: Cell = { ...origin, neighbors: [], distance: 0 };
  const cells = new Map<string, Cell>([[key(root), root]]);
  const blocked = new Set<string>();
  for (const cell of cells.values()) {
    for (const [dx, dy] of directions) {
      const p = { x: cell.x + dx, y: cell.y + dy };
      const id = key(p);
      if (blocked.has(id) || !canStep(cell, p)) continue;
      let next = cells.get(id);
      if (!next) {
        if (!passable(p.x, p.y)) { blocked.add(id); continue; }
        next = { ...p, previous: cell, neighbors: [], distance: cell.distance + 1 };
        cells.set(id, next);
      }
      cell.neighbors.push(next);
    }
  }

  const candidates = [...cells.values()].filter(p => p !== root && !visible.has(key(p)) && canSpawn(p));
  const starts: Cell[] = [];
  const used = new Set<Room>();
  for (const p of candidates) {
    const room = rooms.find(r => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h);
    if (!room || used.has(room)) continue;
    used.add(room);
    starts.push(p);
    if (starts.length === LAB_PACK.length) break;
  }
  // Single-room arenas and saves without room metadata use separated entrances.
  for (const spacing of [5, 2, 1]) {
    for (const p of candidates) {
      if (starts.length === LAB_PACK.length) break;
      if (starts.every(other => gap(other, p) >= spacing)) starts.push(p);
    }
  }
  if (!starts.length) return;

  // A sealed gate or occupied choke point can cut off the stair. Stop on
  // the reachable side instead of drawing the party through the obstruction.
  let end = cells.get(key(stairs)) ?? root;
  if (end === root) {
    for (const p of cells.values()) if (gap(p, stairs) < gap(end, stairs)) end = p;
  }
  const route: Cell[] = [];
  for (let p: Cell | undefined = end; p; p = p.previous) route.unshift(p);

  let pack = starts;
  const frames: Frame[] = [{ hero: root, dogs: pack }];
  // Closest first, so a queue can follow through a single open doorway
  // without two dogs claiming the same tile.
  function gather(hero: Cell, distance: (p: Cell) => number) {
    const occupied = new Set(pack);
    const next = [...pack];
    for (const i of pack.map((_, i) => i).sort((a,b) => distance(pack[a]) - distance(pack[b]))) {
      const dog = pack[i];
      const step = dog.neighbors.filter(p => p !== hero && !occupied.has(p) &&
        (dog === hero || distance(p) < distance(dog)))
        .sort((a,b) => distance(a) - distance(b))[0];
      if (!step) continue;
      occupied.delete(dog);
      occupied.add(step);
      next[i] = step;
    }
    const moved = next.some((p, i) => p !== pack[i]);
    pack = next;
    return moved;
  }
  while (gather(root, p => p.distance)) frames.push({ hero: root, dogs: pack });
  const gathered = frames.length - 1;
  for (const hero of route.slice(1)) {
    // Recompute only the small neighborhood containing the moving pack.
    const distances = new Map<Cell, number>([[hero, 0]]);
    for (const [cell, d] of distances) {
      for (const p of cell.neighbors) if (!distances.has(p)) distances.set(p, d + 1);
      if (pack.every(p => distances.has(p))) break;
    }
    gather(hero, p => distances.get(p) ?? Infinity);
    frames.push({ hero, dogs: pack });
  }
  return { frames, gathered };
}

export function clearReturnArea(context: GameContext, canPlace: (actor: GameContext['entities'][number], x: number, y: number) => boolean) {
  const hero = context.player!;
  const cells = context.currentLevel!.flatMap((row, y) =>
    row.flatMap((tile, x) => tile === 0 ? [{ x, y }] : []));
  cells.sort((a, b) => bodyDistance(hero, b) - bodyDistance(hero, a));
  for (const actor of context.entities) {
    if (actor.type !== 'enemy' || actor.isDecoy || actor.healthPoints <= 0 || bodyDistance(hero, actor) > FETCH_RADIUS) continue;
    const spot = cells.find(({x, y}) =>
      bodyDistance(hero, { x, y, footprint: actor.footprint }) > FETCH_RADIUS && canPlace(actor, x, y));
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
  // A cool rim keeps the black silhouette readable on dark stone.
  // Exposed ribs, torn muzzle and a hot red eye in the side profile.
  const art = [
    '         s   s  ',
    '         sk sk  ',
    '       s skskk  ',
    '      skskkkks  ',
    's  ssskkkdkekk  ',
    'ksdkkkdkkkrEeksk',
    ' kkkdsbsbkkdkrbk',
    '  kdkbkbkrkkbrrk',
    '  kkkbkbkrdk kbr',
    '  kdkrrkkkr  r r',
    ' skkk   kdk    r',
    ' kkkk   kkk     ',
    ' dk k   dk k    ',
    'sk  rk  kr rk   ',
    'krr kkb krrkbr  ',
    '                ',
  ];
  const colors: Record<string, number> = {
    k: 0x090810, d: 0x302939, s: 0x827d93, b: 0xe4d5ba,
    r: 0xb4142b, e: 0xff081c, E: 0xff9882,
  };
  const brush = scene.add.graphics();
  // Keep the paws planted as the shoulders and muzzle settle one pixel.
  const low = ['                ', ...art.slice(0, 10)];
  const poses = [
    art,
    [...low, ...art.slice(11)],
    [...low, ' kkkk   kkk     ', ' dk k   kd k    ', 'sk  rk kr   k   ', 'krr   brr   kbr '],
    [...art.slice(0, 11), '  kkk   kkk     ', '  dk k  dk k    ', '  kr kb kr kb   ', '  krr   krr     '],
    [...low, ' kkkk   kkk     ', ' k dk   k dk    ', 'kr  dk kr  dk   ', 'kbr  rrkbr  rr  '],
    [...art.slice(0, 11), ' kkk    kkk     ', ' k dk   k dk    ', ' kr k   kr k    ', '   kbr    kbr   '],
  ];
  poses.forEach((rows, i) => {
    brush.clear();
    rows.forEach((row, y) => [...row].forEach((pixel, x) => {
      if (pixel !== ' ') brush.fillStyle(colors[pixel]).fillRect(x, y, 1, 1);
    }));
    brush.generateTexture(i ? `undead-dog-${i}` : 'undead-dog', 16, 16);
  });
  brush.destroy();
}

// Both dungeon turns and the rescue move sprites by tween. Sample after
// tweens so the gait follows actual travel even while turns are suspended.
export function animateDog(sprite: Phaser.GameObjects.Sprite, offset = 0) {
  const events = sprite.scene.events;
  let { x, y } = sprite;
  let distance = 0;
  const update = (time: number) => {
    const step = Math.hypot(sprite.x - x, sprite.y - y);
    x = sprite.x;
    y = sprite.y;
    distance += step;
    const pose = step ? 2 + Math.floor(distance / 8) % 4 : Number((time + offset) % 1800 < 800);
    const key = pose ? `undead-dog-${pose}` : 'undead-dog';
    if (sprite.texture.key !== key) sprite.setTexture(key);
  };
  events.on('postupdate', update);
  sprite.once('destroy', () => events.off('postupdate', update));
}
