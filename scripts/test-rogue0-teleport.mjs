import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('teleport');
import assert from 'node:assert/strict';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { createGameContext } from '../src/games/rogue0/context.ts';
import { terrainFor } from '../src/games/rogue0/terrain.ts';

const dungeon = loadLogic('src/games/rogue0/dungeon.ts', { terrainFor }).default;
const Scroll = loadLogic('src/games/rogue0/items/ScrollOfTeleport.ts', {
  dungeon, Entity: class { init(context) { this.context = context; } }, removeEntity() {},
}).default;
const context = createGameContext();
const terrain = terrainFor(context);
const heard = [];
context.onSound = id => heard.push(id);
let spent = 0;
const player = context.player = { x: 0, y: 2, type: 'player', healthPoints: 10, removeItem() { spent++; } };
context.entities = [player];
context.currentLevel = dungeon.currentLevel = [[1, 1], [1, 1], [0, 0]];
function teleport() {
  const before = spent;
  new Scroll(context).equip();
  assert.equal(spent, before + 1, 'each attempt consumes one scroll');
  return [player.x, player.y];
}
// Each test leaves at most one eligible destination, independent of RNG.
for (const feature of ['chasm', 'door', 'portal', 'secretDoor', 'statue', 'glyph']) {
  terrain.setFeature(1, 2, feature, feature === 'door' ? { door: 'closed' } : {});
  assert.deepEqual(teleport(), [0, 2], `cannot teleport onto ${feature}`);
}
terrain.clearAllFeatures();
context.stairsX = 1; context.stairsY = 2;
assert.deepEqual(teleport(), [0, 2], 'exit remains excluded');
context.floor = 10;
context.currentLevel[0][0] = 0; // walkable chamber beyond the gate
context.currentLevel[1][0] = 0;
terrain.setFeature(0, 1, 'gate', { gateHeight: 5 });
assert.deepEqual(teleport(), [0, 2], 'cannot bypass a partially raised gate');
terrain.setFeature(0, 1, 'gate', { gateHeight: 6 });
context.entities.push({ type: 'item', sprite: {}, x: 0, y: 1 });
assert.deepEqual(teleport(), [0, 0], 'unlocked chamber is eligible; occupied gate is not');
assert.deepEqual(heard, ['teleport'], 'only the final, successful scroll warps');
console.log('Rogue0 teleport: scrolls respect blocking features, occupancy, exit and factory gate');
