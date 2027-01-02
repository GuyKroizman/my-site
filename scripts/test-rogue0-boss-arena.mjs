import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('boss-arena');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
import { generateMap, floorIsBossArena, bossArenaRoom, bossArenaWallTiles, factoryGeometry, findFarthestWalkable } from '../src/games/rogue0/mapgen.ts';
import { BOSS_ARENA_LAYOUTS, bossArenaLayout } from '../src/games/rogue0/bossArenas.ts';
import {
  BOSS_TEXTURE, BOSS_PIXELS, BOSS_BODY_PIXELS, BOSS_PALETTE, BOSS_TEXTURE_SIZE,
  BOSS_WIGGLE_ANIM, BOSS_WIGGLE_FRAMES, BOSS_GAZES, BOSS_GAZE_COUNT,
  BOSS_GAZE_CYCLES, buildBossFrame, bossFrameKey, generateBossTexture
} from '../src/games/rogue0/monsters/bossTexture.ts';
import { actorOrigin, worldDepth } from '../src/games/rogue0/rendering.ts';
import { actorBodyAtTile, bodyAtTile, bodyDistance, bodyOverlapsAt } from '../src/games/rogue0/actorBodies.ts';

// --- One compact arena instead of a room network ----------------------------
for (const floor of [5, 10, 15, 20, 25]) {
  assert.equal(floorIsBossArena(floor), true, `floor ${floor} is a boss arena`);
}
for (const floor of [1, 2, 3, 4, 6, 9, 11, 24]) {
  assert.equal(floorIsBossArena(floor), false, `floor ${floor} keeps the room network`);
}
assert.equal(floorIsBossArena(0), false);
assert.equal(floorIsBossArena(5.5), false);

const seenSpans = new Set();

// Count free-standing 2x2 pillar blocks in a hall plan. A 2x2 corner of a
// chamfer or corner mass is not a pillar: a real pillar has open floor on all
// four of its sides.
function pillarCount(walls) {
  const set = new Set(walls.map(w => `${w.x},${w.y}`));
  const has = (x, y) => set.has(`${x},${y}`);
  let count = 0;
  for (const { x, y } of walls) {
    if (!has(x + 1, y) || !has(x, y + 1) || !has(x + 1, y + 1)) continue;
    const boxedIn =
      has(x - 1, y) || has(x - 1, y + 1) || has(x, y - 1) || has(x + 1, y - 1) ||
      has(x + 2, y) || has(x + 2, y + 1) || has(x, y + 2) || has(x + 1, y + 2);
    if (boxedIn) continue;
    count++;
  }
  return count;
}

// Every boss floor builds its own hall. The five plans must be distinct in
// identity and in the rock they place inside the hall.
const bossFloors = [5, 10, 15, 20, 25];
assert.equal(BOSS_ARENA_LAYOUTS.length, bossFloors.length,
  'one layout per boss floor');
const layoutIds = bossFloors.map(floor => bossArenaLayout(floor).id);
assert.equal(new Set(layoutIds).size, bossFloors.length,
  'each boss floor has a different arena layout');
assert.deepEqual(layoutIds, BOSS_ARENA_LAYOUTS.map(layout => layout.id),
  'layouts are handed out in floor order');
const signatures = bossFloors.map(floor => {
  const room = bossArenaRoom(80, 50, floor);
  const walls = bossArenaWallTiles(room, floor)
    .map(w => `${w.x - room.x},${w.y - room.y}`)
    .sort()
    .join(';');
  return `${room.w}x${room.h}|${walls}`;
});
assert.equal(new Set(signatures).size, bossFloors.length,
  'no two boss floors carve the same hall');

for (const floor of bossFloors) {
  for (let repeat = 0; repeat < 3; repeat++) {
    const generated = generateMap(floor);
    const { map, rooms, features, secretRoom, spawn, bossArena, stairs } = generated;
    const layout = bossArenaLayout(floor);

    assert.equal(rooms.length, 1, `floor ${floor} is a single room`);
    const arena = rooms[0];
    assert.deepEqual(arena, bossArenaRoom(80, 50, floor),
      `floor ${floor} carves its own plan`);
    assert.equal(arena.w, layout.width, `floor ${floor} hall width follows its layout`);
    assert.equal(arena.h, layout.height, `floor ${floor} hall height follows its layout`);
    seenSpans.add(`${arena.w}x${arena.h}`);
    const at = (lx, ly) => map[arena.y + ly][arena.x + lx];

    // The hall is exactly the plan: rock where the layout says rock, open floor
    // everywhere else, and no corridors, chasms or doors.
    const walls = bossArenaWallTiles(arena, floor);
    const wallTiles = new Set(walls.map(w => `${w.x},${w.y}`));
    for (let y = arena.y; y < arena.y + arena.h; y++) {
      for (let x = arena.x; x < arena.x + arena.w; x++) {
        assert.equal(map[y][x], wallTiles.has(`${x},${y}`) ? 1 : 0,
          `floor ${floor} tile ${x},${y} matches its layout`);
      }
    }
    assert.ok(walls.length > 0, `floor ${floor} builds interior rock`);
    assert.ok(!features.some(f => f.feature === 'chasm'), 'no chasm splits the arena');
    assert.ok(!features.some(f => f.feature === 'door'), 'a single room needs no doors');
    assert.ok(!features.some(f => f.feature === 'trap' && f.trapKind === 'summon'),
      'nothing may summon another monster into the arena');

    // Each hall's signature shape, as it reads on the standard map.
    if (layout.id === 'colonnade') {
      // Floor 5 keeps its four 2x2 pillars exactly 10 tiles apart.
      assert.equal(pillarCount(walls), 4, 'the rotunda stands four pillars');
      for (const [px, py] of [[1, 1], [13, 1], [1, 13], [13, 13]]) {
        assert.equal(at(px, py), 1, `rotunda pillar at ${px},${py}`);
        assert.equal(at(px + 1, py + 1), 1, 'pillars are 2x2');
      }
      assert.equal(at(3, 1), 0, 'the pillars are 2 tiles wide, not wider');
      let gap = 0;
      for (let x = 3; x < 13; x++) if (at(x, 1) === 0) gap++;
      assert.equal(gap, 10, 'the north pillars stand 10 tiles apart');
      gap = 0;
      for (let y = 3; y < 13; y++) if (at(1, y) === 0) gap++;
      assert.equal(gap, 10, 'the west pillars stand 10 tiles apart');
    }
    if (layout.id === 'factory') {
      assert.equal(pillarCount(walls), 2, 'the factory stands two pillars');
      for (const [px, py] of [[1, 12], [13, 12]]) {
        assert.equal(at(px, py), 1, `factory pillar at ${px},${py}`);
        assert.equal(at(px + 1, py + 1), 1, 'pillars are 2x2');
      }
      assert.equal(at(1, 2), 0, 'the north-west pillar is gone');
      assert.equal(at(13, 2), 0, 'the north-east pillar is gone');
      let gap = 0;
      for (let x = 3; x < 13; x++) if (at(x, 12) === 0) gap++;
      assert.equal(gap, 10, 'the south pillars keep floor 5’s ten-tile central span');
      for (let y = 0; y < arena.h; y++) {
        assert.equal(at(8, y), 0, 'the centre aisle stays clear for the conveyor');
      }
    }
    if (layout.id === 'octagon') {
      assert.equal(at(0, 0), 1, 'the sanctum corners are chamfered');
      assert.equal(at(2, 0), 1);
      assert.equal(at(3, 0), 0, 'the chamfer stops after three tiles');
      assert.equal(at(0, 2), 1);
      assert.equal(at(0, 3), 0);
      assert.equal(at(arena.w - 1, 0), 1);
      assert.equal(at(0, arena.h - 1), 1);
      assert.equal(at(arena.w - 1, arena.h - 1), 1);
      assert.equal(pillarCount(walls), 4, 'four obelisks mark the inner corners');
    }
    if (layout.id === 'cross') {
      for (const [cx, cy] of [[0, 0], [arena.w - 1, 0], [0, arena.h - 1], [arena.w - 1, arena.h - 1]]) {
        assert.equal(at(cx, cy), 1, 'the vault has solid corners');
      }
      assert.equal(at(5, 5), 1, 'the corner mass is six tiles deep');
      assert.equal(at(6, 5), 0);
      assert.equal(at(5, 6), 0);
      assert.equal(at(10, 0), 0, 'the north arm reaches the wall');
      assert.equal(at(0, 10), 0, 'the west arm reaches the wall');
      assert.equal(at(19, 10), 0, 'the east arm reaches the wall');
      assert.equal(pillarCount(walls), 4, 'the crossing is framed by four pillars');
    }
    if (layout.id === 'throne') {
      assert.equal(pillarCount(walls), 8, 'eight piers ring the throne');
      assert.equal(at(2, 2), 1);
      assert.equal(at(3, 3), 1);
      assert.equal(at(8, 2), 1, 'a pier sits mid-way along the north wall');
      assert.equal(at(16, 8), 1, 'a pier sits mid-way along the east wall');
      assert.equal(at(10, 0), 0, 'the north gate stays open');
      assert.equal(at(9, 0), 0);
    }

    // The Writhing Maw waits dead centre, where every plan leaves its middle clear.
    assert.deepEqual(bossArena, { x: arena.cx, y: arena.cy }, 'the Writhing Maw spawns dead centre');
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        assert.equal(map[bossArena.y + dy][bossArena.x + dx], 0,
          'the Writhing Maw\'s 3x3 body stands on open floor');
      }
    }

    // The hero arrives at the south edge, opposite the Writhing Maw.
    assert.ok(spawn, 'the arena tells the scene where the hero enters');
    assert.equal(spawn.x, arena.cx, 'the hero enters on the arena axis');
    assert.equal(map[spawn.y][spawn.x], 0, 'the entrance is open floor');
    assert.ok(spawn.y >= bossArena.y + 4, 'the hero still enters across the hall');
    assert.ok(spawn.y >= arena.y && spawn.y < arena.y + arena.h, 'the entrance is inside the hall');

    // Everything the hall leaves open is reachable from the entrance.
    const seen = new Set([`${spawn.x},${spawn.y}`]);
    const queue = [spawn];
    while (queue.length) {
      const { x, y } = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < arena.x || ny < arena.y || nx >= arena.x + arena.w || ny >= arena.y + arena.h) continue;
        const key = `${nx},${ny}`;
        if (map[ny][nx] !== 0 || seen.has(key)) continue;
        seen.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
    for (let y = arena.y; y < arena.y + arena.h; y++) {
      for (let x = arena.x; x < arena.x + arena.w; x++) {
        if (wallTiles.has(`${x},${y}`)) continue;
        assert.ok(seen.has(`${x},${y}`), `arena tile ${x},${y} is reachable from the entrance`);
      }
    }

    if (layout.id === 'factory') {
      // The factory exit is different: a wide stairs chamber at the far end
      // of the 23-tile north corridor, behind the portcullis gate.
      const factory = factoryGeometry(arena);
      assert.deepEqual(stairs, factory.stairs, 'the factory stairs sit in the chamber behind the gate');
      assert.notDeepEqual(stairs, bossArena, 'the stairs never share the factory centre tile');
      assert.equal(map[stairs.y][stairs.x], 0, 'the exit is a floor tile');
      assert.ok(stairs.y < arena.y, 'the exit lies up the north corridor, outside the hall');
      // Reachable on the base map from the entrance through the corridor.
      const wholeSeen = new Set([`${spawn.x},${spawn.y}`]);
      const wholeQueue = [spawn];
      while (wholeQueue.length) {
        const { x, y } = wholeQueue.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (map[ny]?.[nx] !== 0 || wholeSeen.has(`${nx},${ny}`)) continue;
          wholeSeen.add(`${nx},${ny}`);
          wholeQueue.push({ x: nx, y: ny });
        }
      }
      assert.ok(wholeSeen.has(`${stairs.x},${stairs.y}`), 'the exit is reachable through the corridor');
      for (let y = factory.corridor.y0; y <= factory.corridor.y1; y++) {
        for (let x = factory.corridor.x0; x <= factory.corridor.x1; x++) {
          assert.equal(map[y][x], 0, `factory corridor tile ${x},${y} is carved`);
        }
      }
      const naive = findFarthestWalkable(map, spawn.x, spawn.y, 80);
      assert.ok(naive.y <= factory.stairsChamber.y + factory.stairsChamber.h - 1 && naive.y >= factory.stairsChamber.y,
        'the generic search now ends in the factory stairs chamber');
      assert.notDeepEqual({ x: naive.x, y: naive.y }, stairs,
        'the stated exit is the chamber stairs tile, never the generic farthest tile');
    } else {
      // The exit is the farthest open tile from the entrance in the eastern half:
      // across the hall, inside it, and clear of the hidden branch.
      assert.ok(Math.hypot(stairs.x - spawn.x, stairs.y - spawn.y) >= 12,
        'the sealed stairs sit across the hall');
      assert.notDeepEqual(stairs, bossArena, 'the stairs never share the Writhing Maw tile');
      assert.equal(map[stairs.y][stairs.x], 0, 'the exit is a floor tile');
      assert.ok(stairs.x >= arena.x && stairs.x < arena.x + arena.w &&
        stairs.y >= arena.y && stairs.y < arena.y + arena.h, 'the exit is inside the arena');
      assert.ok(seen.has(`${stairs.x},${stairs.y}`), 'the exit is reachable from the entrance');
      assert.ok(stairs.x >= arena.cx, 'the exit stays in the eastern half');
      assert.ok(secretRoom.x > stairs.x + 2 || stairs.y > secretRoom.y + 2,
        'the exit never lands beside the hidden branch');
      // The generic search still only finds the concealed stub above the wall.
      const branchX = map[arena.y].indexOf(0);
      const naive = findFarthestWalkable(map, spawn.x, spawn.y, 80);
      assert.deepEqual({ x: naive.x, y: naive.y }, { x: branchX, y: arena.y - 2 },
        'the arena overrides the generic exit search');
      assert.notDeepEqual({ x: naive.x, y: naive.y }, stairs,
        'the stated exit is never the concealed stub');
    }

    // The hidden gem branch still hangs above each hall's north wall.
    assert.ok(secretRoom, 'a boss floor keeps its hidden gem room');
    for (let y = secretRoom.y; y < secretRoom.y + secretRoom.h; y++) {
      for (let x = secretRoom.x; x < secretRoom.x + secretRoom.w; x++) {
        assert.equal(map[y][x], 0, 'the hidden room is fully carved');
      }
    }
    assert.ok(secretRoom.cy < arena.y, 'the hidden room sits above the arena');
  }
}

assert.deepEqual([...seenSpans].sort(), ['16x16', '18x18', '20x20'],
  'three footprint sizes; halls sharing a size have different plans');
assert.deepEqual(
  bossFloors.map(floor => {
    const room = bossArenaRoom(80, 50, floor);
    return `${room.w}x${room.h}`;
  }),
  ['16x16', '16x16', '18x18', '20x20', '20x20'],
  'each hall fits inside the rock border on the standard map'
);
assert.deepEqual(bossArenaRoom(80, 50, 5), { x: 32, y: 22, w: 16, h: 16, cx: 40, cy: 30 },
  'the first hall stays the halved 16x16 rotunda, centred on the map');
assert.deepEqual(bossArenaRoom(80, 50, 15), { x: 31, y: 21, w: 18, h: 18, cx: 40, cy: 30 },
  'every hall stays centred, keeping the Writhing Maw on the map centre');
assert.equal(bossArenaRoom(24, 24, 10).h, 10,
  'a map with no room clamps the hall instead of overflowing');
assert.equal(bossArenaRoom(24, 24, 10).w, 16);

// A normal floor is still a network of rooms: the arena rule is opt-in.
{
  const normal = generateMap(6);
  assert.ok(normal.rooms.length > 1, 'ordinary floors still have many rooms');
  assert.equal(normal.bossArena, undefined);
  assert.equal(normal.spawn, undefined);
  assert.equal(normal.stairs, undefined);
}

// Large, scaled art stays centred on its cell and its feet on the cell bottom;
// otherwise the boss is drawn south-east of the tile the pointer resolves to.
assert.deepEqual(actorOrigin(16, 16, 1), { x: 0, y: 0 }, 'ordinary actors keep their exact cell');
assert.deepEqual(actorOrigin(16, 16, 0.7), { x: 0, y: 0 }, 'small actors keep the legacy anchor');
{
  const origin = actorOrigin(24, 24, 1.5);
  assert.equal(origin.x * 36, 10, 'ordinary oversized upright art stays centred on its cell');
  assert.equal((1 - origin.y) * 36, 16, 'ordinary upright art keeps its feet on the cell bottom');
}
// The wide body, not just the artwork, keeps the hero out of the boss.
assert.equal(bodyDistance({ x: 10, y: 10, bodyRadius: 1 }, { x: 12, y: 10 }), 1,
  'a 3x3 body reaches the cell between it and the hero');
assert.equal(bodyDistance({ x: 10, y: 10, bodyRadius: 1 }, { x: 13, y: 10 }), 2,
  'beyond the body the distance is measured normally');
assert.equal(bodyOverlapsAt({ x: 10, y: 10, bodyRadius: 1 }, 11, 11, { x: 12, y: 12 }),
  true, 'two bodies may not be squeezed together');
assert.equal(bodyAtTile({ x: 10, y: 10, type: 'enemy', healthPoints: 5, bodyRadius: 1 }, 9, 9),
  true, 'the body fills the 3x3 footprint');
assert.equal(bodyAtTile({ x: 10, y: 10, type: 'enemy', healthPoints: 5, bodyRadius: 1 }, 8, 10),
  false, 'outside the footprint is free');
const bodyEntities = [
  { x: 10, y: 10, type: 'enemy', healthPoints: 5, bodyRadius: 1 },
  { x: 20, y: 20, type: 'item', healthPoints: 1, bodyRadius: 1 },
];
assert.equal(actorBodyAtTile(bodyEntities, 11, 11), bodyEntities[0]);
assert.equal(actorBodyAtTile(bodyEntities, 19, 19), undefined, 'items never own extra cells');

// --- Boss artwork: a reduced body ringed by 16 black wiggling tentacles -----
assert.equal(BOSS_TEXTURE_SIZE, 24);
assert.equal(BOSS_PIXELS.length, 24, 'the boss art is 24 rows tall');
assert.ok(BOSS_PIXELS.every(row => row.length === 24), 'the boss art is 24 columns wide');
const drawn = BOSS_PIXELS.join('').replace(/\./g, '');
assert.ok(drawn.length >= 200, `the tentacles still fill the frame (${drawn.length}/576 pixels)`);
for (const pixel of new Set(drawn)) {
  assert.equal(typeof BOSS_PALETTE[pixel], 'number', `palette covers '${pixel}'`);
}
assert.equal(BOSS_PALETTE.k, 0x000000, 'the tentacles are pure black');

// The body is a 12x12 face stamped into the middle of the 24x24 frame. The
// tentacles take the five pixels on each side the full-size body used to fill,
// so the overall silhouette keeps the same 3x3-tile size.
assert.equal(BOSS_BODY_PIXELS.length, 12, 'the body is half as tall as the frame');
assert.ok(BOSS_BODY_PIXELS.every(row => row.length === 12), 'the body is half as wide as the frame');
const bodyPixels = BOSS_BODY_PIXELS.join('').replace(/\./g, '');
assert.ok(bodyPixels.includes('w') && bodyPixels.includes('p'), 'the reduced body keeps its eye');
assert.ok(bodyPixels.includes('t'), 'the reduced body keeps its fangs');
// The body is dark, the eye is yellow, and the pupil is a tall vertical slit.
const luma = color => 0.2126 * ((color >> 16) & 0xff) +
  0.7152 * ((color >> 8) & 0xff) + 0.0722 * (color & 0xff);
assert.ok(luma(BOSS_PALETTE.g) < 100, `the body is a dark green (${luma(BOSS_PALETTE.g).toFixed(0)})`);
const eyeColor = BOSS_PALETTE.w;
assert.ok(((eyeColor >> 16) & 0xff) > 180 && ((eyeColor >> 8) & 0xff) > 150 &&
  (eyeColor & 0xff) < 100, 'the eye is yellow');
const pupilRows = BOSS_BODY_PIXELS.filter(row => row.includes('p')).length;
let pupilColumns = 0;
for (let x = 0; x < BOSS_BODY_PIXELS[0].length; x++) {
  if (BOSS_BODY_PIXELS.some(row => row[x] === 'p')) pupilColumns++;
}
assert.ok(pupilRows >= 3 && pupilRows > pupilColumns,
  'the pupil is a vertical slit, not a round dot');
assert.ok(BOSS_PALETTE.p !== BOSS_PALETTE.w, 'the pupil reads against the yellow eye');
const bodyCells = [];
BOSS_BODY_PIXELS.forEach((row, by) => [...row].forEach((pixel, bx) => {
  if (pixel === '.') return;
  bodyCells.push([bx + 6, by + 6, pixel]);
  assert.equal(BOSS_PIXELS[by + 6][bx + 6], pixel,
    'the reduced body is stamped over the tentacle roots');
}));

// Four separate black tentacles grow out of each of the four sides.
function blackRuns(chars) {
  let runs = 0;
  let previous = '.';
  for (const char of chars) {
    if (char === 'k' && previous !== 'k') runs++;
    previous = char;
  }
  return runs;
}
const edges = [
  BOSS_PIXELS[0], BOSS_PIXELS.at(-1),
  BOSS_PIXELS.map(row => row[0]).join(''),
  BOSS_PIXELS.map(row => row.at(-1)).join('')
];
for (const [index, edge] of edges.entries()) {
  assert.equal(blackRuns(edge), 4, `side ${index} has four distinct tentacle tips`);
}
const blackCount = BOSS_PIXELS.join('').split('k').length - 1;
assert.ok(blackCount >= 100, `sixteen long tentacles are drawn (${blackCount} black pixels)`);

// Every phase shifts the travelling wave along the tentacles: a snake-like
// wiggle rather than a static silhouette. The body stays put across phases.
assert.equal(BOSS_WIGGLE_FRAMES, 8);
const frameTexts = Array.from({ length: BOSS_WIGGLE_FRAMES },
  (_, phase) => buildBossFrame(phase, 0).join(''));
assert.equal(new Set(frameTexts).size, BOSS_WIGGLE_FRAMES, 'every wiggle phase is a distinct frame');
for (const frame of frameTexts) {
  for (const [x, y, pixel] of bodyCells) {
    if (pixel === 'p') continue; // the pupil deliberately darts around
    assert.equal(frame[y * 24 + x], pixel, 'the body does not change between wiggle phases');
  }
}

// The pupil keeps its slit shape but slides to a new direction for each gaze.
function pupilCenter(frame) {
  let sx = 0, sy = 0, count = 0;
  for (let y = 6; y < 18; y++) {
    for (let x = 6; x < 18; x++) {
      if (frame[y * 24 + x] !== 'p') continue;
      sx += x; sy += y; count++;
    }
  }
  assert.ok(count > 0, 'the pupil is visible in every gaze');
  return { x: sx / count, y: sy / count, count };
}
assert.deepEqual([...BOSS_GAZES], ['center', 'left', 'right', 'up', 'down']);
const gazeFrames = Array.from({ length: BOSS_GAZE_COUNT },
  (_, gaze) => buildBossFrame(0, gaze).join(''));
assert.equal(new Set(gazeFrames).size, BOSS_GAZE_COUNT, 'each gaze has its own artwork');
const gazeCenters = gazeFrames.map(pupilCenter);
assert.ok(gazeCenters.every(center => center.count === pupilRows),
  'the pupil stays the same size as it looks around');
assert.ok(gazeCenters[1].x < gazeCenters[0].x && gazeCenters[2].x > gazeCenters[0].x,
  'the slit pupil looks left and right');
assert.ok(gazeCenters[3].y < gazeCenters[0].y && gazeCenters[4].y > gazeCenters[0].y,
  'the slit pupil looks up and down');

// --- One-time texture generation --------------------------------------------
{
  const generated = [];
  const writes = [];
  const textures = new Set();
  const animations = [];
  const animationKeys = new Set();
  const anims = {
    exists: key => animationKeys.has(key),
    create(config) { animations.push(config); animationKeys.add(config.key); }
  };
  const graphics = {
    fillStyle() {},
    fillRect(...args) { writes.push(args); },
    destroy() {},
    generateTexture(key, width, height) {
      generated.push({ key, width, height });
      textures.add(key);
    }
  };
  const scene = {
    textures: { exists: key => textures.has(key) },
    make: { graphics: () => graphics },
    anims
  };
  generateBossTexture(scene);
  generateBossTexture(scene);
  assert.deepEqual(generated, BOSS_GAZES.flatMap((_, gaze) =>
    Array.from({ length: BOSS_WIGGLE_FRAMES }, (_, phase) => ({
      key: bossFrameKey(phase, gaze), width: 48, height: 48
    }))), 'every wiggle frame for every gaze is generated exactly once');
  assert.ok(writes.every(([x, y, w, h]) => x >= 0 && x < 48 && y >= 0 && y < 48 && w === 1 && h === 1));
  assert.equal(animations.length, 1, 'the looping wiggle animation is registered once');
  assert.equal(animations[0].key, BOSS_WIGGLE_ANIM);
  assert.equal(animations[0].repeat, -1, 'the tentacles keep wiggling');
  const framesPerGaze = BOSS_WIGGLE_FRAMES * BOSS_GAZE_CYCLES;
  assert.equal(animations[0].frames.length, BOSS_GAZE_COUNT * framesPerGaze,
    'each gaze lasts several tentacle waves');
  assert.deepEqual(animations[0].frames.map(frame => frame.key),
    BOSS_GAZES.flatMap((_, gaze) => Array.from({ length: framesPerGaze }, (_, step) =>
      bossFrameKey(step % BOSS_WIGGLE_FRAMES, gaze))),
    'the pupil changes direction every few seconds while the tentacles keep wiggling');
}

// --- The Writhing Maw itself ---------------------------------------------
const { actionCost } = load('src/games/rogue0/timing.ts');
const { Entity } = load('src/games/rogue0/entity.ts', {
  actionCost,
  sfx: { death() {} },
  actorOriginY: () => 0.5,
  worldDepth: () => 0,
  forgetInspectedEntity: () => {},
  tickStatusEffects: () => {},
  CURSE_NAMES: {},
  CURSE_FLAVOR: {}
});
Entity.prototype.init = function(context, x, y) {
  Object.assign(this, { context, x, y, sprite: context.makeTestSprite?.(x, y) });
};
const dungeonStub = { getCurrentLevel: () => Array.from({ length: 9 }, () => Array(9).fill(0)), log() {} };
const Monster = load('src/games/rogue0/monsters/monster.ts', {
  Entity, actorOrigin,
  enemyTurn() {},
  enemyCanSeePlayer() {},
  dungeon: dungeonStub,
  Gold: class { constructor() {} },
  stashChasmFallen: () => false,
  Phaser: { Math: { Between: () => 8 } }
}).default;
const Boss = load('src/games/rogue0/monsters/boss.ts', {
  Monster, dungeon: dungeonStub, PotionOfHealing: class {},
  createCrippledEffect: () => ({ id: 'crippled' }),
  createWeakenedEffect: () => ({ id: 'weakened' }),
  BOSS_TEXTURE, BOSS_WIGGLE_ANIM, generateBossTexture
});
const { BOSS_ARENA_DORMANCY } = Boss;
{
  const context = { entities: [], messages: [], visibleTiles: new Set(), player: { x: 40, y: 46 } };
  const boss = new Boss.default(context, 40, 30);
  assert.equal(boss.name, 'The Writhing Maw');
  assert.equal(boss.textureKey, BOSS_TEXTURE, 'the Writhing Maw uses the generated blob texture, not the atlas');
  assert.equal(boss.spriteFrame, 0, 'the generated blob is a single frame');
  assert.equal(boss.sleeping, true, 'the Writhing Maw starts asleep');
  assert.equal(boss.sleepTurnsRemaining, BOSS_ARENA_DORMANCY,
    'dormancy outlasts a walk across the arena');
  assert.ok(BOSS_ARENA_DORMANCY >= 100, 'the hero can cross the hall before the blob stirs');
  assert.equal(boss.flying, true, 'the Writhing Maw floats instead of walking into traps');
  assert.equal(boss.isFlying, true, 'pathfinding sees it as airborne');
  assert.equal(boss.movementSpeed, 0.8, 'the Writhing Maw hovers slowly');
  assert.equal(actionCost(boss, 'move'), 1.25, 'each step costs a quarter turn extra');
  assert.ok(boss.spriteScale > 1, 'the blob is scaled up beyond the 16px monsters');
  assert.deepEqual(boss.footprint, { width: 3, height: 3, originX: 1, originY: 1 },
    'the scaled Writhing Maw owns a centre-anchored 3x3 footprint');
  assert.equal(boss.healthPoints, 120, 'the Writhing Maw has the new minimum health even outside boss floors');
  boss.takeDamage(1);
  assert.equal(boss.sleeping, false, 'any wound wakes it');
}

// Terror and freeze immunity survive restoration without running the boss
// constructor. Other debuffs, including the separate frost slow, still work.
// Push immunity shares the prototype-getter pattern (its functional effect on
// the blast wand and knockback is covered in test-rogue0-wand-blast.mjs).
{
  const { applyEffect, createTerrifiedEffect, createWeakenedEffect, createFrozenEffect,
    createChilledEffect, hasEffect } = load('src/games/rogue0/effects.ts');
  const frostTiles = [];
  const messages = [];
  const removed = [];
  const ScrollOfTerror = load('src/games/rogue0/items/ScrollOfTerror.ts', {
    Entity, applyEffect, createTerrifiedEffect,
    dungeon: { log: (_context, message) => messages.push(message) },
    removeEntity: (_context, entity) => removed.push(entity)
  }).default;
  const context = {
    entities: [], messages: [], visibleTiles: new Set(['10,10']),
    onFrostTerrain: (x, y) => frostTiles.push([x, y]),
    player: { x: 10, y: 14, removeItem: item => removed.push(item) }
  };
  const boss = new Boss.default(context, 10, 10);
  const restored = Object.assign(Object.create(Boss.default.prototype), boss, { effects: [] });
  for (const writhingMaw of [boss, restored]) {
    assert.equal(writhingMaw.terrorImmune, true);
    assert.equal(writhingMaw.pushImmune, true, 'push immunity also survives restoration');
    applyEffect(writhingMaw, createTerrifiedEffect(4));
    assert.equal(hasEffect(writhingMaw, 'terrified'), false, 'boss rejects terror at effect application');
    applyEffect(writhingMaw, createFrozenEffect());
    applyEffect(writhingMaw, createChilledEffect());
    assert.equal(hasEffect(writhingMaw, 'frozen'), false, 'frost cannot cost the Maw an action');
    assert.equal(hasEffect(writhingMaw, 'chilled'), true, 'frost can still slow the Maw');
    assert.deepEqual(frostTiles.pop(), [10, 10], 'immunity does not protect nearby water');
    applyEffect(writhingMaw, createWeakenedEffect(3));
    assert.equal(hasEffect(writhingMaw, 'weakened'), true, 'immunity does not block other debuffs');
    context.entities = [writhingMaw];
    const scroll = new ScrollOfTerror(context);
    scroll.equip();
    assert.equal(hasEffect(writhingMaw, 'terrified'), false, 'scroll cannot terrify a boss');
    assert.equal(messages.at(-1), 'The Writhing Maw is immune to terror!');
    assert.deepEqual(removed.slice(-2), [scroll, scroll], 'immune targets still consume the scroll');
  }
  const enemy = new Entity();
  enemy.init(context, 10, 10);
  enemy.name = 'Ordinary enemy';
  assert.equal(enemy.pushImmune, false, 'ordinary enemies remain pushable');
  enemy.healthPoints = 5;
  const makeTarget = x => {
    const target = new Entity();
    target.init(context, x, 14);
    target.healthPoints = 5;
    return target;
  };
  const edge = makeTarget(25), beyond = makeTarget(26), decoy = makeTarget(12), dead = makeTarget(13);
  edge.name = 'Hidden target';
  edge.wakeUp = () => { edge.awake = true; };
  decoy.isDecoy = true;
  dead.healthPoints = 0;
  context.entities = [boss, enemy, edge, beyond, decoy, dead];
  const areaScroll = new ScrollOfTerror(context);
  const before = removed.length;
  areaScroll.equip();
  assert.deepEqual(removed.slice(before), [areaScroll, areaScroll], 'consume only one scroll for the crowd');
  assert.equal(edge.awake, true);
  assert.equal(edge.effects.find(effect => effect.id === 'terrified').duration, 12, 'unseen target at 15 tiles');
  assert.ok(!messages.some(message => message.includes(edge.name)), 'no disclosure of hidden targets');
  for (const excluded of [boss, beyond, decoy, dead]) assert.equal(hasEffect(excluded, 'terrified'), false);
  assert.equal(hasEffect(enemy, 'terrified'), true, 'ordinary enemies remain vulnerable');
  assert.equal(enemy.effects.find(effect => effect.id === 'terrified').duration, 12);
  assert.equal(messages.at(-1), 'Ordinary enemy is struck with terror!');
}

// The actual Boss.init path, both fresh and restored, draws exactly the body
// bounds. A sprite double models Phaser's size/origin math without WebGL.
{
  const context = {
    makeTestSprite(x, y) {
      return {
        x: x * 16, y: y * 16, width: BOSS_TEXTURE_SIZE, height: BOSS_TEXTURE_SIZE,
        setScale(scale) { this.displayWidth = this.width * scale; this.displayHeight = this.height * scale; },
        setDisplaySize(w, h) { this.displayWidth = w; this.displayHeight = h; },
        setOrigin(x, y) { this.originX = x; this.originY = y; },
        play(key) { this.animation = key; },
        getBounds() {
          return { x: this.x - this.originX * this.displayWidth,
            y: this.y - this.originY * this.displayHeight,
            width: this.displayWidth, height: this.displayHeight };
        }
      };
    }
  };
  const boss = new Boss.default(context, 10, 10);
  const expected = { x: 9 * 16, y: 9 * 16, width: 48, height: 48 };
  assert.deepEqual(boss.sprite.getBounds(), expected, 'fresh boss art exactly matches its 3x3 body');
  assert.equal(boss.sprite.animation, BOSS_WIGGLE_ANIM,
    'the Writhing Maw starts the looping tentacle wiggle');
  assert.equal(boss.range(), 0, 'the Writhing Maw still has no ranged attack');
  for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
    assert.equal(bodyDistance(boss, { x: 10 + dx * 2, y: 10 + dy * 2 }), 1,
      'melee adjacency still starts immediately outside the drawn body');
    assert.equal(bodyDistance(boss, { x: 10 + dx * 3, y: 10 + dy * 3 }), 2,
      'an empty tile between hero and body is still outside melee reach');
  }
  // Save restoration bypasses the constructor and can carry the old scale.
  const restored = Object.assign(Object.create(Boss.default.prototype), boss,
    { sprite: undefined, spriteScale: 1.5 });
  restored.init(context, 10, 10);
  assert.deepEqual(restored.sprite.getBounds(), expected, 'old saves get the corrected size and origin');
  restored.init(context, 14, 12);
  assert.deepEqual(restored.sprite.getBounds(), { x: 13 * 16, y: 11 * 16, width: 48, height: 48 },
    'floor re-entry retains the footprint alignment without accumulating offsets');
}

// --- Scene wiring -----------------------------------------------------------
{
  const sceneSource = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
  assert.match(sceneSource, /generateBossTexture\(this\)/,
    'resumed boss floors rebuild the generated blob texture');
  assert.match(sceneSource, /this\.bossArena = generated\.bossArena/,
    'the scene keeps the arena centre the map reported');
  assert.match(sceneSource, /const spawn = generated\.spawn \?\?/,
    'the arena decides where the hero enters');
  assert.match(sceneSource, /new Boss\(context, cell\.x, cell\.y\)/,
    'the Writhing Maw is placed by the floor spawner');
  // Exercise the scene's actual actor-sorting block without booting Phaser.
  const sorting = sceneSource.split('// Use interpolated sprite positions')[1]
    .split('// Animate the Warrior after sorting actors.')[0];
  const updateActors = new Function('worldDepth', sorting.slice(sorting.indexOf('    //')));
  const makeSprite = (y, alpha, size = 16) => ({
    x: 0, y, alpha, depth: 0,
    getBounds() { return { x: this.x, y: this.y - size + 16, width: size, height: size }; },
    setDepth(depth) { this.depth = depth; },
    setAlpha(value) { this.alpha = value; },
  });
  for (const size of [16, 48]) {
    for (const y of [-16, 0, 16, 64]) {
      for (const alpha of [1, 0.4, 0.7]) {
        const player = { type: 'player', sprite: makeSprite(0, 1) };
        const monster = { type: 'enemy', sprite: makeSprite(y, alpha, size) };
        updateActors.call({ context: { player, entities: [player, monster] } }, worldDepth);
        assert.equal(monster.sprite.alpha, alpha,
          'ordinary and boss monsters retain opacity/effect alpha regardless of hero position');
        assert.equal(monster.sprite.depth, worldDepth(y, 'actor'), 'ground-contact ordering is preserved');
        assert.equal(player.sprite.alpha, 1, 'the hero stays opaque too');
      }
    }
  }
}

console.log('Rogue0 boss arena: five distinct per-floor halls (pillared rotunda, wand factory, octagonal sanctum, cruciform vault, throne hall), sleeping Writhing Maw, entrance/exit placement, hidden room, anchoring and sixteen black wiggling tentacles passed');
