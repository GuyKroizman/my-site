import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('gas');
import assert from 'node:assert/strict';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
const load = (name, bindings) => loadLogic(`src/games/rogue0/${name}.ts`, bindings);
const tiles = load('tiles');
const effects = load('effects', { spawnEntityFloatingText() {} });
const gas = load('gas', { ...tiles, ...effects });
const { actionCost } = load('timing');
const dungeon = load('dungeon', { tiles, ...effects, sfx: { step() {} } }).default;
const manager = new TurnManager({ log: dungeon.log, ...effects });
const map = Array.from({ length: 7 }, () => Array(7).fill(0));
function setup() {
  tiles.clearAllFeatures(); dungeon.currentLevel = map.map(row => [...row]);
  const ctx = { entities: [], messages: [], visibleTiles: new Set(['2,2']), simulationTime: 0.5 };
  ctx.currentLevel = dungeon.currentLevel;
  ctx.onCreatePoisonGas = (x, y, source) => gas.createPoisonGas(ctx, dungeon.currentLevel, x, y, source);
  ctx.onGasContact = actor => gas.exposeToGas(ctx, actor);
  ctx.nextTerrainEvent = () => gas.nextGasEvent(ctx);
  ctx.onTerrainEvent = () => gas.tickGas(ctx);
  dungeon.context = ctx;
  return ctx;
}
function actor(ctx, x, y, type = 'enemy', hp = 20) {
  const e = { context: ctx, x, y, type, name: type, healthPoints: hp, effects: [],
    movementSpeed: 1, attackDelay: 1, nextActionTime: 0.5, actionReady: false,
    takeDamage(n) { this.healthPoints -= n; }, refresh() {},
    tickEffects() {
      effects.tickEffects(this, ctx);
      if (this.healthPoints <= 0) ctx.entities.splice(ctx.entities.indexOf(this), 1);
    },
    spendTime(action) { this.nextActionTime += actionCost(this, action); this.actionReady = false; },
    turn() { if (type !== 'player') this.spendTime('wait'); }
  };
  ctx.entities.push(e); return e;
}
function cloudAt(ctx, x, y) {
  return ctx.poisonClouds?.find(c => c.x === x && c.y === y);
}
{
  const ctx = setup();
  const target = actor(ctx, 2, 2), flyer = actor(ctx, 3, 2);
  flyer.effects.push({ id: 'levitating', duration: 10, manualExpiry: true });
  const item = actor(ctx, 2, 3, 'item'), corpse = actor(ctx, 2, 3, 'enemy', 0);
  tiles.setFeature(2, 2, 'water'); tiles.setFeature(3, 2, 'grass');
  tiles.setFeature(1, 2, 'door', { door: 'closed' }); dungeon.currentLevel[1][2] = 1; // wall at (2,1)

  assert.equal(ctx.onCreatePoisonGas(2, 2), 1);
  assert.equal(tiles.getFeature(2, 2), 'water'); assert.equal(tiles.getFeature(3, 2), 'grass');
  assert.equal(dungeon.inspectTileInfo(3, 2).background, true, 'grass is only scenery for an occupant');
  assert.equal(dungeon.inspectTileInfo(1, 2).background, false, 'doors stay notable');
  assert.equal(dungeon.inspectTileInfo(2, 2).background, false, 'poison gas makes water worth inspecting');
  assert.equal(effects.hasEffect(target, 'poisoned'), true);
  assert.equal(effects.hasEffect(flyer, 'poisoned'), false, 'only the impact tile is covered at first');
  assert.equal(effects.hasEffect(item, 'poisoned'), false); assert.equal(corpse.effects.length, 0);
  assert.equal(ctx.poisonClouds.length, 1);
  assert.ok(cloudAt(ctx, 2, 2), 'impact tile is the seed cloud');
  assert.ok(!ctx.poisonClouds.some(c => c.x === 3 && c.y === 3), 'no diagonal gas');
  assert.match(dungeon.inspectTile(2, 2), /Poison gas/);
  assert.equal(ctx.onCreatePoisonGas(1, 2), 0, 'closed-door impact cannot leak gas through it');

  const phase = target.effects[0].nextTick;
  for (let n = 0; n < 5; n++) { ctx.simulationTime += 0.1; ctx.onGasContact(target); }
  assert.equal(target.effects[0].nextTick, phase, 'fast movement cannot defer poison damage');

  ctx.simulationTime = 1.5;
  target.tickEffects(); gas.tickGas(ctx);
  assert.equal(target.healthPoints, 19);
  assert.equal(target.effects[0].duration, 2, 'pulse sustains poison after damage tick');
  assert.equal(effects.hasEffect(flyer, 'poisoned'), true, 'expansion covers the open cardinal neighbor');
  assert.equal(ctx.poisonClouds.length, 3, 'first expansion adds the two open neighbors');
  assert.ok(cloudAt(ctx, 3, 2), 'grass does not block gas');
  assert.ok(cloudAt(ctx, 2, 3), 'open floor neighbor is covered');
  assert.ok(!ctx.poisonClouds.some(c => c.x === 3 && c.y === 3), 'expansion still has no diagonal gas');
  assert.ok(!cloudAt(ctx, 1, 2), 'closed door blocks expansion');
  assert.ok(!cloudAt(ctx, 2, 1), 'wall blocks expansion');

  const center = cloudAt(ctx, 2, 2);
  const cloudPhase = center.nextTick;
  ctx.simulationTime = 2;
  ctx.onCreatePoisonGas(2, 2);
  assert.equal(ctx.poisonClouds.length, 3, 'overlap merges the impact cell rather than duplicating');
  assert.equal(center.nextTick, cloudPhase, 're-splash never postpones the pulse phase');
  assert.equal(center.expiresAt, 26, 're-splash extends the center lifetime');

  const snapshot = ctx.poisonClouds.map(c => ({ ...c }));
  const restored = gas.restoreGas(snapshot, 20);
  const rc = restored.find(c => c.x === 2 && c.y === 2);
  assert.equal(rc.expiresAt, 46);
  assert.equal(rc.nextTick, cloudPhase + 20);
  assert.equal(rc.nextExpand, Infinity);
  assert.equal(rc.bornAt, 20.5, 'restoration shifts the birth clock');
  snapshot[0].expiresAt++;
  assert.equal(center.expiresAt, 26, 'restoration never mutates saved data');

  const legacy = gas.restoreGas([{ x: 1, y: 1, nextTick: 1.5, expiresAt: 4.5 }], 20);
  assert.deepEqual(Object.keys(legacy[0]).sort(), ['expiresAt', 'nextTick', 'x', 'y'],
    'legacy clouds do not gain expansion keys on restore');
  assert.equal(legacy[0].expiresAt, 24.5);
  assert.equal(legacy[0].nextTick, 21.5);
}
// Expansion reaches a bounded large area, then dissipates from the outer ring in.
{
  const ctx = setup();
  ctx.onCreatePoisonGas(2, 2);
  // On this 7x7 map the radius-3 diamond clips at the top and left edges.
  const steps = [
    [0.5, 1], [1.5, 5], [2.5, 13], [3.5, 23], [4.5, 23], [20.5, 23],
    [21.5, 13], [22.5, 5], [23.5, 1], [24.5, 0]
  ];
  for (const [time, count] of steps) {
    ctx.simulationTime = time;
    gas.tickGas(ctx);
    assert.equal(ctx.poisonClouds.length, count, `cloud size at t=${time}`);
  }
  assert.equal(gas.nextGasEvent(ctx), Infinity);
  assert.doesNotMatch(dungeon.inspectTile(2, 2), /Poison gas/);

  const ctx2 = setup();
  ctx2.onCreatePoisonGas(2, 2);
  for (const time of [1.5, 2.5, 3.5]) { ctx2.simulationTime = time; gas.tickGas(ctx2); }
  ctx2.simulationTime = 21.5; gas.tickGas(ctx2);
  assert.equal(ctx2.poisonClouds.length, 13);
  assert.ok(!cloudAt(ctx2, 5, 2), 'outer ring dissipates first');
  assert.ok(cloudAt(ctx2, 0, 2), 'middle ring is still present');
  ctx2.simulationTime = 23.5; gas.tickGas(ctx2);
  assert.equal(ctx2.poisonClouds.length, 1);
  assert.ok(cloudAt(ctx2, 2, 2), 'impact tile lingers last');
}
// Real scheduler: fractional events, idle frames, standing exposure and expiry.
{
  const ctx = setup();
  const player = actor(ctx, 0, 0, 'player');
  // 50 HP so the victim survives standing in the seed cell for the cloud's
  // full 24-unit life (one poison tick per unit on top of the initial phase).
  const victim = actor(ctx, 2, 2, 'enemy', 50);
  ctx.onCreatePoisonGas(2, 2);
  manager.time = 0.5; manager.nextTick = 1; manager.reset(ctx.entities, true);
  for (let frame = 0; frame < 100; frame++) manager.update(ctx.entities);
  assert.equal(ctx.simulationTime, 0.5); assert.equal(victim.healthPoints, 50);
  for (let n = 0; n < 4; n++) { player.spendTime('wait'); manager.update(ctx.entities); }
  assert.equal(ctx.simulationTime, 4.5);
  assert.equal(ctx.poisonClouds.length, 23, 'cloud is fully expanded after four waits');
  assert.equal(victim.healthPoints, 46, 'standing in the seed cell pulses once per unit');
  for (let n = 0; n < 20; n++) { player.spendTime('wait'); manager.update(ctx.entities); }
  assert.equal(ctx.simulationTime, 24.5);
  assert.equal(ctx.poisonClouds.length, 0, 'center dissipates exactly when its lifetime ends');
  assert.equal(victim.healthPoints, 26);
  assert.equal(effects.hasEffect(victim, 'poisoned'), true, 'poison briefly lingers after the cloud leaves');
  player.spendTime('wait'); manager.update(ctx.entities);
  assert.equal(victim.healthPoints, 25, 'lingering poison resolves once and then wears off');
  assert.equal(effects.hasEffect(victim, 'poisoned'), false);
}
// Poison deaths are resolved by the normal effect lifecycle, not the cloud callback.
for (const type of ['enemy', 'player']) {
  const ctx = setup();
  const player = actor(ctx, type === 'player' ? 2 : 0, type === 'player' ? 2 : 0, 'player', type === 'player' ? 1 : 20);
  const victim = type === 'player' ? player : actor(ctx, 2, 2, 'enemy', 1);
  ctx.onCreatePoisonGas(2, 2);
  manager.time = 0.5; manager.nextTick = 1; manager.reset(ctx.entities, true);
  player.spendTime('wait'); manager.update(ctx.entities);
  assert.equal(victim.healthPoints, 0);
  assert.equal(ctx.entities.includes(victim), false);
}
// Real movement hook, including the offscreen enemy fast path.
{
  const ctx = setup(); ctx.onCreatePoisonGas(2, 2);
  ctx.simulationTime = 1.5; gas.tickGas(ctx);
  const walker = actor(ctx, 0, 2);
  ctx.map = { tileToWorldX: x => x * 16, tileToWorldY: y => y * 16 };
  ctx.scene = { tweens: { add() {} } };
  dungeon.moveEntityTo(ctx, walker, 1, 2);
  assert.equal(effects.hasEffect(walker, 'poisoned'), true);
  const entrant = actor(ctx, 0, 3, 'player');
  dungeon.moveEntityTo(ctx, entrant, 2, 3);
  assert.equal(effects.hasEffect(entrant, 'poisoned'), true, 'hero contact also exposes');
}
// Frog gas gives an adjacent normal-speed attacker time to walk away, using
// the real scheduler and movement contact hook (not just direct clock jumps).
{
  const ctx = setup();
  const player = actor(ctx, 3, 2, 'player');
  ctx.map = { tileToWorldX: x => x * 16, tileToWorldY: y => y * 16 };
  ctx.scene = { tweens: { add(config) { config.onComplete(); } } };
  manager.time = 0.5; manager.nextTick = 1; manager.reset(ctx.entities, true);
  ctx.onCreatePoisonGas(2, 2, 'frog');
  player.spendTime('attack'); manager.update(ctx.entities);
  assert.equal(ctx.simulationTime, 1.5);
  assert.equal(effects.hasEffect(player, 'poisoned'), false, 'first ring waits until after attack recovery');
  for (const x of [4, 5, 6]) {
    dungeon.moveEntityTo(ctx, player, x, 2);
    player.spendTime('move'); manager.update(ctx.entities);
    assert.equal(effects.hasEffect(player, 'poisoned'), false, 'walking away outruns each ring');
  }
  for (let n = 0; n < 20; n++) { player.spendTime('wait'); manager.update(ctx.entities); }
  assert.equal(ctx.simulationTime, 24.5, 'completed movement animations let the scheduler advance');
  assert.equal(player.healthPoints, 20, 'retreat avoids all gas damage, including lingering poison');
  assert.equal(ctx.poisonClouds.length, 0);
}
// Waiting beside the frog instead gets hit by the stronger toxin.
{
  const ctx = setup();
  const player = actor(ctx, 3, 2, 'player');
  manager.time = 0.5; manager.nextTick = 1; manager.reset(ctx.entities, true);
  ctx.onCreatePoisonGas(2, 2, 'frog');
  for (let n = 0; n < 3; n++) { player.spendTime('wait'); manager.update(ctx.entities); }
  assert.equal(ctx.simulationTime, 3.5);
  assert.equal(player.healthPoints, 17, 'frog poison deals 3 damage on its first tick');
  assert.equal(effects.describeEffect(player.effects[0]), 'Takes 3 poison damage per turn.');
  player.spendTime('wait'); manager.update(ctx.entities);
  assert.equal(player.healthPoints, 14, 'continued exposure deals 3 per unit, not per contact');
}
// Slow expansion still reaches radius 3 and dissipates from the outside inward.
{
  const ctx = setup();
  ctx.onCreatePoisonGas(2, 2, 'frog');
  for (const [time, count] of [[0.5, 1], [1.5, 1], [2, 5], [3, 5], [3.5, 13],
    [5, 23], [22, 23], [23, 13], [23.5, 5], [24, 1], [24.5, 0]]) {
    ctx.simulationTime = time; gas.tickGas(ctx);
    assert.equal(ctx.poisonClouds.length, count, `frog cloud size at t=${time}`);
    assert.ok(ctx.poisonClouds.every(c => c.source === 'frog'), 'all rings inherit frog potency and speed');
  }
}
// Potency survives repeated/mixed exposure and save restoration without stacking
// statuses or delaying an already scheduled poison tick.
{
  const ctx = setup();
  const victim = actor(ctx, 2, 2);
  ctx.onCreatePoisonGas(2, 2);
  const phase = victim.effects[0].nextTick;
  ctx.onCreatePoisonGas(2, 2, 'frog');
  ctx.onCreatePoisonGas(2, 2);
  for (let n = 0; n < 5; n++) ctx.onGasContact(victim);
  assert.equal(victim.effects.length, 1);
  assert.equal(victim.effects[0].poisonDamage, 3);
  assert.equal(victim.effects[0].nextTick, phase);
  const { restoreEffects } = load('saveEffects', { effects, ChaliceOfNutrition: class {} });
  victim.effects = restoreEffects(JSON.parse(JSON.stringify(victim.effects)));
  ctx.simulationTime = phase; victim.tickEffects();
  assert.equal(victim.healthPoints, 17, 'restored poison ticks with saved potency, not factory defaults');
  effects.applyEffect(victim, effects.createPoisonedEffect());
  assert.equal(victim.effects[0].poisonDamage, 3, 'ordinary poison cannot weaken the active toxin');

  const fresh = setup();
  fresh.onCreatePoisonGas(2, 2, 'frog');
  const saved = JSON.parse(JSON.stringify(fresh.poisonClouds));
  fresh.poisonClouds = gas.restoreGas(saved, 20);
  assert.equal(fresh.poisonClouds[0].source, 'frog');
  assert.equal(fresh.poisonClouds[0].nextExpand, 22);
  fresh.simulationTime = 22; gas.tickGas(fresh);
  assert.equal(cloudAt(fresh, 3, 2).nextExpand, 23.5, 'restored clouds retain slower expansion');
  const entrant = actor(fresh, 3, 2); fresh.onGasContact(entrant);
  assert.equal(entrant.effects[0].poisonDamage, 3);

  victim.effects = restoreEffects([{ id: 'poisoned', name: 'Poisoned', duration: 2, nextTick: phase + 1 }]);
  ctx.simulationTime = phase + 1; victim.tickEffects();
  assert.equal(victim.healthPoints, 16, 'legacy poison saves still deal 1 damage');
}
// Real potion and throw handlers create clouds and consume empty-tile splashes.
{
  const ctx = setup(); const player = actor(ctx, 2, 2, 'player'); ctx.player = player;
  player.removeItem = () => {};
  const { Entity } = load('entity');
  const removeEntity = (context, item) => { context.entities = context.entities.filter(e => e !== item); };
  const Potion = load('items/PotionOfToxicGas', { Entity, removeEntity, ...effects }).default;
  const potion = Object.assign(Object.create(Potion.prototype), { context: ctx });
  potion.equip(); assert.equal(ctx.poisonClouds.length, 1);
  const Hero = load('classes/basicHero', { Entity, removeEntity, dungeon, ...effects, getFeature: tiles.getFeature }).default;
  const thrower = Object.assign(Object.create(Hero.prototype), { context: ctx });
  thrower.placeItemOnGround = () => assert.fail('gas potion should shatter');
  const thrown = { name: 'Potion of Toxic Gas', consumable: true, type: 'item' };
  ctx.entities.push(thrown); thrower.resolveThrowLanding(thrown, 5, 5);
  assert.equal(ctx.entities.includes(thrown), false);
  assert.ok(cloudAt(ctx, 5, 5), 'throwing a gas potion seeds a cloud at the impact tile');

  const Skeleton = load('monsters/skelaton', { Monster: class {} }).default;
  const skeleton = Object.setPrototypeOf(actor(ctx, 4, 2), Skeleton.prototype);
  const bystander = actor(ctx, 5, 2);
  thrower.resolveThrowLanding({ ...thrown }, 4, 2);
  assert.ok(cloudAt(ctx, 4, 2), 'a flask still shatters on a skeleton');
  assert.equal(effects.hasEffect(skeleton, 'poisoned'), false, 'neither impact nor the cloud poisons a skeleton');
  ctx.simulationTime += 1; gas.tickGas(ctx);
  assert.equal(effects.hasEffect(bystander, 'poisoned'), true, 'gas spreads to susceptible neighbors');
  ctx.onCreatePoisonGas(4, 2, 'frog');
  assert.equal(effects.hasEffect(skeleton, 'poisoned'), false, 'pulses and frog gas are harmless to skeletons');
  effects.applyEffect(skeleton, effects.createPoisonedEffect());
  ctx.onGasContact(skeleton);
  assert.equal(skeleton.effects[0].poisonDamage, 1, 'gas cannot strengthen non-gas poison');
}
console.log('Rogue0 gas expansion, exposure, fractional scheduling, dissipation, movement, persistence and potion integration passed');
