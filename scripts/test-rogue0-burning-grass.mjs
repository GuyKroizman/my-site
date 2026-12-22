import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('burning-grass');
import assert from 'node:assert/strict';
import PF from 'pathfinding';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';
const load = (name, bindings) => loadLogic(`src/games/rogue0/${name}.ts`, bindings);
const tiles = load('tiles');
const fov = load('fov', tiles);
const sfxStub = { step() {}, hit() {}, hurt() {}, deflect() {}, surpriseHit() {}, death() {} };
const { Entity } = load('entity', { actionCost: load('timing').actionCost });
const dungeon = load('dungeon', { PF, tiles, ...fov,
  removeEntity: load('entity', { sfx: sfxStub }).removeEntity,
  hasEffect: (e, id) => e.effects.some(effect => effect.id === id),
  removeEffect: (e, id) => effects.removeEffect(e, id),
  applyEffect: (e, effect) => effects.applyEffect(e, effect),
  createBurningEffect: duration => effects.createBurningEffect(duration),
  createLevitatingEffect: () => effects.createLevitatingEffect(),
  createPoisonedEffect: () => effects.createPoisonedEffect(),
  createFrozenEffect: () => effects.createFrozenEffect(),
  createChilledEffect: duration => effects.createChilledEffect(duration),
  createCrippledEffect: duration => effects.createCrippledEffect(duration),
  createConfusedEffect: () => effects.createConfusedEffect(),
  createStunnedEffect: () => effects.createStunnedEffect(),
  sfx: sfxStub,
}).default;
const effects = load('effects', { dungeon, tiles, spawnEntityFloatingText() {} });

function sprite() {
  return { tint: 0xffffff, setTint(tint) { this.tint = tint; return this; },
    setOrigin() { return this; }, setDepth() { return this; },
    setScale(scale) { this.scale = scale; return this; },
    setPosition() { return this; }, destroy() {} };
}
function sceneStub() {
  return { add: { sprite, particles: () => ({ explode() {}, destroy() {} }) },
    tweens: { add(opts) { opts.onComplete?.(); }, killTweensOf() {} },
    time: { delayedCall() {} } };
}
function makeActor(type, x, y, name = type, healthPoints = 20) {
  return Object.assign(new Entity(), {
    type, x, y, name, healthPoints, maxHealthPoints: healthPoints,
    sprite: sprite(), protection: () => 0,
  });
}
function setup({ actors = [], grass = [], water = [], simulationTime = 0.5 } = {}) {
  tiles.clearAllFeatures();
  const map = Array.from({ length: 9 }, () => Array(9).fill(0));
  dungeon.currentLevel = map;
  dungeon.pathGrid = new PF.Grid(map);
  tiles.applyToPathGrid(dungeon.pathGrid);
  dungeon.diagonalFinder = new PF.AStarFinder({ diagonalMovement: PF.DiagonalMovement.Always });
  for (const [x, y] of grass) tiles.setFeature(x, y, 'grass');
  for (const [x, y] of water) tiles.setFeature(x, y, 'water');
  let refreshes = 0;
  dungeon.onTerrainChanged = () => refreshes++;
  const ctx = {
    entities: actors, messages: [], visibleTiles: new Set(), simulationTime,
    map: { tileToWorldX: x => x * 16, tileToWorldY: y => y * 16 },
    scene: sceneStub(),
    player: actors.find(actor => actor.type === 'player'),
  };
  for (const actor of actors) actor.context = ctx;
  return { ctx, refreshes: () => refreshes };
}

// A stationary burning actor's adjacent (and underfoot) grass catches fire on
// the turn after it catches fire — at its first burning tick, not before —
// and the fire then spreads through the connected patch one tile per turn,
// igniting whoever stands on each tile as it catches.
{
  const burner = makeActor('enemy', 2, 2, 'Burner');
  const bystander = makeActor('enemy', 3, 2, 'Bystander');
  const { ctx } = setup({ actors: [burner, bystander], grass: [[2, 2], [3, 2], [2, 3], [4, 2]] });
  effects.applyEffect(burner, effects.createBurningEffect(9));
  assert.equal(tiles.getFeature(3, 2), 'grass', 'adjacent grass does not burn the turn the actor catches fire');
  assert.equal(tiles.getFeature(2, 2), 'grass', 'underfoot grass does not burn the turn the actor catches fire');
  ctx.simulationTime = 1.49;
  effects.tickEffects(burner, ctx);
  assert.equal(tiles.getFeature(3, 2), 'grass', 'no burn before the first burning tick');
  ctx.simulationTime = 1.5;
  effects.tickEffects(burner, ctx);
  assert.equal(tiles.getFeature(3, 2), undefined, 'adjacent grass catches fire on the turn after');
  assert.equal(tiles.getFeature(2, 2), undefined, 'underfoot grass catches fire on the turn after');
  assert.equal(tiles.getFeature(2, 3), undefined, 'every cardinal neighbour catches fire');
  assert.equal(tiles.getFeature(4, 2), 'grass', 'fire spreads one tile per turn, not through the whole patch at once');
  assert.equal(effects.hasEffect(bystander, 'burning'), true, 'an actor standing on the burning patch catches fire');
  assert.equal(burner.healthPoints, 19, 'the tick still deals its usual burn damage');
  assert.equal(bystander.healthPoints, 20, 'chain ignition invents no extra damage tick');
  ctx.simulationTime = 2.5;
  assert.equal(dungeon.tickGrassFire(ctx), true, 'the next ring catches fire on the following turn');
  assert.equal(tiles.getFeature(4, 2), undefined, 'the next tile along the patch burns a turn later');
  effects.tickEffects(bystander, ctx);
  assert.equal(bystander.healthPoints, 19, 'the chained actor burns on its own next tick');
}

// Grass only diagonally adjacent never catches fire from the burning actor.
{
  const lone = makeActor('enemy', 2, 2, 'Lone');
  const { ctx } = setup({ actors: [lone], grass: [[3, 3]] });
  effects.applyEffect(lone, effects.createBurningEffect(9));
  ctx.simulationTime = 1.5;
  effects.tickEffects(lone, ctx);
  assert.equal(tiles.getFeature(3, 3), 'grass', 'diagonal grass does not catch fire');
}

// A burning actor brushing past grass queues it: stepping in while burning
// neither tramples nor instantly burns the tile, moving on does not save it,
// and it catches fire at the next tick.
{
  const walker = makeActor('enemy', 1, 2, 'Walker');
  const { ctx } = setup({ actors: [walker], grass: [[2, 1], [2, 2]] });
  effects.applyEffect(walker, effects.createBurningEffect(9));
  dungeon.moveEntityTo(ctx, walker, 2, 2);
  assert.equal(tiles.getFeature(2, 2), 'grass', 'a burning actor entering grass does not instantly burn or trample it');
  dungeon.moveEntityTo(ctx, walker, 3, 2);
  assert.equal(tiles.getFeature(2, 1), 'grass', 'grass is still alight-free the turn it is brushed past');
  ctx.simulationTime = 1.5;
  effects.tickEffects(walker, ctx);
  assert.equal(tiles.getFeature(2, 2), undefined, 'grass stepped on while burning catches fire on the turn after');
  assert.equal(tiles.getFeature(2, 1), undefined, 'grass brushed past while burning catches fire even after the actor moves on');
}

// A burning actor that keeps moving burns each turn's new neighbours at the
// tick, through the current-position rule (no queued history needed).
{
  const stayer = makeActor('enemy', 2, 2, 'Stayer');
  const { ctx } = setup({ actors: [stayer], grass: [[5, 2]] });
  // Caught fire far from any grass; teleported beside it the same turn.
  effects.applyEffect(stayer, effects.createBurningEffect(9));
  stayer.x = 4;
  ctx.simulationTime = 1.5;
  effects.tickEffects(stayer, ctx);
  assert.equal(tiles.getFeature(5, 2), undefined, 'grass beside a burning actor at its tick catches fire');
}

// Levitating actors do not ignite grass while airborne, but do once grounded.
{
  const flyer = makeActor('enemy', 2, 2, 'Flyer');
  const { ctx } = setup({ actors: [flyer], grass: [[3, 2]] });
  effects.applyEffect(flyer, effects.createLevitatingEffect(9));
  effects.applyEffect(flyer, effects.createBurningEffect(9));
  ctx.simulationTime = 1.5;
  effects.tickEffects(flyer, ctx);
  assert.equal(tiles.getFeature(3, 2), 'grass', 'a levitating burning actor does not ignite adjacent grass');
  assert.equal(flyer.healthPoints, 19, 'flight does not stop the burn itself');
  effects.removeEffect(flyer, 'levitating');
  ctx.simulationTime = 2.5;
  effects.tickEffects(flyer, ctx);
  assert.equal(tiles.getFeature(3, 2), undefined, 'once grounded, the next tick ignites adjacent grass');
}

// Stepping into water douses the actor and cancels its pending grass burn.
{
  const swimmer = makeActor('player', 1, 2, 'Hero');
  const { ctx } = setup({ actors: [swimmer], grass: [[1, 1], [2, 1]], water: [[2, 2]] });
  effects.applyEffect(swimmer, effects.createBurningEffect(9));
  dungeon.moveEntityTo(ctx, swimmer, 2, 2);
  assert.equal(effects.hasEffect(swimmer, 'burning'), false, 'water douses the burning actor');
  ctx.simulationTime = 1.5;
  effects.tickEffects(swimmer, ctx);
  assert.equal(tiles.getFeature(1, 1), 'grass', 'dousing cancels the pending burn of queued grass');
  assert.equal(tiles.getFeature(2, 1), 'grass', 'a doused actor ignites nothing');
}

// End to end through the real scheduler: time passing after the ignition
// turn — with nobody moving — burns the grass beside the burning monster.
{
  const hero = makeActor('player', 1, 1, 'Hero');
  hero.refresh = () => {};
  hero.turn = function () { this.spendTime('wait'); };
  const monster = makeActor('enemy', 3, 2, 'Monster');
  monster.refresh = () => {};
  monster.turn = function () { this.spendTime('wait'); };
  const { ctx } = setup({ actors: [hero, monster], grass: [[4, 2]], simulationTime: 0 });
  const manager = new TurnManager({
    hasEffect: effects.hasEffect,
    removeEffect: effects.removeEffect,
    log: (context, message) => context.messages.unshift(message),
  });
  manager.reset(ctx.entities);
  effects.applyEffect(monster, effects.createBurningEffect(9));
  assert.equal(tiles.getFeature(4, 2), 'grass', 'grass survives the turn the monster catches fire');
  for (let i = 0; i < 10 && tiles.getFeature(4, 2); i++) manager.update(ctx.entities);
  assert.equal(tiles.getFeature(4, 2), undefined, 'grass beside a burning actor catches fire on a later turn');
  assert.ok(manager.time >= 1, 'the burn waited for a turn to pass');
  assert.ok(monster.healthPoints < 20, 'the monster took its burn damage on schedule');
}
console.log('Rogue0 burning grass: next-turn ignition for stationary, moving, grounded and chained actors, tile-by-tile spread; flight and water exclusions; scheduler integration passed');
