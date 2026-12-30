import type { FeaturePlacement, TrapKind } from './tiles';
import type { Terrain } from './terrain';
import { bossArenaLayout } from './bossArenas.ts';

export const CELL_EXIT = { x: 7, y: 6 } as const;
export const MAP_WIDTH = 80;
export const MAP_HEIGHT = 50;
export const INTRO_FLOOR_WIDTH = 50;
export const INTRO_FLOOR_HEIGHT = 40;
// Non-boss floors after the introduction roll a footprint between the
// introductory floor's 2,000 tiles and the standard 4,000.
export const NON_BOSS_FLOOR_MIN_TILES = 2000;
export const NON_BOSS_FLOOR_MAX_TILES = MAP_WIDTH * MAP_HEIGHT;
// Shortest side a rolled floor may take: the big chasm chamber (up to 18
// tall, starting at row 12) and the chasm room must still fit inside it.
const NON_BOSS_FLOOR_MIN_HEIGHT = 33;

// Secret gem rooms appear once per five-floor band (floors 5, 10, 15, 20, 25),
// not on every floor. Keep this deterministic so tests and run pacing stay
// predictable.
export function floorHasSecretRoom(floor: number): boolean {
  return floor > 0 && floor % 5 === 0;
}

// Boss floors are one arena hall, not a network of rooms, and every boss floor
// builds its own hall (see bossArenas.ts). Mirrors progression.isBossFloor so
// map generation stays free of gameplay imports.
export function floorIsBossArena(floor: number): boolean {
  return Number.isInteger(floor) && floor > 0 && floor % 5 === 0;
}

// Footprint of one floor. The introduction keeps its fixed smaller size and
// boss floors keep the standard one their halls are laid out for; every
// other floor rolls its own: a target area between the two, with proportions
// varied slightly around the standard shape. Rounding and the width/height
// caps can push the product just outside the promised range, so the width
// is nudged back until the footprint is within 2,000-4,000 tiles again.
export function floorDimensions(floor: number): { width: number; height: number } {
  if (floor === 0) return { width: 15, height: 15 };
  if (floor === 1) return { width: INTRO_FLOOR_WIDTH, height: INTRO_FLOOR_HEIGHT };
  if (floorIsBossArena(floor)) return { width: MAP_WIDTH, height: MAP_HEIGHT };

  const targetTiles = NON_BOSS_FLOOR_MIN_TILES
    + Math.random() * (NON_BOSS_FLOOR_MAX_TILES - NON_BOSS_FLOOR_MIN_TILES);
  const aspect = (MAP_WIDTH / MAP_HEIGHT) * (0.85 + Math.random() * 0.325);
  let width = Math.min(MAP_WIDTH, Math.max(1, Math.round(Math.sqrt(targetTiles * aspect))));
  const height = Math.min(
    MAP_HEIGHT,
    Math.max(NON_BOSS_FLOOR_MIN_HEIGHT, Math.round(targetTiles / width))
  );
  while (width * height < NON_BOSS_FLOOR_MIN_TILES) width++;
  while (width * height > NON_BOSS_FLOOR_MAX_TILES) width--;
  return { width, height };
}

// Floor 5 is the run's trap gauntlet: its pillar hall keeps the usual hidden
// pair and adds a fixed field of visible plates — five fire, five teleport and
// thirty arrow traps. The extra arrow plates are handled separately below. Summon
// stays out of every boss floor's hidden pool, so no plate adds a monster to
// the Writhing Maw fight.
export const TRAP_HEAVY_FLOOR = 5;

export type VisibleTrapQuota = { kind: TrapKind; count: number };

// Visible traps placed on floors other than the usual hidden pair/arrow plate.
// Empty everywhere except the floor-5 gauntlet.
export function floorVisibleTrapQuota(floor: number): VisibleTrapQuota[] {
  if (floor !== TRAP_HEAVY_FLOOR) return [];
  return [
    { kind: 'fire', count: 5 },
    { kind: 'teleport', count: 5 },
    { kind: 'arrow', count: 30 }
  ];
}

export function floorArrowPlateCount(floor: number): number {
  if (floor === 0) return 0;
  return floor === TRAP_HEAVY_FLOOR ? 2 : 1;
}

// --- Chasm room pacing ------------------------------------------------------
//
// A chasm room is a small chamber whose interior is a walkable band around a
// two-tile moat, with a treasure island in the middle. The island has no land
// route to the band, so the floor that owns a chasm room also carries a
// guaranteed Potion of Levitation (see scene0): the room is the dungeon's
// chasm lesson.
//
// A run gives its chasm room to exactly one of the early floors, rolled at
// random when the run starts and carried in the run save so every later floor
// agrees with the ones already built. Shallower floors never have one; deeper
// floors only roll it rarely, and levitation joins the ordinary loot table
// past CHASM_ROOM_TEACHING_FLOORS regardless of whether a room spawned.
export const CHASM_ROOM_TEACHING_FLOORS = 8;
export const DEEP_CHASM_ROOM_CHANCE = 0.05;

// Floors that may own the run's chasm room. Floor 5 is the first boss arena, so
// it is not a candidate; the roll is otherwise uniform.
export const CHASM_ROOM_FLOORS: readonly number[] = [1, 2, 3, 4, 6, 7];

// The floor a fresh run gives its chasm room to. Rolled once and stored in the
// run save (see scene0 / runPersistence).
export function pickChasmRoomFloor(): number {
  return CHASM_ROOM_FLOORS[Math.floor(Math.random() * CHASM_ROOM_FLOORS.length)];
}

// A saved run may only name one of the candidate floors as its chasm floor.
export function isChasmRoomFloor(floor: unknown): boolean {
  return typeof floor === 'number' && CHASM_ROOM_FLOORS.includes(floor);
}

// Floors whose chasm room is guaranteed rather than rolled: only the run's own
// chasm floor. Boss floors are one arena hall, so they never carry one.
export function floorHasChasmRoom(floor: number, chasmRoomFloor: number): boolean {
  return Number.isInteger(floor) && !floorIsBossArena(floor) &&
    floor === chasmRoomFloor;
}

// Probability that a floor generates a chasm room, given the floor this run
// gave the room to: certain on that floor, 5% on every deeper floor, never on
// a shallower floor and never in a boss arena.
export function chasmRoomChance(floor: number, chasmRoomFloor: number): number {
  if (!Number.isInteger(floor) || floor <= 0 || floorIsBossArena(floor)) return 0;
  if (!isChasmRoomFloor(chasmRoomFloor)) return 0;
  if (floor < chasmRoomFloor) return 0;
  return floor === chasmRoomFloor ? 1 : DEEP_CHASM_ROOM_CHANCE;
}

export function floorWantsChasmRoom(floor: number, chasmRoomFloor: number): boolean {
  const chance = chasmRoomChance(floor, chasmRoomFloor);
  if (chance <= 0) return false;
  if (chance >= 1) return true;
  return Math.random() < chance;
}

// Levitation is a puzzle key while the chasm room teaches it: floors before 8
// hand it out only through that floor's chasm room. Once those floors are
// behind the hero it can also be found as ordinary loot on any deeper floor.
export function floorRollsLevitationLoot(floor: number): boolean {
  return Number.isFinite(floor) && floor >= CHASM_ROOM_TEACHING_FLOORS;
}

// The hall comes from the floor's own layout, clamped to the space inside the
// rock border and centred there. On the standard map every layout fits whole,
// so the Writhing Maw keeps the map centre and the hidden branch keeps its room
// above the north wall.
export function bossArenaRoom(width: number, height: number, floor = 5): Room {
  const layout = bossArenaLayout(floor);
  const spanW = width - 8;
  const spanH = height - 14;
  const w = Math.max(8, Math.min(layout.width, spanW));
  const h = Math.max(8, Math.min(layout.height, spanH));
  const x = 4 + Math.floor((spanW - w) / 2);
  const centredY = 12 + Math.floor((spanH - h) / 2);
  // The Wand Factory hall sits ten tiles further south than the centred
  // halls, leaving room above it for the 23-tile north corridor, the gate
  // row and the stairs chamber behind the gate. Smaller test maps clamp the
  // shift so the hall never leaves the map; on the standard map the clamp
  // still leaves two rock rows south of the hall.
  const y = floor === 10
    ? Math.min(centredY + 10, Math.max(centredY, height - h - 2))
    : centredY;
  return { x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) };
}

export type FactoryPoint = { x: number; y: number };

export type FactoryGeometry = {
  corridor: { x0: number; x1: number; y0: number; y1: number };
  gateTiles: FactoryPoint[];
  gateGlyph: FactoryPoint;
  glyphApproach: FactoryPoint[];
  stairsChamber: { x: number; y: number; w: number; h: number };
  stairs: FactoryPoint;
  statue: FactoryPoint;
  statueGlyph: FactoryPoint;
  distillerTray: FactoryPoint;
  crateTiles: FactoryPoint[];
};

// The Wand Factory's north extension, derived from its hall: a 5-wide
// corridor running 23 tiles north from the hall's top edge, the gate row at
// its end, a 5x6 stairs chamber beyond the gate, and a one-tile glyph
// alcove east of the gate row. The stairs sit five tiles north of the gate
// row (near the chamber's far end), clear of the tall gate artwork, which
// reaches three tiles north of its row and used to hide them. Dwij's statue
// stands in the hall's south-west with his glyph to its east; the
// distiller's tray sits just south of the distiller and the assembler's
// crate holds the gift wands.
export function factoryGeometry(room: Room): FactoryGeometry {
  const gateY = room.y - 24;
  const corridorX0 = room.cx - 2;
  return {
    corridor: { x0: corridorX0, x1: room.cx + 2, y0: room.y - 23, y1: room.y - 1 },
    gateTiles: [0, 1, 2, 3, 4].map((dx) => ({ x: corridorX0 + dx, y: gateY })),
    gateGlyph: { x: room.cx + 3, y: gateY },
    glyphApproach: [
      { x: room.cx + 3, y: gateY + 1 },
      { x: room.cx + 3, y: gateY + 2 }
    ],
    stairsChamber: { x: corridorX0, y: gateY - 6, w: 5, h: 6 },
    stairs: { x: room.cx, y: gateY - 5 },
    statue: { x: room.x + 3, y: room.y + 14 },
    statueGlyph: { x: room.x + 4, y: room.y + 14 },
    distillerTray: { x: room.x + 3, y: room.y + 5 },
    crateTiles: [
      { x: room.x + 8, y: room.y + 4 },
      { x: room.x + 9, y: room.y + 4 }
    ]
  };
}

// Hall-local wall test of the floor's layout, clipped to the hall rectangle.
export function isBossArenaWall(
  room: Room,
  floor: number,
  x: number,
  y: number
): boolean {
  const lx = x - room.x;
  const ly = y - room.y;
  if (lx < 0 || ly < 0 || lx >= room.w || ly >= room.h) return false;
  return bossArenaLayout(floor).solid(lx, ly, room.w, room.h);
}

// The solid tiles a floor's layout places inside its hall: pillars, chamfers
// and corner masses alike.
export function bossArenaWallTiles(
  room: Room,
  floor: number
): Array<{ x: number; y: number }> {
  const walls: Array<{ x: number; y: number }> = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (isBossArenaWall(room, floor, x, y)) walls.push({ x, y });
    }
  }
  return walls;
}

// The Writhing Maw's body may stand nowhere else, so the entrance and the exit
// both stay out of its 3x3 square.
function arenaGuarded(room: Room, x: number, y: number): boolean {
  return Math.abs(x - room.cx) <= 1 && Math.abs(y - room.cy) <= 1;
}

// The hero arrives at the south edge, on the hall's axis where the layout
// leaves that tile open. Layouts that put a pillar on the axis fall back to the
// nearest open tile in the southern half.
export function bossArenaSpawn(
  map: number[][],
  room: Room
): { x: number; y: number } {
  const open = (x: number, y: number) =>
    map[y]?.[x] === 0 && !arenaGuarded(room, x, y);

  const preferred = { x: room.cx, y: room.y + room.h - 3 };
  if (open(preferred.x, preferred.y)) return preferred;

  let best: { x: number; y: number; d: number } | undefined;
  for (let y = room.y + Math.floor(room.h / 2); y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (!open(x, y)) continue;
      const d = Math.abs(x - preferred.x) + Math.abs(y - preferred.y);
      if (!best || d < best.d || (d === best.d && y > best.y)) {
        best = { x, y, d };
      }
    }
  }
  return best ? { x: best.x, y: best.y } : preferred;
}

// The sealed stairs sit at the open hall tile farthest from the entrance,
// preferring the eastern half by Manhattan distance. That keeps the exit clear
// of the concealed branch, which always hangs above the hall's north-west
// corner tile, and of the Writhing Maw's square.
export function bossArenaStairs(
  map: number[][],
  room: Room,
  spawn: { x: number; y: number }
): { x: number; y: number } {
  const dist = new Map<string, number>([[`${spawn.x},${spawn.y}`, 0]]);
  const queue: Array<{ x: number; y: number }> = [spawn];
  let best: { x: number; y: number; d: number } | undefined;

  while (queue.length) {
    const { x, y } = queue.shift()!;
    const d = dist.get(`${x},${y}`)!;
    if (d > 0 && x >= room.cx && !arenaGuarded(room, x, y)) {
      if (
        !best ||
        d > best.d ||
        (d === best.d && (y < best.y || (y === best.y && x > best.x)))
      ) {
        best = { x, y, d };
      }
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (
        nx < room.x ||
        ny < room.y ||
        nx >= room.x + room.w ||
        ny >= room.y + room.h
      ) {
        continue;
      }
      if (map[ny][nx] !== 0) continue;
      const key = `${nx},${ny}`;
      if (dist.has(key)) continue;
      dist.set(key, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }

  return best ? { x: best.x, y: best.y } : spawn;
}

// Terrain biome of a floor. Most floors mix small patches, but roughly half
// of them are dominated by one terrain type so descending can land the player
// in an overgrown or flooded level instead of a uniform stone hall.
export type FloorTerrainTheme = 'neutral' | 'overgrown' | 'flooded';

export function floorTerrainTheme(floor: number): FloorTerrainTheme {
  // Floor 1 stays a plain stone introduction; the first descent already
  // varies. Roll once per generated floor, independent of room layout.
  if (floor <= 1) return 'neutral';
  const roll = Math.random();
  if (roll < 0.3) return 'overgrown';
  if (roll < 0.55) return 'flooded';
  return 'neutral';
}

export type Room = {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
};

// A chasm room: the room, its moat and the unreachable treasure island.
// scene0 turns `reward` into the floor's authored treasure chest and reserves
// the whole room from random content. The guaranteed Potion of Levitation is
// no longer tied to `approach`: it spawns at a random walkable floor tile.
export type ChasmRoom = {
  room: Room;
  // Moat tiles; also emitted as `chasm` feature placements.
  chasm: Array<{ x: number; y: number }>;
  // Island floor: no cardinal land route to the band around the moat.
  island: Array<{ x: number; y: number }>;
  // Island centre, where the treasure chest waits.
  reward: { x: number; y: number };
  // Walkable band tile beside the moat nearest the island. Kept as a map
  // landmark; the levitation potion itself now spawns on a random floor tile.
  approach: { x: number; y: number };
};

export type GeneratedMap = {
  map: number[][];
  rooms: Room[];
  features: FeaturePlacement[];
  secretRoom?: Room;
  chasmRoom?: ChasmRoom;
  // Where the hero arrives when the layout dictates it (the boss arena's south
  // edge, on the axis where that tile is open). Ordinary floors derive the
  // arrival tile from rooms[0].
  spawn?: { x: number; y: number };
  // Middle of the boss arena, where the Writhing Maw waits asleep.
  bossArena?: { x: number; y: number };
  // The arena's farthest open tile from the entrance, in its eastern half.
  // Ordinary floors derive the exit from the arrival tile instead; the arena
  // states it so the stairs cannot land in the stub of the hidden branch above
  // the north wall.
  stairs?: { x: number; y: number };
};

function carve(map: number[][], room: Room): void {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      map[y][x] = 0;
    }
  }
}

function clampInt(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// Builds the tile sequence of an L-shaped corridor between two points.
// `horizontalFirst` controls which arm runs first; the order matches the
// order the tiles are carved.
function carveLPath(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  horizontalFirst: boolean
): Array<[number, number]> {
  const path: Array<[number, number]> = [];
  let x = ax;
  let y = ay;

  const carveTo = (tx: number, ty: number) => {
    while (x !== tx) {
      path.push([x, y]);
      x += Math.sign(tx - x);
    }
    while (y !== ty) {
      path.push([x, y]);
      y += Math.sign(ty - y);
    }
  };

  if (horizontalFirst) {
    carveTo(bx, ay);
    carveTo(bx, by);
  } else {
    carveTo(ax, by);
    carveTo(bx, by);
  }

  path.push([bx, by]);
  return path;
}

function connect(map: number[][], a: Room, b: Room, doorways: Set<string>): void {
  const horizontalFirst = Math.random() < 0.5;
  const path = carveLPath(a.cx, a.cy, b.cx, b.cy, horizontalFirst);
  for (const [x, y] of path) map[y][x] = 0;

  const exitA = exitDoorwayFromPath(a, path);
  const enterB = enterDoorwayFromPath(b, path);
  if (exitA) doorways.add(`${exitA.x},${exitA.y}`);
  if (enterB) doorways.add(`${enterB.x},${enterB.y}`);
}

function insideRoom(room: Room, x: number, y: number): boolean {
  return x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
}

// A door only makes sense in a 1-tile-wide straight passage. Junctions, L-bend
// corners and 2-wide corridors have extra floor neighbours, so a single door
// there would leave an open lane beside it.
function isStraightDoorway(map: number[][], x: number, y: number): boolean {
  const left = map[y]?.[x - 1] === 0;
  const right = map[y]?.[x + 1] === 0;
  const up = map[y - 1]?.[x] === 0;
  const down = map[y + 1]?.[x] === 0;
  return (left && right && !up && !down) || (up && down && !left && !right);
}

// The first corridor tile outside `room` after a carved path leaves it;
// the wall opening where the corridor exits the room.
function exitDoorwayFromPath(room: Room, path: Array<[number, number]>): { x: number; y: number } | null {
  for (const [x, y] of path) {
    if (!insideRoom(room, x, y)) return { x, y };
  }
  return null;
}

// The last corridor tile outside `room` before a carved path enters it;
// the wall opening where the corridor enters the room.
function enterDoorwayFromPath(room: Room, path: Array<[number, number]>): { x: number; y: number } | null {
  let lastOutside: { x: number; y: number } | null = null;
  for (const [x, y] of path) {
    if (insideRoom(room, x, y)) return lastOutside;
    lastOutside = { x, y };
  }
  return null;
}

function roomOverlaps(a: Room, b: Room): boolean {
  return (
    a.x < b.x + b.w + 1 &&
    a.x + a.w + 1 > b.x &&
    a.y < b.y + b.h + 1 &&
    a.y + a.h + 1 > b.y
  );
}

// --- Organic chasm shape generation -----------------------------------------

// Deterministic value noise (and fBm) so chasm outlines are organic but
// stable for a given floor seed.
function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  const ux = smoothstep(fx);
  const uy = smoothstep(fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let total = 0;
  for (let octave = 0; octave < 3; octave++) {
    value += amplitude * valueNoise(x * frequency, y * frequency, seed + octave * 101);
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return value / total;
}

// Carves an organic chasm into the interior of a room. The border stays a
// walkable ring; value noise plus a radial bias splits the interior into chasm
// and floor, then any floor pocket sealed off from the ring is sunk so the
// room never gains an unreachable island.
function growOrganicChasm(room: Room, seed: number): Set<string> {
  const margin = 2;
  const x0 = room.x + margin;
  const y0 = room.y + margin;
  const x1 = room.x + room.w - margin;
  const y1 = room.y + room.h - margin;

  const chasm = new Set<string>();
  const cx = room.cx;
  const cy = room.cy;
  const rx = Math.max(1, (x1 - x0) / 2);
  const ry = Math.max(1, (y1 - y0) / 2);

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const n = fbm(x * 0.16, y * 0.16, seed);
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const radial = Math.max(0, 1 - (dx * dx + dy * dy));
      // Noise shapes the boundary; the radial core guarantees the chasm is
      // always a substantial central mass rather than a stray speck.
      const value = n * 0.55 + radial * 0.45;
      if (value > 0.5 || radial > 0.6) chasm.add(`${x},${y}`);
    }
  }

  if (chasm.size === 0) return chasm;

  // Keep only the largest chasm mass so the feature reads as one big hole
  // rather than a scatter of disconnected pits.
  const unvisited = new Set(chasm);
  let largest: string[] = [];
  while (unvisited.size > 0) {
    const first = unvisited.values().next().value as string;
    const queue = [first];
    unvisited.delete(first);
    const comp: string[] = [];
    for (let i = 0; i < queue.length; i++) {
      comp.push(queue[i]);
      const [x, y] = queue[i].split(",").map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const k = `${x + dx},${y + dy}`;
        if (unvisited.has(k)) {
          unvisited.delete(k);
          queue.push(k);
        }
      }
    }
    if (comp.length > largest.length) largest = comp;
  }
  chasm.clear();
  for (const k of largest) chasm.add(k);

  // Flood from every ring tile to find interior floor that stays reachable.
  const reachable = new Set<string>();
  const queue: Array<[number, number]> = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (x < x0 || x >= x1 || y < y0 || y >= y1) {
        const k = `${x},${y}`;
        if (reachable.has(k)) continue;
        reachable.add(k);
        queue.push([x, y]);
      }
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < room.x || ny < room.y || nx >= room.x + room.w || ny >= room.y + room.h) continue;
      const k = `${nx},${ny}`;
      if (chasm.has(k) || reachable.has(k)) continue;
      reachable.add(k);
      queue.push([nx, ny]);
    }
  }
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const k = `${x},${y}`;
      if (!chasm.has(k) && !reachable.has(k)) chasm.add(k);
    }
  }

  return chasm;
}

// --- Chasm room chamber -----------------------------------------------------
//
// Carves a room whose interior is a two-tile walkable band (the room border and
// the ring inside it) around a two-tile moat, with a solid floor island in the
// middle. Corridors can enter anywhere on the band (it stays a loop), but the
// island is only reachable by levitation or flight: there is no land route
// around the moat.
const CHASM_ROOM_MIN_SIZE = 11; // 11x11 gives a 3x3 island
const CHASM_ROOM_MAX_SIZE = 15;
const CHASM_ROOM_MOAT = 2;

function carveChasmRoom(map: number[][], room: Room): {
  chasm: Array<{ x: number; y: number }>;
  island: Array<{ x: number; y: number }>;
} {
  carve(map, room);
  // Two walkable bands (the room border and the ring inside it), then the
  // moat, then the island.
  const inset = CHASM_ROOM_MOAT + 2;
  const islandRect = {
    x: room.x + inset,
    y: room.y + inset,
    w: room.w - inset * 2,
    h: room.h - inset * 2
  };
  const chasm: Array<{ x: number; y: number }> = [];
  const island: Array<{ x: number; y: number }> = [];

  for (let y = room.y + 1; y < room.y + room.h - 1; y++) {
    for (let x = room.x + 1; x < room.x + room.w - 1; x++) {
      if (x >= islandRect.x && x < islandRect.x + islandRect.w &&
          y >= islandRect.y && y < islandRect.y + islandRect.h) {
        island.push({ x, y });
        continue;
      }
      // The outer ring stays walkable so a corridor can enter from any side.
      if (x === room.x + 1 || x === room.x + room.w - 2 ||
          y === room.y + 1 || y === room.y + room.h - 2) continue;
      chasm.push({ x, y });
    }
  }

  return { chasm, island };
}

// --- Chasm-aware room connection --------------------------------------------

// Shortest carved path between two points that routes around `forbidden` tiles
// (the chasm interior). Walls are fair game: they become corridor.
function bfsConnectPath(
  map: number[][],
  forbidden: Set<string>,
  sx: number,
  sy: number,
  tx: number,
  ty: number
): Array<[number, number]> | null {
  const h = map.length;
  const w = map[0].length;
  const startKey = `${sx},${sy}`;
  const targetKey = `${tx},${ty}`;
  if (forbidden.has(startKey) || forbidden.has(targetKey)) return null;

  const prev = new Map<string, string>([[startKey, ""]]);
  const queue: Array<[number, number]> = [[sx, sy]];

  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const k = `${nx},${ny}`;
      if (forbidden.has(k) || prev.has(k)) continue;
      prev.set(k, `${x},${y}`);
      queue.push([nx, ny]);
    }
  }

  if (!prev.has(targetKey)) return null;
  const path: Array<[number, number]> = [];
  let cur = targetKey;
  while (cur !== startKey) {
    const [x, y] = cur.split(",").map(Number);
    path.push([x, y]);
    cur = prev.get(cur)!;
  }
  path.reverse();
  return path;
}

// Connects every anchor into one network. Corridors are shortest paths that
// avoid `forbidden`, so rooms can surround the chasm chamber freely.
function connectRoomsSpanning(
  map: number[][],
  anchors: Array<{ x: number; y: number }>,
  forbidden: Set<string>,
  anchorRooms: Array<Room | undefined>,
  doorways: Set<string>
): void {
  if (anchors.length < 2) return;
  const connected = new Set<number>([0]);

  const roomFor = (i: number): Room | undefined => anchorRooms[i];

  while (connected.size < anchors.length) {
    let best: { ci: number; ui: number; d: number } | null = null;
    for (const ci of connected) {
      for (let ui = 0; ui < anchors.length; ui++) {
        if (connected.has(ui)) continue;
        const d =
          Math.abs(anchors[ci].x - anchors[ui].x) +
          Math.abs(anchors[ci].y - anchors[ui].y);
        if (!best || d < best.d) best = { ci, ui, d };
      }
    }
    if (!best) break;

    const path = bfsConnectPath(
      map,
      forbidden,
      anchors[best.ci].x,
      anchors[best.ci].y,
      anchors[best.ui].x,
      anchors[best.ui].y
    );
    if (path) {
      for (const [x, y] of path) map[y][x] = 0;

      const startRoom = roomFor(best.ci);
      const endRoom = roomFor(best.ui);
      if (startRoom) {
        const doorway = exitDoorwayFromPath(startRoom, path);
        if (doorway) doorways.add(`${doorway.x},${doorway.y}`);
      }
      if (endRoom) {
        const doorway = enterDoorwayFromPath(endRoom, path);
        if (doorway) doorways.add(`${doorway.x},${doorway.y}`);
      }
    }
    connected.add(best.ui);
  }
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isRoomInterior(rooms: Room[], x: number, y: number): boolean {
  return rooms.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

// Grows a small, contiguous blob of room-interior floor tiles for grass and
// water. The seed tile is added to `used` so features never overlap. `allow`
// confines the blob (floor 10 keeps its north half free of grass).
function growPatch(
  map: number[][],
  rooms: Room[],
  start: { x: number; y: number },
  size: number,
  used: Set<string>,
  allow?: (x: number, y: number) => boolean
): Array<{ x: number; y: number }> {
  const patch: Array<{ x: number; y: number }> = [start];
  used.add(`${start.x},${start.y}`);
  let frontier: Array<{ x: number; y: number }> = [start];

  while (patch.length < size && frontier.length > 0) {
    const next: Array<{ x: number; y: number }> = [];

    for (const tile of shuffle(frontier)) {
      const dirs = shuffle<[number, number]>([
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]);

      for (const [dx, dy] of dirs) {
        const nx = tile.x + dx;
        const ny = tile.y + dy;
        if (nx < 0 || ny < 0 || nx >= map[0].length || ny >= map.length) continue;
        if (map[ny][nx] !== 0) continue;
        if (!isRoomInterior(rooms, nx, ny)) continue;
        if (allow && !allow(nx, ny)) continue;

        const k = `${nx},${ny}`;
        if (used.has(k)) continue;

        used.add(k);
        const cell = { x: nx, y: ny };
        patch.push(cell);
        next.push(cell);
        if (patch.length >= size) break;
      }

      if (patch.length >= size) break;
    }

    frontier = next;
  }

  return patch;
}

// Fills room interiors with one terrain type by growing several overlapping
// patches per room. `coverage` is the fraction of each room's free floor the
// theme should claim, which is what turns a level into a real biome instead of
// a handful of decorative tufts.
function growTerrainCover(
  map: number[][],
  rooms: Room[],
  used: Set<string>,
  coverage: number,
  maxPatchSize: number,
  allow?: (x: number, y: number) => boolean
): Array<{ x: number; y: number }> {
  const covered: Array<{ x: number; y: number }> = [];

  for (const room of rooms) {
    const free: Array<{ x: number; y: number }> = [];
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (map[y][x] === 0 && !used.has(`${x},${y}`) && (!allow || allow(x, y))) free.push({ x, y });
      }
    }
    if (free.length < 3) continue;

    const target = Math.max(2, Math.round(free.length * coverage));
    let placed = 0;
    for (let attempt = 0; attempt < 80 && placed < target; attempt++) {
      const remaining = free.filter((t) => !used.has(`${t.x},${t.y}`));
      if (remaining.length === 0) break;
      const seed = remaining[Math.floor(Math.random() * remaining.length)];
      const size = Math.min(
        target - placed,
        4 + Math.floor(Math.random() * maxPatchSize)
      );
      const patch = growPatch(map, rooms, seed, size, used, allow);
      placed += patch.length;
      covered.push(...patch);
    }
  }

  return covered;
}

// Returns true when every walkable floor tile (map === 0) not listed in
// `blocked` is reachable from any other via cardinal steps. Chasms are the
// only permanently blocking feature for this check: doors can be opened, and
// grass/water/traps do not block ground travel. `ignore` holds deliberately
// isolated floor, such as a chasm room's treasure island.
function isFloorConnected(map: number[][], blocked: Set<string>,
  ignore: Set<string> = new Set()): boolean {
  const h = map.length;
  const w = map[0].length;
  let sx = -1;
  let sy = -1;
  for (let y = 0; y < h && sx < 0; y++) {
    for (let x = 0; x < w; x++) {
      if (map[y][x] !== 0 || blocked.has(`${x},${y}`) || ignore.has(`${x},${y}`)) continue;
      sx = x;
      sy = y;
      break;
    }
  }
  if (sx < 0) return true;

  const visited = new Set<string>([`${sx},${sy}`]);
  const queue: Array<[number, number]> = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (map[ny][nx] !== 0) continue;
      const key = `${nx},${ny}`;
      if (blocked.has(key) || ignore.has(key) || visited.has(key)) continue;
      visited.add(key);
      queue.push([nx, ny]);
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (map[y][x] !== 0 || blocked.has(`${x},${y}`)) continue;
      if (ignore.has(`${x},${y}`) || visited.has(`${x},${y}`)) continue;
      return false;
    }
  }
  return true;
}

// Grows an irregular chasm patch inside rooms. Growth is a random walk over
// fresh room-interior floor, so patches take different sizes and organic
// shapes instead of a fixed single tile. Reserved tiles (room centres and the
// future secret-corridor approach) are never consumed.
function growChasmPatch(
  map: number[][],
  rooms: Room[],
  reserved: Set<string>,
  start: { x: number; y: number },
  size: number,
  used: Set<string>
): Array<{ x: number; y: number }> {
  const patch: Array<{ x: number; y: number }> = [start];
  used.add(`${start.x},${start.y}`);
  const tips: Array<{ x: number; y: number }> = [start];

  let guard = 0;
  while (patch.length < size && tips.length > 0 && guard++ < size * 8) {
    const tip = tips[Math.floor(Math.random() * tips.length)];
    const dirs = shuffle<[number, number]>([
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ]);

    let grew = false;
    for (const [dx, dy] of dirs) {
      const nx = tip.x + dx;
      const ny = tip.y + dy;
      if (nx < 0 || ny < 0 || nx >= map[0].length || ny >= map.length) continue;
      if (map[ny][nx] !== 0) continue;
      if (!isRoomInterior(rooms, nx, ny)) continue;
      const key = `${nx},${ny}`;
      if (used.has(key) || reserved.has(key)) continue;

      used.add(key);
      const cell = { x: nx, y: ny };
      patch.push(cell);
      tips.push(cell);
      grew = true;
      break;
    }

    if (!grew) {
      const idx = tips.indexOf(tip);
      if (idx >= 0) tips.splice(idx, 1);
    }
  }

  return patch;
}

// Carves an organic room with a floor-area budget rather than a fixed noise
// threshold (which used to leave only ~42% of the rectangle walkable). Grow
// from the corridor anchor, favouring the same noise/radial score as before.
// The outline stays irregular, but at least 80% of the bounds becomes one
// connected floor mass. Later decoration may still add up to three pillars.
export function carveOrganicRoom(map: number[][], room: Room, seed: number): void {
  const x0 = room.x;
  const y0 = room.y;
  const x1 = room.x + room.w;
  const y1 = room.y + room.h;
  const cx = room.cx;
  const cy = room.cy;
  const rx = Math.max(1, (x1 - x0) / 2);
  const ry = Math.max(1, (y1 - y0) / 2);

  const targetArea = Math.ceil(room.w * room.h * 0.8);
  const seen = new Set<string>([`${cx},${cy}`]);
  const frontier: Array<{ x: number; y: number; score: number }> = [];
  const addNeighbours = (x: number, y: number): void => {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1) continue;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const n = fbm(nx * 0.16, ny * 0.16, seed);
      const rxDistance = (nx - cx) / rx;
      const ryDistance = (ny - cy) / ry;
      const radial = Math.max(0, 1 - (rxDistance * rxDistance + ryDistance * ryDistance));
      frontier.push({ x: nx, y: ny, score: n * 0.55 + radial * 0.45 });
    }
  };

  map[cy][cx] = 0;
  addNeighbours(cx, cy);
  for (let area = 1; area < targetArea && frontier.length > 0; area++) {
    let best = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].score > frontier[best].score) best = i;
    }
    const [{ x, y }] = frontier.splice(best, 1);
    map[y][x] = 0;
    addNeighbours(x, y);
  }
}

// True when every floor tile inside a room is one connected 4-neighbour mass.
// Used to reject pillar placements that would split the room in two.
function isRoomFloorConnected(map: number[][], room: Room): boolean {
  const x0 = room.x;
  const y0 = room.y;
  const x1 = room.x + room.w;
  const y1 = room.y + room.h;

  let sx = -1;
  let sy = -1;
  let total = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (map[y][x] === 0) {
        total++;
        if (sx < 0) {
          sx = x;
          sy = y;
        }
      }
    }
  }
  if (sx < 0) return true;

  const visited = new Set<string>([`${sx},${sy}`]);
  const queue: Array<[number, number]> = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1) continue;
      if (map[ny][nx] !== 0) continue;
      const k = `${nx},${ny}`;
      if (visited.has(k)) continue;
      visited.add(k);
      queue.push([nx, ny]);
    }
  }
  return visited.size === total;
}

// Adds free-standing wall tiles (pillars) to a room. Pillars stay clear of the
// corridor anchor and its immediate doorway, never touch each other, and are
// reverted if they would cut the room floor into separate pieces.
function addPillars(map: number[][], room: Room, maxPillars: number): void {
  const x0 = room.x;
  const y0 = room.y;
  const x1 = room.x + room.w;
  const y1 = room.y + room.h;

  const reserved = new Set<string>([`${room.cx},${room.cy}`]);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    reserved.add(`${room.cx + dx},${room.cy + dy}`);
  }

  const candidates: Array<[number, number]> = [];
  for (let y = y0 + 1; y < y1 - 1; y++) {
    for (let x = x0 + 1; x < x1 - 1; x++) {
      if (map[y][x] !== 0) continue;
      if (reserved.has(`${x},${y}`)) continue;
      candidates.push([x, y]);
    }
  }
  shuffle(candidates);

  const pillars: Array<[number, number]> = [];
  for (const [x, y] of candidates) {
    if (pillars.length >= maxPillars) break;
    if (pillars.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) === 1)) continue;

    map[y][x] = 1;
    if (!isRoomFloorConnected(map, room)) {
      map[y][x] = 0;
      continue;
    }
    pillars.push([x, y]);
  }
}

// `chasmRoomFloor` is the one floor this run gives its chasm room to. Scene0
// passes the value it keeps in the run save; a bare call rolls a fresh one.
export function generateMap(
  floor = 1,
  chasmRoomFloor: number = pickChasmRoomFloor()
): GeneratedMap {
  const { width, height } = floorDimensions(floor);
  const map: number[][] = Array.from({ length: height }, () =>
    Array(width).fill(1)
  );
  const rooms: Room[] = [];

  if (floor === 0) {
    const cell = { x: 5, y: 3, w: 5, h: 3, cx: 7, cy: 4 };
    const lab = { x: 3, y: 7, w: 9, h: 5, cx: 7, cy: 9 };
    carve(map, cell);
    carve(map, lab);
    // The middle panel slides away on arrival. Only the fixed bars persist.
    const features: FeaturePlacement[] = [];
    for (let x = cell.x; x < cell.x + cell.w; x++) {
      map[CELL_EXIT.y][x] = 0;
      if (x !== CELL_EXIT.x) features.push({ x, y: CELL_EXIT.y, feature: 'cellBars' });
    }
    features.push(
      { x: 4, y: 8, feature: 'labTank' }, { x: 5, y: 8, feature: 'labClock' },
      { x: 7, y: 8, feature: 'scientist' },
      { x: 9, y: 8, feature: 'labStill' }, { x: 10, y: 8, feature: 'labTank' }
    );
    return { map, rooms: [cell, lab], features,
      spawn: { x: cell.cx, y: cell.cy }, stairs: { x: 7, y: 10 } };
  }

  // A boss floor is one vast arena: no room network and no chasm chamber.
  const arenaFloor = floorIsBossArena(floor);
  const arena = arenaFloor ? bossArenaRoom(width, height, floor) : undefined;
  let arenaSpawn: { x: number; y: number } | undefined;
  let arenaStairs: { x: number; y: number } | undefined;
  let factory: FactoryGeometry | undefined;

  // Floors 6+ carve a big chasm chamber at a random spot: a walkable ring
  // around a noise-shaped chasm. Regular rooms fill the rest of the map and a
  // spanning network of corridors links everything without crossing the chasm.
  const bigChasm = floor >= 6 && !arenaFloor;
  let bigChasmRoom: Room | undefined;
  let chasmTiles: Set<string> | undefined;

  if (bigChasm) {
    const roomW = 14 + Math.floor(Math.random() * 11); // 14..24 wide
    const roomH = 10 + Math.floor(Math.random() * 9); // 10..18 tall
    const x = clampInt(
      2 + Math.floor(Math.random() * Math.max(1, width - roomW - 3)),
      2,
      width - roomW - 2
    );
    const y = clampInt(
      12 + Math.floor(Math.random() * Math.max(1, height - roomH - 13)),
      12,
      height - roomH - 2
    );

    bigChasmRoom = {
      x,
      y,
      w: roomW,
      h: roomH,
      cx: Math.floor(x + roomW / 2),
      cy: Math.floor(y + roomH / 2)
    };
    carve(map, bigChasmRoom);
    chasmTiles = growOrganicChasm(bigChasmRoom, Math.floor(Math.random() * 1_000_000));
  }

  // Room count scales with the rolled footprint (7 on the smallest floors,
  // 14 on the standard size) so a small floor is not crammed with rooms
  // that cannot fit and a large one is not left sparse.
  const maxRooms = floor === 1
    ? 7
    : clampInt(Math.round(14 * (width * height) / NON_BOSS_FLOOR_MAX_TILES), 7, 14);
  const maxAttempts = 200;

  // A chasm room: a small chamber whose walkable ring surrounds a chasm moat
  // and a treasure island. It is placed before the ordinary rooms so they keep
  // their distance, and before corridors so paths can be routed around the
  // moat. Its island is deliberately unreachable on foot.
  let chasmRoomRect: Room | undefined;
  let chasmRoomMoat: Array<{ x: number; y: number }> = [];
  let chasmRoomIsland: Array<{ x: number; y: number }> = [];
  if (floorWantsChasmRoom(floor, chasmRoomFloor)) {
    for (let attempt = 0; attempt < 80 && !chasmRoomRect; attempt++) {
      const span = CHASM_ROOM_MAX_SIZE - CHASM_ROOM_MIN_SIZE + 1;
      const w = CHASM_ROOM_MIN_SIZE + Math.floor(Math.random() * span);
      const h = CHASM_ROOM_MIN_SIZE + Math.floor(Math.random() * span);
      if (width < w + 6 || height < h + 14) continue;
      const x = 2 + Math.floor(Math.random() * (width - w - 4));
      // Stay below the northern band that secret rooms and the map edge need.
      const y = 11 + Math.floor(Math.random() * (height - h - 12));
      const candidate: Room = {
        x, y, w, h,
        cx: Math.floor(x + w / 2),
        cy: Math.floor(y + h / 2)
      };
      if (rooms.some((r) => roomOverlaps(candidate, r))) continue;
      if (bigChasmRoom && roomOverlaps(candidate, bigChasmRoom)) continue;
      chasmRoomRect = candidate;
    }
    if (chasmRoomRect) {
      const carved = carveChasmRoom(map, chasmRoomRect);
      chasmRoomMoat = carved.chasm;
      chasmRoomIsland = carved.island;
    }
  }

  if (arena) {
    carve(map, arena);
    // The floor's own layout supplies the interior rock: pillars, chamfers and
    // corner masses. The Writhing Maw's 3x3 body, the entrance and the stairs are
    // all kept off those tiles.
    for (const wall of bossArenaWallTiles(arena, floor)) {
      map[wall.y][wall.x] = 1;
    }
    rooms.push(arena);
    arenaSpawn = bossArenaSpawn(map, arena);
    const factoryCandidate = floor === 10 ? factoryGeometry(arena) : undefined;
    // Smaller maps clamp the hall too far north for the whole extension to
    // fit; only carve it when the stairs chamber keeps a rock row to the
    // map's north edge, and fall back to hall stairs otherwise.
    if (factoryCandidate && factoryCandidate.stairsChamber.y >= 1) {
      // The factory's north extension: corridor, gate row, glyph alcove and
      // the stairs chamber beyond the gate, carved into the rock above the
      // hall. The stairs near the chamber's far end are its only way down.
      factory = factoryCandidate;
      for (let y = factory.corridor.y0; y <= factory.corridor.y1; y++) {
        for (let x = factory.corridor.x0; x <= factory.corridor.x1; x++) map[y][x] = 0;
      }
      for (let y = factory.stairsChamber.y; y < factory.stairsChamber.y + factory.stairsChamber.h; y++) {
        for (let x = factory.stairsChamber.x; x < factory.stairsChamber.x + factory.stairsChamber.w; x++) {
          map[y][x] = 0;
        }
      }
      for (const tile of [...factory.gateTiles, factory.gateGlyph, ...factory.glyphApproach]) {
        map[tile.y][tile.x] = 0;
      }
      arenaStairs = factory.stairs;
    } else {
      arenaStairs = bossArenaStairs(map, arena, arenaSpawn);
    }
  }

  for (
    let attempt = 0;
    attempt < maxAttempts && !arena && rooms.length < maxRooms;
    attempt++
  ) {
    const w = 4 + Math.floor(Math.random() * 8);
    const h = 4 + Math.floor(Math.random() * 6);
    const x = 1 + Math.floor(Math.random() * (width - w - 2));
    // Reserve a northern wall band so band-floor secret rooms always have
    // room for the hidden corridor and a walled 3x3 treasure room.
    const y = 10 + Math.floor(Math.random() * (height - h - 11));

    const room: Room = {
      x,
      y,
      w,
      h,
      cx: Math.floor(x + w / 2),
      cy: Math.floor(y + h / 2)
    };

    const overlaps =
      (bigChasmRoom ? roomOverlaps(room, bigChasmRoom) : false) ||
      (chasmRoomRect ? roomOverlaps(room, chasmRoomRect) : false) ||
      rooms.some((r) => roomOverlaps(room, r));

    if (overlaps) continue;

    // Floors 6+ start to vary: some rooms get organic noise-shaped
    // outlines and some get free-standing pillars.
    const organic =
      floor >= 6 && room.w >= 6 && room.h >= 5 && Math.random() < 0.5;
    if (organic) {
      carveOrganicRoom(map, room, Math.floor(Math.random() * 1_000_000));
    } else {
      carve(map, room);
    }

    rooms.push(room);

    if (floor >= 6 && Math.random() < 0.45) {
      addPillars(map, room, 1 + Math.floor(Math.random() * 3));
    }
  }

  // Doorways are tracked while corridors are carved so each room entrance can
  // get a door exactly once, including organic rooms and the chasm chamber.
  const doorways = new Set<string>();

  // Both chasm features are forbidden ground for corridors: the big chamber's
  // interior and the chasm room's moat. Walls are fair game, so the room's
  // walkable band still reaches the network.
  const chasmGround = new Set<string>([
    ...(chasmTiles ?? []),
    ...chasmRoomMoat.map((tile) => `${tile.x},${tile.y}`)
  ]);

  if (bigChasm && bigChasmRoom && chasmTiles) {
    // Regular rooms anchor on their centres; the chasm chamber anchors on its
    // walkable ring so corridors enter the room without touching the chasm.
    const anchors = [
      ...rooms.map((r) => ({ x: r.cx, y: r.cy })),
      { x: bigChasmRoom.x + 1, y: bigChasmRoom.cy }
    ];
    connectRoomsSpanning(map, anchors, chasmGround, [...rooms, bigChasmRoom], doorways);
  } else {
    for (let i = 1; i < rooms.length; i++) {
      connect(map, rooms[i - 1], rooms[i], doorways);
    }
  }

  if (chasmRoomRect) {
    // The chasm room's band joins the nearest room. The moat stays forbidden,
    // so the corridor can never become a land bridge to the island.
    const anchor = { x: chasmRoomRect.x + 1, y: chasmRoomRect.cy };
    let nearest: Room | undefined;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const room of rooms) {
      const distance = Math.abs(room.cx - anchor.x) + Math.abs(room.cy - anchor.y);
      if (distance >= nearestDistance) continue;
      nearest = room;
      nearestDistance = distance;
    }
    const path = nearest
      ? bfsConnectPath(map, chasmGround, anchor.x, anchor.y, nearest.cx, nearest.cy)
      : null;
    if (path) {
      for (const [x, y] of path) map[y][x] = 0;
      const exit = exitDoorwayFromPath(chasmRoomRect, path);
      if (exit) doorways.add(`${exit.x},${exit.y}`);
      if (nearest) {
        const enter = enterDoorwayFromPath(nearest, path);
        if (enter) doorways.add(`${enter.x},${enter.y}`);
      }
    }
  }

  if (bigChasmRoom) rooms.push(bigChasmRoom);

  // --- Terrain feature placement (procedural floors only) ---
  const features: FeaturePlacement[] = [];
  const used = new Set<string>();

  const roomTiles: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (map[y][x] !== 0) continue;
      if (isRoomInterior(rooms, x, y)) {
        roomTiles.push({ x, y });
      }
    }
  }

  // The factory's authored features go in before traps and terrain rolls, and
  // their tiles are marked used so nothing random ever lands on the gate row,
  // either glyph stone or Dwij's statue.
  if (factory) {
    for (const tile of factory.gateTiles) {
      features.push({ x: tile.x, y: tile.y, feature: 'gate', gateHeight: 0 });
      used.add(`${tile.x},${tile.y}`);
    }
    features.push(
      { x: factory.gateGlyph.x, y: factory.gateGlyph.y, feature: 'glyph', glyphKind: 'gate' },
      { x: factory.statueGlyph.x, y: factory.statueGlyph.y, feature: 'glyph', glyphKind: 'statue' },
      { x: factory.statue.x, y: factory.statue.y, feature: 'statue', statueState: 0 },
      { x: factory.distillerTray.x, y: factory.distillerTray.y, feature: 'distillerTray' }
    );
    used.add(`${factory.gateGlyph.x},${factory.gateGlyph.y}`);
    used.add(`${factory.statueGlyph.x},${factory.statueGlyph.y}`);
    used.add(`${factory.statue.x},${factory.statue.y}`);
    used.add(`${factory.distillerTray.x},${factory.distillerTray.y}`);
  }

  // The big chasm overlays the chamber's interior floor, leaving the
  // surrounding ring walkable. Reserve those tiles before doors and terrain
  // so nothing else ever spawns on the chasm. The chasm room's moat is emitted
  // in the same pass: the band around it stays clear for the approach potion.
  if (chasmTiles) {
    for (const key of chasmTiles) {
      const [x, y] = key.split(",").map(Number);
      features.push({ x, y, feature: "chasm" });
      used.add(key);
    }
  }
  for (const tile of chasmRoomMoat) {
    features.push({ x: tile.x, y: tile.y, feature: "chasm" });
    used.add(`${tile.x},${tile.y}`);
  }

  // A closed door marks an entrance where a corridor meets a room, but only
  // when that entrance is a straight 1-wide passage. Junctions and 2-wide
  // corridors are left open rather than getting a door that spans just one of
  // several walkable lanes.
  for (const key of doorways) {
    const [x, y] = key.split(",").map(Number);
    if (map[y]?.[x] !== 0) continue;
    if (!isStraightDoorway(map, x, y)) continue;
    features.push({ x, y, feature: "door" });
    used.add(key);
  }

  // The chasm room's reward and its landmark: the authored chest sits on the
  // island centre, and `approach` names the nearest walkable band tile. The
  // guaranteed levitation key is placed elsewhere by scene0.
  let chasmRoom: ChasmRoom | undefined;
  if (chasmRoomRect) {
    const islandKeys = new Set(chasmRoomIsland.map((t) => `${t.x},${t.y}`));
    const reward = {
      x: chasmRoomRect.x + Math.floor(chasmRoomRect.w / 2),
      y: chasmRoomRect.y + Math.floor(chasmRoomRect.h / 2)
    };
    const ring: Array<{ x: number; y: number }> = [];
    for (let y = chasmRoomRect.y; y < chasmRoomRect.y + chasmRoomRect.h; y++) {
      for (let x = chasmRoomRect.x; x < chasmRoomRect.x + chasmRoomRect.w; x++) {
        const key = `${x},${y}`;
        if (map[y][x] !== 0 || used.has(key) || islandKeys.has(key)) continue;
        ring.push({ x, y });
      }
    }
    ring.sort((a, b) =>
      (Math.abs(a.x - reward.x) + Math.abs(a.y - reward.y)) -
      (Math.abs(b.x - reward.x) + Math.abs(b.y - reward.y))
    );
    const approach = ring[0] ?? { x: chasmRoomRect.x + 1, y: chasmRoomRect.cy };
    used.add(`${approach.x},${approach.y}`);
    chasmRoom = {
      room: chasmRoomRect,
      chasm: chasmRoomMoat.slice(),
      island: chasmRoomIsland.slice(),
      reward,
      approach
    };
  }

  // A couple of hidden traps. A boss floor is a Writhing Maw arena, so the summon
  // trap is left out of its pool: nothing may add another monster there.
  const trapKinds: TrapKind[] = ["dart", "fire", "frost", "teleport", "summon", "alarm", "geyser", "confusion"];
  const allowedTrapKinds = floorHasSecretRoom(floor)
    ? trapKinds.filter((kind) => kind !== "summon")
    : trapKinds;
  const trapCount = 2;
  for (let i = 0; i < trapCount; i++) {
    const tile = shuffle(roomTiles.filter((t) => !used.has(`${t.x},${t.y}`)))[0];
    if (!tile) break;
    const trapKind = allowedTrapKinds[Math.floor(Math.random() * allowedTrapKinds.length)];
    features.push({
      x: tile.x,
      y: tile.y,
      feature: "trap",
      trap: "hidden",
      trapKind,
      trapReusable: trapKind === "frost" || trapKind === "teleport" || trapKind === "alarm"
    });
    used.add(`${tile.x},${tile.y}`);
  }

  // The gauntlet's visible plates. These are ordinary traps with a known kind
  // instead of a hidden surprise: stepping on one still fires its effect, and
  // reuse follows the same per-kind policy as hidden traps.
  for (const { kind, count } of floorVisibleTrapQuota(floor)) {
    for (let i = 0; i < count; i++) {
      const tile = shuffle(roomTiles.filter((t) => !used.has(`${t.x},${t.y}`)))[0];
      if (!tile) break;
      features.push({
        x: tile.x,
        y: tile.y,
        feature: "trap",
        trap: "visible",
        trapKind: kind,
        trapReusable: kind === "frost" || kind === "teleport" || kind === "alarm"
      });
      used.add(`${tile.x},${tile.y}`);
    }
  }

  // Chasms come in varied multi-tile patches. Each candidate is grown inside
  // rooms and only committed when the floor, with that patch blocking ground
  // travel, stays fully connected — so a chasm can never cut the player off
  // from any reachable section of the map.
  const reserved = new Set(rooms.map((r) => `${r.cx},${r.cy}`));
  // Keep the small random chasm patches out of the big chasm chamber so its
  // ring remains a clean walkable loop around the one large chasm.
  if (bigChasmRoom) {
    for (let y = bigChasmRoom.y; y < bigChasmRoom.y + bigChasmRoom.h; y++) {
      for (let x = bigChasmRoom.x; x < bigChasmRoom.x + bigChasmRoom.w; x++) {
        reserved.add(`${x},${y}`);
      }
    }
  }
  const secretApproachY = map.findIndex((row) => row.includes(0));
  if (secretApproachY >= 0) {
    const secretApproachX = map[secretApproachY].indexOf(0);
    if (secretApproachX >= 0) reserved.add(`${secretApproachX},${secretApproachY}`);
  }
  // The chasm room is its own structure, not one of `rooms`, so keep random
  // patches out of its chamber entirely.
  if (chasmRoomRect) {
    for (let y = chasmRoomRect.y; y < chasmRoomRect.y + chasmRoomRect.h; y++) {
      for (let x = chasmRoomRect.x; x < chasmRoomRect.x + chasmRoomRect.w; x++) {
        reserved.add(`${x},${y}`);
      }
    }
  }

  // The island is deliberately unreachable, so it is excluded from the
  // "floor stays connected" check rather than making the check always fail.
  const chasmRoomIslandKeys = new Set(chasmRoomIsland.map((t) => `${t.x},${t.y}`));

  const chasmPatchCount = arenaFloor ? 0 : 1 + (Math.random() < 0.4 ? 1 : 0);
  for (let p = 0; p < chasmPatchCount; p++) {
    const targetSize = 2 + Math.floor(Math.random() * 5); // 2..6 tiles
    const candidates = shuffle(
      roomTiles.filter(
        (t) => !used.has(`${t.x},${t.y}`) && !reserved.has(`${t.x},${t.y}`)
      )
    );

    let attempts = 0;
    for (const seed of candidates) {
      if (attempts++ >= 20) break;
      const trialUsed = new Set(used);
      const patch = growChasmPatch(map, rooms, reserved, seed, targetSize, trialUsed);
      if (patch.length < 2) continue;

      const blocked = new Set<string>();
      for (const t of patch) blocked.add(`${t.x},${t.y}`);
      // Previously committed chasm patches also block ground travel.
      for (const f of features) {
        if (f.feature === "chasm") blocked.add(`${f.x},${f.y}`);
      }

      if (!isFloorConnected(map, blocked, chasmRoomIslandKeys)) continue;

      for (const t of patch) {
        features.push({ x: t.x, y: t.y, feature: "chasm" });
        used.add(`${t.x},${t.y}`);
      }
      break;
    }
  }

  // Visible pressure plates: one normally, two on the floor-5 gauntlet. Unlike
  // hidden status traps they can be used deliberately by throwing an object
  // onto them.
  const arrowPlateCount = floorArrowPlateCount(floor);
  for (let i = 0; i < arrowPlateCount; i++) {
    const arrowTile = shuffle(roomTiles.filter(t => !used.has(`${t.x},${t.y}`)))[0];
    if (!arrowTile) break;
    features.push({ ...arrowTile, feature: "trap", trap: "visible", trapKind: "arrow" });
    used.add(`${arrowTile.x},${arrowTile.y}`);
  }

  // --- Grass and water ---
  // Planted last so traps, the visible plates and chasms keep their tiles. Big
  // patches are the point: a themed floor is a biome, not decoration.
  // The Wand Factory's north half stays clear of grass: its machines and the
  // approach to them read better on open floor. Floor 10's hall is its only
  // room, so the hall midpoint is the floor midpoint.
  const hall = rooms[0];
  const grassAllowed = (_x: number, y: number): boolean =>
    floor !== 10 || !hall || y >= hall.y + hall.h / 2;
  const terrainTheme = floorTerrainTheme(floor);
  if (terrainTheme === "neutral") {
    // 2-4 grass patches, each several tiles wide.
    const grassPatchCount = 2 + Math.floor(Math.random() * 3);
    for (let p = 0; p < grassPatchCount; p++) {
      const seed = shuffle(roomTiles.filter((t) => !used.has(`${t.x},${t.y}`) && grassAllowed(t.x, t.y)))[0];
      if (!seed) break;
      const size = 5 + Math.floor(Math.random() * 10); // 5..14 tiles
      const patch = growPatch(map, rooms, seed, size, used, grassAllowed);
      for (const t of patch) {
        features.push({ x: t.x, y: t.y, feature: "grass" });
      }
    }

    // 1-2 water pools, large enough to read as shoreline.
    const waterPatchCount = 1 + Math.floor(Math.random() * 2);
    for (let p = 0; p < waterPatchCount; p++) {
      const seed = shuffle(roomTiles.filter((t) => !used.has(`${t.x},${t.y}`)))[0];
      if (!seed) break;
      const size = 4 + Math.floor(Math.random() * 7); // 4..10 tiles
      const patch = growPatch(map, rooms, seed, size, used);
      for (const t of patch) {
        features.push({ x: t.x, y: t.y, feature: "water" });
      }
    }
  } else {
    const main: "grass" | "water" = terrainTheme === "overgrown" ? "grass" : "water";
    const other: "grass" | "water" = main === "grass" ? "water" : "grass";
    const otherAllowed = other === "grass" ? grassAllowed : undefined;

    // The biome claims most of every room's open floor, in overlapping lumps.
    const coverage = 0.5 + Math.random() * 0.25; // 50%..75%
    const mainTiles = growTerrainCover(map, rooms, used, coverage, 14,
      main === "grass" ? grassAllowed : undefined);
    for (const t of mainTiles) {
      features.push({ x: t.x, y: t.y, feature: main });
    }

    // A few patches of the opposite type keep the biome from being monotone.
    const otherPatchCount = 1 + Math.floor(Math.random() * 2);
    for (let p = 0; p < otherPatchCount; p++) {
      const seed = shuffle(roomTiles.filter((t) => !used.has(`${t.x},${t.y}`) &&
        (!otherAllowed || otherAllowed(t.x, t.y))))[0];
      if (!seed) break;
      const size = 4 + Math.floor(Math.random() * 6); // 4..9 tiles
      const patch = growPatch(map, rooms, seed, size, used, otherAllowed);
      for (const t of patch) {
        features.push({ x: t.x, y: t.y, feature: other });
      }
    }
  }

  // The northernmost floor belongs to the connected dungeon. Above it the
  // reserved band is solid wall, so the branch cannot accidentally reconnect
  // around the secret. Keep two approach tiles, the searchable end wall,
  // and two hidden corridor tiles, then open into a small treasure room.
  // Secret rooms spawn once per five-floor band, not every level.
  // Boss arenas anchor their hidden branch to the hall's own north edge: the
  // factory's corridor now reaches further north than the hall, so the first
  // open row no longer names the branch's starting tile there.
  const northY = arena && floor === 10 ? arena.y : map.findIndex(row => row.includes(0));
  let secretRoom: Room | undefined;
  if (floorHasSecretRoom(floor) && northY >= 10) {
    const x = arena && floor === 10 ? arena.x : map[northY].indexOf(0);
    for (const offset of [1, 2, 4, 5]) map[northY - offset][x] = 0;
    features.push({ x, y: northY - 3, feature: "secretDoor" });
    const left = Math.max(1, Math.min(width - 4, x - 1));
    secretRoom = { x: left, y: northY - 8, w: 3, h: 3, cx: left + 1, cy: northY - 7 };
    carve(map, secretRoom);
    // Not in rooms: spawn/stairs and ordinary room terrain must stay outside.
  }

  return {
    map, rooms, features, secretRoom, chasmRoom,
    ...(arena && arenaSpawn && arenaStairs
      ? {
        spawn: arenaSpawn,
        bossArena: { x: arena.cx, y: arena.cy },
        stairs: arenaStairs
      }
      : {})
  };
}

// BFS to find the farthest walkable tile reachable from a start point.
// `maxX` keeps important tiles out of the columns hidden under the sidebar.
export function findFarthestWalkable(
  map: number[][],
  sx: number,
  sy: number,
  maxX: number = MAP_WIDTH,
  blocked: (x: number, y: number) => boolean = () => false
): { x: number; y: number } {
  const h = map.length;
  const w = map[0].length;
  const dist: number[][] = Array.from({ length: h }, () => Array(w).fill(-1));
  const queue: Array<[number, number]> = [[sx, sy]];
  dist[sy][sx] = 0;

  let best = { x: sx, y: sy, d: 0 };

  while (queue.length) {
    const [x, y] = queue.shift()!;
    const d = dist[y][x];

    if (d > best.d && x < maxX) {
      best = { x, y, d };
    }

    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];

    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (map[ny][nx] === 1) continue;
      if (blocked(nx, ny)) continue;
      if (dist[ny][nx] !== -1) continue;
      dist[ny][nx] = d + 1;
      queue.push([nx, ny]);
    }
  }

  return best;
}

export function randomWalkableTiles(
  map: number[][],
  count: number,
  exclude: Set<string>,
  maxX: number = MAP_WIDTH,
  terrain?: Pick<Terrain, 'isBlocking'>
): Array<{ x: number; y: number }> {
  const cells: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[0].length; x++) {
      if (x >= maxX) continue;
      if (map[y][x] !== 0) continue;
      if (exclude.has(`${x},${y}`)) continue;
      if (terrain?.isBlocking(x, y)) continue;
      cells.push({ x, y });
    }
  }

  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  return cells.slice(0, count);
}
