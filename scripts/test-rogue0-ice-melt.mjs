import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('ice-melt');
import assert from 'node:assert/strict';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';
import { createGameContext } from '../src/games/rogue0/context.ts';
import { terrainFor } from '../src/games/rogue0/terrain.ts';
import { describeTile } from '../src/games/rogue0/tiles.ts';
import { actionCost } from '../src/games/rogue0/timing.ts';
import {
  ICE_MELT_TURNS, ICE_SOLID_TURNS, iceHasMelted, iceMeltStageAt,
  nextIceMeltAt, nextIceMeltEvent, shiftIceMeltTimers, tickIceMelt
} from '../src/games/rogue0/iceMelt.ts';

// --- Pure stage boundaries: 20 solid turns, then 4 melt turns. ---
assert.equal(ICE_SOLID_TURNS, 20);
assert.equal(ICE_MELT_TURNS, 4);
const frozenAt = 10.5;
assert.equal(iceMeltStageAt(frozenAt, frozenAt), 0);
assert.equal(iceMeltStageAt(frozenAt, frozenAt + 19.999), 0, 'solid until 20 turns');
assert.equal(iceMeltStageAt(frozenAt, frozenAt + 20), 1, 'first melt turn starts at 20');
assert.equal(iceMeltStageAt(frozenAt, frozenAt + 21.5), 2);
assert.equal(iceMeltStageAt(frozenAt, frozenAt + 22), 3);
assert.equal(iceMeltStageAt(frozenAt, frozenAt + 23.999), 4, 'last melt turn is still melting, not gone');
assert.equal(iceHasMelted(frozenAt, frozenAt + 23.999), false);
assert.equal(iceHasMelted(frozenAt, frozenAt + 24), true, 'water once the 4 melt turns pass');
assert.equal(iceMeltStageAt(undefined, 100), 0, 'legacy ice starts solid');
assert.equal(iceHasMelted(undefined, 100), false, 'legacy ice never melts without a stamp');
assert.equal(nextIceMeltAt(frozenAt, frozenAt), frozenAt + 20);
assert.equal(nextIceMeltAt(frozenAt, frozenAt + 20), frozenAt + 21);
assert.equal(nextIceMeltAt(frozenAt, frozenAt + 23.5), frozenAt + 24);
assert.equal(nextIceMeltAt(frozenAt, frozenAt + 24), Infinity);
assert.equal(nextIceMeltAt(undefined, frozenAt), Infinity);

// --- Direct ticks on a real terrain store. ---
function setup(time = 0) {
  const ctx = createGameContext();
  ctx.simulationTime = time;
  ctx.currentLevel = Array.from({ length: 5 }, () => Array(5).fill(0));
  return { ctx, tiles: terrainFor(ctx) };
}
{
  const { ctx, tiles } = setup(0.5);
  tiles.setFeature(2, 2, 'ice', { iceFrozenAt: ctx.simulationTime, iceMeltStage: 0 });
  assert.equal(nextIceMeltEvent(ctx), 20.5);
  ctx.simulationTime = 20.49;
  assert.equal(tickIceMelt(ctx), false, 'no change before the melt window');
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, undefined);
  for (const [time, stage] of [[20.5, 1], [21.5, 2], [22.5, 3], [23.5, 4]]) {
    ctx.simulationTime = time;
    assert.equal(tickIceMelt(ctx), true, `stage ${stage} tick reports a visual change`);
    assert.equal(tiles.getFeature(2, 2), 'ice', 'feature stays ice through every melt turn');
    assert.equal(tiles.getTileState(2, 2).iceMeltStage, stage);
    assert.equal(tiles.getTileState(2, 2).iceFrozenAt, 0.5, 'stage ticks keep the freeze clock');
  }
  ctx.simulationTime = 24.49;
  assert.equal(tickIceMelt(ctx), false, 'stage 4 holds for its full turn');
  ctx.simulationTime = 24.5;
  assert.equal(tickIceMelt(ctx), true);
  assert.equal(tiles.getFeature(2, 2), 'water', 'melt completes back to water');
  assert.equal(tiles.getTileState(2, 2).iceFrozenAt, undefined, 'melted tiles drop the ice clock');
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, undefined);
  assert.equal(nextIceMeltEvent(ctx), Infinity);

  // Re-freezing the meltwater starts a fresh 20+4 clock.
  tiles.setFeature(2, 2, 'ice', { iceFrozenAt: 24.5, iceMeltStage: 0 });
  ctx.simulationTime = 44.49;
  tickIceMelt(ctx);
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, undefined, 'refrozen ice is solid again');
  // A bare re-set (stage-tick style callers) must not reset the clock.
  tiles.setFeature(2, 2, 'ice');
  assert.equal(tiles.getTileState(2, 2).iceFrozenAt, 24.5);
}

// --- Legacy ice (pre-melt saves) gets stamped on its first tick. ---
{
  const { ctx, tiles } = setup(7.5);
  tiles.setFeature(1, 1, 'ice');
  assert.equal('iceFrozenAt' in tiles.getTileState(1, 1), false, 'bare ice snapshots carry no clock');
  assert.equal(nextIceMeltEvent(ctx), 8, 'legacy ice schedules a light per-turn check');
  assert.equal(tickIceMelt(ctx), false, 'stamping is not a visible change');
  assert.equal(tiles.getTileState(1, 1).iceFrozenAt, 7.5);
  assert.equal(nextIceMeltEvent(ctx), 27.5, 'legacy clock starts when first ticked');
  ctx.simulationTime = 27.5;
  assert.equal(tickIceMelt(ctx), true);
  assert.equal(tiles.getTileState(1, 1).iceMeltStage, 1);
}

// --- Time away from the floor pauses the melt clock. ---
{
  const { ctx, tiles } = setup(0.5);
  tiles.setFeature(3, 3, 'ice', { iceFrozenAt: 0.5, iceMeltStage: 0 });
  shiftIceMeltTimers(ctx, 100);
  assert.equal(tiles.getTileState(3, 3).iceFrozenAt, 100.5);
  assert.equal(nextIceMeltEvent(ctx), 120.5);
  shiftIceMeltTimers(ctx, 0);
  shiftIceMeltTimers(ctx, Number.NaN);
  assert.equal(tiles.getTileState(3, 3).iceFrozenAt, 100.5, 'zero/invalid shifts are no-ops');
  ctx.simulationTime = 120.49;
  tickIceMelt(ctx);
  assert.equal(tiles.getTileState(3, 3).iceMeltStage, undefined, 'away time does not count toward the 20');
}

// --- Snapshots round-trip the clock and stage through JSON. ---
{
  const { ctx, tiles } = setup(0);
  tiles.setFeature(1, 2, 'ice', { iceFrozenAt: 3.25, iceMeltStage: 2 });
  tiles.setFeature(2, 2, 'ice');
  const wire = JSON.parse(JSON.stringify(tiles.snapshot()));
  const restored = setup(0);
  restored.tiles.restore(wire);
  assert.deepEqual(JSON.parse(JSON.stringify(restored.tiles.snapshot())), wire);
  assert.equal(restored.tiles.getTileState(1, 2).iceFrozenAt, 3.25);
  assert.equal(restored.tiles.getTileState(1, 2).iceMeltStage, 2);
  assert.match(describeTile(restored.tiles.getTileState(1, 2), false), /20 turns/);
  assert.match(describeTile(restored.tiles.getTileState(1, 2), false), /melts over 4 turns/);
  assert.match(describeTile(restored.tiles.getTileState(1, 2), false), /slows movement/);
}

// --- Real scheduler: waiting drives the whole 20+4 timeline. ---
{
  const ctx = createGameContext();
  ctx.simulationTime = 0.5;
  ctx.currentLevel = Array.from({ length: 5 }, () => Array(5).fill(0));
  const tiles = terrainFor(ctx);
  tiles.setFeature(2, 2, 'ice', { iceFrozenAt: 0.5, iceMeltStage: 0 });
  const player = {
    context: ctx, x: 0, y: 0, type: 'player', name: 'Hero', healthPoints: 20,
    effects: [], movementSpeed: 1, attackDelay: 1, nextActionTime: 0.5, actionReady: false,
    moving: false,
    refresh() {}, tickEffects() {},
    spendTime(action) { this.nextActionTime += actionCost(this, action); this.actionReady = false; },
    turn() {}
  };
  ctx.entities = [player];
  ctx.nextTerrainEvent = () => nextIceMeltEvent(ctx);
  ctx.onTerrainEvent = () => tickIceMelt(ctx);
  const manager = new TurnManager({ hasEffect: () => false, removeEffect() {}, log() {} });
  manager.time = 0.5;
  manager.nextTick = 1;
  manager.reset(ctx.entities, true);

  const wait = () => { player.spendTime('wait'); manager.update(ctx.entities); };
  for (let n = 0; n < 19; n++) wait();
  assert.equal(ctx.simulationTime, 19.5);
  assert.equal(tiles.getFeature(2, 2), 'ice');
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, undefined, 'still solid after 19 waits');
  wait(); // t=20.5, age 20
  assert.equal(tiles.getFeature(2, 2), 'ice');
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, 1);
  wait();
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, 2);
  wait();
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, 3);
  wait(); // t=23.5, age 23: final melt turn
  assert.equal(tiles.getFeature(2, 2), 'ice', 'still ice during the last melt turn');
  assert.equal(tiles.getTileState(2, 2).iceMeltStage, 4);
  wait(); // t=24.5, age 24
  assert.equal(ctx.simulationTime, 24.5);
  assert.equal(tiles.getFeature(2, 2), 'water', 'scheduler melts the tile after 20+4 turns');
  assert.equal(nextIceMeltEvent(ctx), Infinity);
}
console.log('Rogue0 ice melt: 20 solid turns, 4 staged melt turns still ice, melt to water, legacy stamps, away-time pause, snapshots and scheduler integration passed');
