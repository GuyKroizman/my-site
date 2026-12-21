import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('vision');
import assert from 'node:assert/strict';

import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
const tiles = load('src/games/rogue0/tiles.ts');
const { computeFOV, hasLineOfSight, resolveVision } = load('src/games/rogue0/fov.ts', tiles);
const map = Array.from({ length: 31 }, () => Array(31).fill(0));
const sees = (x, y) => computeFOV(map, 15, 15).has(`${x},${y}`);
assert.ok(sees(23, 15));
assert.ok(!sees(24, 15));
assert.ok(!sees(23, 23), 'Euclidean radius excludes distant diagonal');
assert.deepEqual([...computeFOV(map, 15, 15, 0)], ['15,15']);
assert.equal(hasLineOfSight(map, -1, 0, 0, 0), false);

map[15][17] = 1;
assert.ok(sees(17, 15), 'opaque endpoint is visible');
assert.ok(!sees(18, 15), 'wall blocks tiles behind it');
map[15][17] = 0;
for (const feature of ['door', 'grass']) {
  tiles.setFeature(17, 15, feature);
  assert.ok(sees(17, 15), `${feature} is visible`);
  assert.ok(!sees(18, 15), `${feature} blocks sight through it`);
  tiles.clearAllFeatures();
}
// Tall grass severs every sight line that crosses it: floors, walls and closed
// doors behind a patch stay hidden. The grass tile itself remains visible.
map[15][19] = 1;
tiles.setFeature(17, 15, 'grass');
assert.ok(!sees(19, 15), 'wall past grass is hidden');
assert.ok(!sees(18, 15), 'floor between grass and that wall stays hidden');
assert.ok(!hasLineOfSight(map, 15, 15, 19, 15), 'no sight endpoint past grass');
tiles.setFeature(16, 15, 'grass');
assert.ok(!sees(19, 15), 'a thick patch of grass hides the wall behind it');
tiles.clearAllFeatures();
tiles.setFeature(18, 15, 'door');
assert.ok(sees(18, 15), 'a closed door is visible');
assert.ok(!sees(19, 15), 'a closed door hides the wall behind it');
tiles.clearAllFeatures();
tiles.setFeature(17, 15, 'grass');
map[15][18] = 1;
assert.ok(!sees(19, 15), 'a wall mid-line still hides the wall behind it');
map[15][18] = 0;
map[15][19] = 0;
tiles.clearAllFeatures();
// An observer standing in grass sees the adjacent ring and nothing beyond it.
tiles.setFeature(15, 15, 'grass');
assert.ok(sees(15, 16) && sees(16, 16) && sees(14, 14), 'grass occupant still sees adjacent tiles');
assert.ok(!sees(15, 17), 'grass occupant cannot see past its own tile');
assert.ok(!sees(17, 15), 'grass occupant has no long-range sight');
assert.ok(!hasLineOfSight(map, 15, 15, 17, 15), 'sight cannot leave grass at range');
assert.ok(hasLineOfSight(map, 15, 15, 15, 16), 'adjacent sightline still works from grass');
assert.ok(computeFOV(map, 15, 15, 8, true).has('22,15'), 'Magical Sight ignores grass');
tiles.clearAllFeatures();
tiles.setFeature(17, 15, 'door');
tiles.setDoorState(17, 15, 'open');
assert.ok(sees(18, 15), 'opening a door restores sight');
tiles.setFeature(17, 15, 'door', { blocksSight: false, door: 'closed' });
assert.ok(sees(18, 15), 'transparent closed door passes light');
assert.ok(tiles.isBlocking(17, 15), 'transparent closed door still blocks movement');
tiles.setFeature(17, 15, 'chasm');
assert.ok(sees(18, 15), 'chasm is transparent');
assert.ok(tiles.isBlocking(17, 15));
tiles.clearAllFeatures();

// A doorway in a solid wall produces angular shadows at its jambs.
for (let y = 0; y < 31; y++) map[y][17] = y === 15 ? 0 : 1;
assert.ok(sees(20, 15), 'see straight through doorway');
assert.ok(!sees(18, 13), 'doorway jamb hides adjacent room corner');
for (let x = 12; x <= 20; x++) {
  for (let y = 12; y <= 20; y++) {
    // Expansive wall faces are visible endpoints, not valid observer cells.
    if (map[y][x] === 0) assert.equal(hasLineOfSight(map, 15, 15, x, y), hasLineOfSight(map, x, y, 15, 15), 'floor LOS is reciprocal');
  }
}
// Shadow geometry must not depend on which compass direction faces a door.
{
let rotated = Array.from({ length: 7 }, () => Array(7).fill(0));
rotated[2] = [1, 1, 1, 0, 1, 1, 1];
rotated[4][1] = 1;
let observer = [2, 3];
let expected = computeFOV(rotated, ...observer, 6);
for (let turn = 0; turn < 4; turn++) {
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    if (rotated[y][x] === 0) {
      assert.equal(hasLineOfSight(rotated, ...observer, x, y), hasLineOfSight(rotated, x, y, ...observer), 'shadowcasting is reciprocal between floor observers');
    }
  }
  rotated = rotated[0].map((_, y) => rotated.map(row => row[y]).reverse());
  observer = [6 - observer[1], observer[0]];
  expected = new Set([...expected].map(key => { const [x, y] = key.split(',').map(Number); return `${6 - y},${x}`; }));
  assert.deepEqual(computeFOV(rotated, ...observer, 6), expected, 'shadowcasting rotates consistently through every quadrant');
}
}
assert.deepEqual(computeFOV(map, -1, 0, 8), new Set(), 'invalid observer returns no visible tiles');
const vision = resolveVision({ magicalSight: true, dark: true });
assert.equal(vision.radius, 12);
assert.ok(computeFOV(map, 15, 15, vision.radius, vision.ignoreObstacles).has('20,13'), 'magical sight ignores walls');
assert.equal(resolveVision().radius, 8);
assert.equal(resolveVision({ dark: true }).radius, 4);
assert.equal(resolveVision({ dark: true, torch: true }).radius, 8);
assert.equal(resolveVision({ magicalSight: true, blinded: true }).radius, 0);
assert.equal(resolveVision({ magicalSight: true, blinded: true }).ignoreObstacles, false);
assert.equal(resolveVision({ mindVision: true, blinded: true }).mindVision, true, 'mind sense is separate from optical sight');
const ordinary = computeFOV(map, 15, 15, resolveVision().radius);
const mind = computeFOV(map, 15, 15, resolveVision({ mindVision: true }).radius);
assert.deepEqual(mind, ordinary, 'mind vision never reveals extra terrain');
const effects = load('src/games/rogue0/effects.ts', { ...tiles, spawnEntityFloatingText() {} });
const context = { simulationTime: 0, messages: [] };
const hero = { name: 'Hero', effects: [], accuracy: 100, context };
for (const factory of [effects.createTorchEffect, effects.createMagicalSightEffect,
  effects.createMindVisionEffect, effects.createBlindedEffect]) {
  const effect = factory(1);
  effects.applyEffect(hero, effect);
  assert.ok(effects.hasEffect(hero, effect.id));
  context.simulationTime++;
  effects.tickEffects(hero, context);
  assert.ok(!effects.hasEffect(hero, effect.id), 'vision buffs expire on world time, including while waiting');
}
assert.equal(hero.accuracy, 100, 'blindness restores accuracy');
// Grass hides occupants, not the terrain endpoint. All detection uses the
// same distance rule; mind-vision reveal tiles remain separate from optical targeting.
tiles.clearAllFeatures();
const clearing = Array.from({ length: 9 }, () => Array(9).fill(0));
const sight = load('src/games/rogue0/fov.ts', tiles);
for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
  tiles.setFeature(4 + dx, 4 + dy, 'grass');
  const fov = sight.computeFOV(clearing, 4, 4);
  assert.ok(fov.has(`${4 + dx},${4 + dy}`), 'adjacent grass remains visible');
  for (const side of [-1, 1]) {
    const x = 4 + dx - dy * side, y = 4 + dy + dx * side;
    assert.ok(fov.has(`${x},${y}`), 'see one tile to either side of the adjacent grass');
    assert.ok(sight.canSee(clearing, 4, 4, x, y, 8), 'targeting agrees with grass-side visibility');
    assert.ok(sight.hasLineOfSight(clearing, x, y, 4, 4), 'grass-side sight stays reciprocal');
  }
  assert.ok(!fov.has(`${4 + 2 * dx},${4 + 2 * dy}`), 'grass still hides tiles directly behind it');
  tiles.clearAllFeatures();
}
tiles.setFeature(5, 4, 'grass');
tiles.setFeature(4, 5, 'grass');
assert.ok(sight.hasLineOfSight(clearing, 4, 4, 5, 5), 'adjacent diagonal cells remain visible between grass corners');
tiles.clearAllFeatures();
clearing[4][5] = 1;
assert.ok(sight.hasLineOfSight(clearing, 4, 4, 5, 5), 'shadowcasting sees adjacent diagonal floor beside a wall');
clearing[4][5] = 0;

const { fogFeatherRects } = load('src/games/rogue0/rendering.ts');
// Scene0 creates exploration rows lazily; new floors have holes before and
// between discovered rows. Saved/restored arrays can contain nulls instead.
const sparseSeen = [];
sparseSeen[3] = [];
sparseSeen[3][2] = true;
sparseSeen[6] = [];
sparseSeen[6][4] = true;
const denseSeen = Array.from({ length: 7 }, () => Array(5).fill(false));
denseSeen[3][2] = denseSeen[6][4] = true;
assert.deepEqual(fogFeatherRects(sparseSeen), fogFeatherRects(denseSeen), 'sparse exploration matches a dense map');
assert.deepEqual(fogFeatherRects(JSON.parse(JSON.stringify(sparseSeen))), fogFeatherRects(denseSeen), 'restored null rows remain unexplored');
assert.deepEqual(fogFeatherRects([]), [], 'fresh empty exploration is safe');
assert.equal(0 in sparseSeen, false, 'rendering does not fill undiscovered rows');
const explored = [[false, false, false], [false, true, false], [false, false, false]];
const edges = fogFeatherRects(explored);
assert.equal(edges.length, 20, 'five fade bands on each exposed edge');
for (const edge of edges) {
  assert.ok(edge.x >= 16 && edge.y >= 16 && edge.x + edge.width <= 32 && edge.y + edge.height <= 32,
    'fog feather never exposes any part of unknown cells');
  assert.ok(edge.alpha > 0 && edge.alpha < 1);
}
assert.ok(edges[0].alpha > edges[4].alpha, 'fade gets lighter toward the explored interior');
assert.deepEqual(fogFeatherRects([[false]]), [], 'unexplored map has no transparent fringes');
assert.deepEqual(explored, [[false, false, false], [false, true, false], [false, false, false]], 'visual feather never changes exploration');

tiles.setFeature(4, 4, 'grass');
assert.ok(sight.computeFOV(clearing, 1, 4).has('4,4'));
assert.ok(!sight.canSee(clearing, 1, 4, 4, 4, 8));
assert.ok(sight.canSee(clearing, 3, 4, 4, 4, 8));
assert.ok(tiles.isGrassConcealed(4, 4, 1, 4));
assert.ok(!tiles.isGrassConcealed(4, 4, 3, 3), 'diagonal adjacency reveals');
// Grass between two actors severs sight at range, even without concealment.
tiles.setFeature(3, 4, 'grass');
assert.ok(!sight.canSee(clearing, 2, 4, 4, 4, 8), 'grass between actors blocks ranged targeting');
assert.ok(sight.canSee(clearing, 3, 4, 4, 4, 8), 'you see into the grass tile beside you');
tiles.clearFeature(3, 4);
const ai = load('src/games/rogue0/ai.ts', {
  ...sight, tiles, hasEffect: () => false, dungeon: { getCurrentLevel: () => clearing }
});
const ambusher = { type: 'player', x: 4, y: 4, attack: () => 4, effects: [], accuracy: 100 };
const guard = { type: 'enemy', name: 'Guard', x: 1, y: 4, visionRadius: 8,
  awareOfPlayer: true, protection: () => 0, evasion: 0, effects: [], resistance: {}, vulnerability: {} };
const coverContext = { player: ambusher, currentLevel: clearing, visibleTiles: new Set(['4,4']),
  messages: [] };
guard.context = ambusher.context = coverContext;
assert.ok(!ai.enemyCanSeePlayer(guard), 'grass breaks current awareness');
const combat = load('src/games/rogue0/combat.ts', { ...sight, tiles, ...effects });
assert.ok(combat.isSurpriseAttack(coverContext, ambusher, guard));
const coverAttack = combat.resolveAttack(coverContext, ambusher, guard);
assert.ok(coverAttack.surprise, 'first attack from cover lands as an ambush');
assert.equal(tiles.getFeature(4, 4), 'grass', 'attacking never clears grass cover');
assert.ok(!ai.enemyCanSeePlayer(guard), 'grass keeps concealing its occupant after the attack');
// Cover is no longer consumed, so concealment keeps its ambush value for as
// long as the defender cannot see the attacker through the blades.
assert.ok(combat.isSurpriseAttack(coverContext, ambusher, guard), 'standing in cover stays concealed');
guard.x = 3;  // Adjacent: grass reveals its occupant, so no ambush from cover.
assert.ok(!combat.isSurpriseAttack(coverContext, ambusher, guard), 'adjacent attackers gain nothing from grass');
const Hero = load('src/games/rogue0/classes/basicHero.ts', {
  Entity: class {}, ...tiles, dungeon: { inspectTile: () => 'Tall grass' }
}).default;
const hidden = { type: 'enemy', x: 4, y: 4, sprite: {} };
const observer = Object.assign(Object.create(Hero.prototype), { x: 1, y: 4,
  context: { visibleTiles: new Set(['4,4']), entities: [hidden] } });
tiles.setFeature(4, 4, 'grass');
observer.inspectTile(4, 4);
assert.equal(observer.context.inspectedEntity, undefined);
assert.equal(observer.context.inspectedTerrain, 'Tall grass');
// Loot uses the same inspection guard as actors.
hidden.type = 'item';
observer.inspectTile(4, 4);
assert.equal(observer.context.inspectedEntity, undefined);
hidden.type = 'enemy';
observer.x = 3;
observer.inspectTile(4, 4);
assert.equal(observer.context.inspectedEntity, hidden);
tiles.clearAllFeatures();
console.log('Rogue0 vision geometry, terrain, grass concealment/ambush/targeting, modifiers and effect expiry passed');
