import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('wand-factory-floor');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  isBossFloor, bossSealsFloor, upgradeScrollsForFloor
} from '../src/games/rogue0/progression.ts';
import {
  bossEncounter, isMawFloor, isWandFactoryFloor, hasLivingHostiles
} from '../src/games/rogue0/bossEncounters.ts';
import {
  generateMap, bossArenaRoom, bossArenaWallTiles, floorIsBossArena, factoryGeometry
} from '../src/games/rogue0/mapgen.ts';
import { bossArenaLayout } from '../src/games/rogue0/bossArenas.ts';
import { floorMonsterRoster } from '../src/games/rogue0/monsterBalance.ts';

// --- Boss identity ----------------------------------------------------------
assert.equal(isBossFloor(10), true, 'floor 10 is still a boss floor');
assert.equal(floorIsBossArena(10), true, 'single hall generation is unchanged');
for (const floor of [5, 10, 15, 20, 25]) assert.equal(isBossFloor(floor), true);
assert.equal(isWandFactoryFloor(10), true);
assert.equal(isMawFloor(10), false, 'no Writhing Maw guards the factory');
assert.equal(bossEncounter(10).kind, 'wandFactory');
assert.equal(bossEncounter(10).win, 'factory-gate');
for (const floor of [5, 15, 20, 25]) {
  assert.equal(bossEncounter(floor).kind, 'maw');
  assert.equal(bossEncounter(floor).win, 'boss-slain');
}
assert.equal(bossEncounter(11), undefined);
assert.equal(upgradeScrollsForFloor(10), 0, 'the supply budget is unchanged');

// --- Layout -----------------------------------------------------------------
assert.equal(bossArenaLayout(10).id, 'factory');
assert.deepEqual(bossArenaRoom(80, 50, 10),
  { x: 32, y: 32, w: 16, h: 16, cx: 40, cy: 40 },
  'the factory reuses floor 5’s 16x16 footprint, shifted south for its north corridor');
const room = bossArenaRoom(80, 50, 10);
const walls = bossArenaWallTiles(room, 10);
const wallTiles = new Set(walls.map(w => `${w.x},${w.y}`));
for (const [lx, ly] of [[1, 12], [2, 13], [13, 12], [14, 13]]) {
  assert.equal(wallTiles.has(`${room.x + lx},${room.y + ly}`), true,
    `factory pillar occupies local ${lx},${ly}`);
}
for (const [lx, ly] of [[1, 2], [2, 3], [13, 2], [14, 3]]) {
  assert.equal(wallTiles.has(`${room.x + lx},${room.y + ly}`), false,
    `the factory's north side is open at local ${lx},${ly}`);
}
let span = 0;
for (let x = 3; x < 13; x++) {
  if (!wallTiles.has(`${room.x + x},${room.y + 12}`)) span++;
}
assert.equal(span, 10, 'the south pillars keep the rotunda’s ten-tile central span');

const generated = generateMap(10);
assert.equal(generated.rooms.length, 1, 'the factory is one hall, not a room network');
assert.deepEqual(generated.rooms[0], room);
assert.ok(generated.spawn.y > room.y + room.h / 2, 'the hero enters at the south edge');

// --- North extension: corridor, gate, glyphs, stairs chamber, statue -------
const factory = factoryGeometry(room);
assert.deepEqual(factory.corridor, { x0: 38, x1: 42, y0: 9, y1: 31 },
  'the corridor is 5 wide and 23 long, running north from the hall');
assert.deepEqual(factory.stairs, { x: 40, y: 3 }, 'the stairs sit in the chamber behind the gate');
assert.deepEqual(factory.stairsChamber, { x: 38, y: 2, w: 5, h: 6 },
  'the stairs chamber runs from behind the gate to the far end of the extension');
assert.equal(factory.gateTiles[0].y - factory.stairs.y, 5,
  'the stairs sit five tiles north of the gate row, clear of the tall gate artwork');
assert.deepEqual(generated.stairs, factory.stairs, 'the stated exit is the chamber stairs, not a hall tile');
for (let y = factory.corridor.y0; y <= factory.corridor.y1; y++) {
  for (let x = factory.corridor.x0; x <= factory.corridor.x1; x++) {
    assert.equal(generated.map[y][x], 0, `corridor tile ${x},${y} is carved`);
  }
}
for (let y = factory.stairsChamber.y; y < factory.stairsChamber.y + factory.stairsChamber.h; y++) {
  for (let x = factory.stairsChamber.x; x < factory.stairsChamber.x + factory.stairsChamber.w; x++) {
    assert.equal(generated.map[y][x], 0, `stairs chamber tile ${x},${y} is carved`);
  }
}
for (const tile of [...factory.gateTiles, factory.gateGlyph, ...factory.glyphApproach]) {
  assert.equal(generated.map[tile.y][tile.x], 0, `gate-row tile ${tile.x},${tile.y} is carved floor`);
}
const featureAt = (x, y) => generated.features.find(f => f.x === x && f.y === y);
for (const tile of factory.gateTiles) {
  assert.deepEqual(featureAt(tile.x, tile.y),
    { x: tile.x, y: tile.y, feature: 'gate', gateHeight: 0 },
    `gate tile ${tile.x},${tile.y} starts shut`);
}
assert.equal(featureAt(factory.gateGlyph.x, factory.gateGlyph.y)?.glyphKind, 'gate',
  'the gate glyph stone carries the gate kind');
assert.equal(featureAt(factory.statueGlyph.x, factory.statueGlyph.y)?.glyphKind, 'statue',
  'the statue glyph stone carries the statue kind');
assert.equal(featureAt(factory.statue.x, factory.statue.y)?.statueState, 0,
  'Dwij starts as silent stone');
assert.deepEqual(factory.statue, { x: 35, y: 46 }, 'the statue stands in the hall south-west');
assert.ok(factory.crateTiles.every(tile => generated.map[tile.y][tile.x] === 0),
  'the assembler crate tiles for the gift wands are open floor');
assert.equal(generated.map[factory.distillerTray.y][factory.distillerTray.x], 0,
  'the distiller tray tile is open floor');
const corridorFeatures = generated.features.filter(f =>
  f.y >= factory.corridor.y0 && f.y <= factory.corridor.y1 && f.x >= factory.corridor.x0 && f.x <= 42);
assert.deepEqual(corridorFeatures, [], 'no traps or terrain features sit in the corridor');
assert.ok(generated.secretRoom, 'the hidden gem room is still carved');
assert.ok(!generated.features.some(f => f.feature === 'chasm'), 'no chasm splits the factory');
assert.ok(!generated.features.some(f => f.feature === 'trap' && f.trapKind === 'summon'),
  'nothing summons extra enemies into the encounter');

// Grass only grows in the factory's south half; the north half stays clear.
let southGrass = 0;
for (let i = 0; i < 60; i++) {
  const run = generateMap(10);
  const arena = run.rooms[0];
  const midway = arena.y + arena.h / 2;
  for (const f of run.features) {
    if (f.feature !== 'grass') continue;
    assert.ok(f.y >= midway, `no grass in the factory's north half (found ${f.x},${f.y})`);
    southGrass++;
  }
}
assert.ok(southGrass > 0, 'the factory’s south half still grows grass');

// --- Population -------------------------------------------------------------
const roster = floorMonsterRoster(10);
assert.equal(roster.boss, 0, 'no Writhing Maw');
assert.equal(roster.firePotionThrower, 2);
assert.equal(roster.skeleton, 2);
assert.equal(roster.goblin, 1);
assert.equal(roster.elemental, 2, 'captured fire elements guard the factory');
assert.equal(roster.mimic, 0);
for (const kind of ['frog', 'swarm', 'quloptsh', 'ghoul', 'brute', 'cultist', 'wraith']) {
  assert.equal(roster[kind], 0, `no ${kind} share the factory arena`);
}

// --- No seal: the gate is the lock -------------------------------------------
{
  const context = { floor: 10, bossesSlain: new Set(), entities: [] };
  assert.equal(bossSealsFloor(context), false, 'an untouched factory has no seal');
  context.bossesSlain.add(10);
  assert.equal(bossSealsFloor(context), false, 'a saved flag changes nothing');
  context.entities.push({ type: 'enemy', healthPoints: 4 });
  assert.equal(hasLivingHostiles(context), true);
  assert.equal(bossSealsFloor(context), false, 'live hostiles do not seal the factory — the gate does the locking');
  context.entities = [{ type: 'item', healthPoints: 4 }, { type: 'enemy', healthPoints: 0 },
    { type: 'enemy', healthPoints: 4, isDecoy: true }];
  assert.equal(hasLivingHostiles(context), false, 'items, corpses and decoys are not hostiles');
}

// --- Scene/save wiring -------------------------------------------------------
const scene = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
assert.match(scene, /spawnGroup\(FirePotionThrower, firePotionThrowerCount\)/);
assert.match(scene, /if \(mawFloor\) \{[\s\S]*new Boss\(/,
  'only Maw floors generate a Writhing Maw');
assert.match(scene, /isMawFloor\(floor\) && !this\.context\.entities\.some\(entity => entity instanceof Boss\)/,
  'the legacy auto-clear guard is Maw-only');
assert.match(scene, /!hasLivingHostiles\(this\.context\)[\s\S]*wakeDwijToListening\(\)/,
  'the last factory kill wakes Dwij to listening');
assert.doesNotMatch(scene, /security grid/, 'no security-grid seal or wording remains');
assert.match(scene, /factory hums around you/, 'the factory arrival message names the gate corridor');
assert.match(scene, /createWandFactoryVisuals\(/, 'machines are built on setup');
assert.match(scene, /new PotionOfLiquidFlame\(context, factory\.distillerTray\.x, factory\.distillerTray\.y\)/,
  'the distiller tray holds the first flask');
assert.match(scene, /for \(const tile of factory\.crateTiles\) \{[\s\S]*new WandOfFirebolt\(context, tile\.x, tile\.y\)/,
  'the crate always holds two plain fire wands');
assert.match(scene, /generateFactoryGateTextures\(this\)/, 'gate, glyph and statue art is generated');
assert.match(scene, /updateTargetTelegraphs\(/, 'red borders are drawn each frame');
const persistence = fs.readFileSync('src/games/rogue0/runPersistence.ts', 'utf8');
assert.doesNotMatch(persistence, /legacyFactory/, 'no floor-10 save migration remains');
const saveStorage = fs.readFileSync('src/games/rogue0/saveStorage.ts', 'utf8');
assert.match(saveStorage, /rogue0\.run\.v2/, 'runs save under the v2 key');
assert.match(saveStorage, /version: 2/, 'run saves are version 2');

console.log('Wand Factory: boss identity, 16x16 hall, sparse roster, gate-locked exit and scene wiring passed');
