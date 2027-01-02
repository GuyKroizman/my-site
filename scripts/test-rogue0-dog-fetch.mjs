import { EventEmitter } from 'node:events';
import { startDialogue, advanceDialogue } from '../src/games/rogue0/dialogue.ts';
import assert from 'node:assert/strict';
import { recordTestRun } from './rogue0-test-history.mjs';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { generateMap } from '../src/games/rogue0/mapgen.ts';
import { animateDog, clearReturnArea, LAB_PACK, planFetch, scatterMonsters, shouldFetch } from '../src/games/rogue0/dogFetch.ts';
import { bodyDistance } from '../src/games/rogue0/actorBodies.ts';
import { applyAttackResult } from '../src/games/rogue0/combatApplication.ts';
import { tickEffects } from '../src/games/rogue0/effectLifecycle.ts';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';

recordTestRun('dog-fetch');
const player = { type: 'player', x: 0, y: 0, healthPoints: 3, maxHealthPoints: 30 };
const context = { player, floor: 1, entities: [player] };
player.context = context;
assert.equal(shouldFetch(context), false);
player.maxHealthPoints = 35;
assert.equal(shouldFetch(context), true);
player.maxHealthPoints = 30;
player.healthPoints = 2;
assert.equal(shouldFetch(context), true);
for (let floor = 0; floor <= 25; floor++) {
  context.floor = floor;
  assert.equal(shouldFetch(context), ![0, 5, 10, 15, 20, 25].includes(floor),
    `dog fetch eligibility on floor ${floor}`);
}
context.floor = 1;
player.healthPoints = 0;
assert.equal(shouldFetch(context), false);
player.healthPoints = 1;
const turns = new TurnManager({ pauseForStory: () => shouldFetch(context) });
turns.reset(context.entities);
player.turn = () => assert.fail('input resumed before the dogs arrived');
turns.update(context.entities);
context.dogsFetchedHero = true;
assert.equal(shouldFetch(context), false);

// Six connected rooms share a corridor. A seventh room is sealed off.
const rooms = Array.from({length: 7}, (_, i) => ({ x: 2 + i * 5, y: 0, w: 3, h: 3 }));
const inRoom = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= 0 && p.y < 3;
const legal = (x, y) => (y === 5 && x >= 0 && x < 30) ||
  rooms.some(r => inRoom({x,y}, r) || (r.x < 30 && x === r.x && y >= 3 && y <= 4));
const fog = new Set(['2,2', '3,2', '4,2']);
const step = (a, b) => Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y)) === 1;
const plan = planFetch({x: 0, y: 5}, {x: 29, y: 5}, rooms, fog, legal, step, () => true);
const starts = plan.frames[0].dogs;
assert.equal(starts.length, 12);
assert.equal(new Set(LAB_PACK.map(offset => offset.join(','))).size, 12);
const lab = generateMap(0);
const scientist = lab.features.find(tile => tile.feature === 'scientist');
for (const [dx, dy] of LAB_PACK) {
  const x = scientist.x + dx, y = scientist.y + 1 + dy;
  assert.equal(lab.map[y][x], 0);
  assert.ok(dx || dy);
  assert.ok(![...lab.features, lab.stairs].some(p => p.x === x && p.y === y));
}
assert.ok(rooms.slice(0, 6).every(room => starts.some(p => inRoom(p, room))));
assert.ok(starts.every(p => !fog.has(`${p.x},${p.y}`)));
assert.equal(plan.frames.at(-1).hero.x, 29);
for (const [i, frame] of plan.frames.entries()) {
  assert.equal(new Set(frame.dogs).size, starts.length);
  for (const [j, p] of frame.dogs.entries()) {
    assert.ok(legal(p.x,p.y));
    if (i) {
      const prior = plan.frames[i-1].dogs[j];
      assert.ok(prior === p || step(prior, p));
    }
  }
}
assert.equal(planFetch({x:0,y:0}, {x:1,y:0}, [], new Set(), () => false, step, () => true), undefined);

const { Entity } = loadLogic('src/games/rogue0/entity.ts');
const { applyEffect, fleeDestination, createTerrifiedEffect, hasEffect } = loadLogic('src/games/rogue0/effects.ts', {
  tiles: { isBlocking: () => false },
});
const protectedHero = { type: 'player', healthPoints: 17, takeDamage: Entity.prototype.takeDamage,
  effects: [{ id: 'burning', duration: 2, nextTick: 0, tick: () => assert.fail('effect ticked') }] };
const combat = protectedHero.context = { player: protectedHero, simulationTime: 0 };
const source = { type: 'enemy' };
const hit = () => applyAttackResult(combat, source, protectedHero,
  { hit: true, damage: 4, appliedEffects: [] }, {});
hit();
assert.equal(protectedHero.healthPoints, 13);
combat.dogFetchActive = true;
hit();
protectedHero.takeDamage(5);
applyEffect(protectedHero, { id: 'poisoned', duration: 5 });
tickEffects(protectedHero, combat);
assert.equal(protectedHero.healthPoints, 13);
assert.equal(protectedHero.effects.length, 1);
assert.equal(protectedHero.effects[0].duration, 2);
combat.dogFetchActive = false;
protectedHero.takeDamage(1);
assert.equal(protectedHero.healthPoints, 12);

const enemy = x => ({ type: 'enemy', x, y: 0, healthPoints: 3 });
const edge = enemy(15), far = enemy(19), large = enemy(16);
large.footprint = { width: 3, height: 1, originX: 1, originY: 0 };
context.entities.push(edge, far, large);
context.currentLevel = [Array(30).fill(0)];
clearReturnArea(context, (actor, x) => actor === large ? x === 24 : x === 27);
assert.ok([edge, large, far].every(actor => bodyDistance(player, actor) > 15));
assert.equal(far.x, 19);
assert.equal(context.entities.length, 4);

// The ordinary encounter must escape through a side door and keep moving
// once it breaks sight. Exercise the same movement dispatch as other AI.
const escapeMap = [
  '###############',
  '#...###########',
  '###.###########',
  '###...........#',
  '###############',
].map(row => [...row].map(tile => Number(tile === '#')));
let closed = true;
const moves = [];
const { dogEscapeStep, enemyCanSeePlayer } = loadLogic('src/games/rogue0/ai.ts', {
  hasEffect, tiles: { getTileState() {}, getDoorState() {}, isGrassConcealed: () => false },
  dungeon: {
    getCurrentLevel: () => escapeMap,
    canStepBetween: (x, y, nx, ny) => Math.max(Math.abs(x - nx), Math.abs(y - ny)) === 1,
    canFootprintOccupy: (run, dog, x, y, options) => escapeMap[y]?.[x] === 0 &&
      (options.throughClosedDoors || !closed || x !== 3 || y !== 2) &&
      !run.entities.some(e => e !== dog && e.x === x && e.y === y),
    openDoorsUnderFootprint: (_, dog, x, y) => {
      if (!closed || x !== 3 || y !== 2) return false;
      closed = false;
      return true;
    },
    moveEntityTo: (_, dog, x, y) => {
      assert.equal(Math.max(Math.abs(x - dog.x), Math.abs(y - dog.y)), 1);
      moves.push([x, y]);
      Object.assign(dog, { x, y });
    },
  },
});
let patrols = 0;
const { default: Dog } = loadLogic('src/games/rogue0/monsters/undeadDog.ts', {
  Monster: class {
    constructor(context, config, x, y) { Object.assign(this, config, { context, x, y, type: 'enemy', effects: [] }); }
    spendTime(action) { this.action = action; }
  },
  hasEffect, applyEffect, createTerrifiedEffect, enemyCanSeePlayer, dogEscapeStep,
  wanderStep: () => { patrols++; return true; },
});
const escapeHero = { x: 1, y: 1, effects: [] };
const escapeRun = { player: escapeHero, entities: [escapeHero], visibleTiles: new Set(), messages: [] };
const dog = new Dog(escapeRun, 3, 1);
escapeRun.entities.push(dog);
escapeMap[1][2] = 1;
dog.turn();
assert.equal(patrols, 1, 'a nearby hero behind a wall does not interrupt roaming');
escapeMap[1][2] = 0;
escapeHero.effects.push({ id: 'invisible' });
dog.turn();
assert.equal(patrols, 2, 'invisible heroes do not scare dogs');
escapeHero.effects = [];
dog.turn();
assert.equal(dog.effects.find(effect => effect.id === 'terrified').duration, 4);
assert.equal(dog.action, 'openDoor');
assert.equal(closed, false);
assert.ok(dog.movementSpeed > 1);
for (let i = 0; i < 15; i++) dog.turn();
assert.equal(dog.x, 11);
assert.equal(patrols, 2, 'fear persists beyond sight');
assert.equal(dog.action, 'wait');
assert.equal(new Set(moves.map(p => p.join(','))).size, moves.length, 'no backtracking');
for (let i = 1; i <= 4; i++) {
  escapeRun.simulationTime = i;
  tickEffects(dog, escapeRun);
}
dog.turn();
assert.equal(patrols, 3, 'ordinary roaming resumes after fear expires');
escapeMap[2][3] = 1;
Object.assign(dog, { x: 2, y: 1 });
dog.turn();
assert.equal(dog.x, 3);
dog.turn();
assert.equal(dog.action, 'wait', 'a trapped dog holds its distance instead of bouncing back');
assert.equal(dog.x, 3);

// Drive the scene callbacks with a manual clock, including exit saves mid-trip.
const saves = [], timers = [], ui = [];
const { Scene0 } = loadLogic('src/games/rogue0/scene0.ts', {
  Phaser: { Scene: class {}, Math: { Clamp: n => n } },
  animateDog, LAB_PACK, planFetch, scatterMonsters, clearReturnArea, UndeadDog: Dog, createTerrifiedEffect, fleeDestination,
  hasEffect: (actor, id) => actor.status === id,
  terrainFor: () => ({ isBlocking: () => false, getTileState() {}, getDoorState() {} }),
  dungeon: { canFootprintOccupy: () => true, canStepBetween: () => true,
    canMoveActor: (_, actor, x, y) => y === 0 },
  saveConsumableKnowledge: () => ({}), saveRegistry: {},
  encodeGraph: ({ floor, player, dogsFetchedHero, dogReturnPending }) => ({
    floor, x: player.x, hp: player.healthPoints, done: !!dogsFetchedHero, pending: dogReturnPending,
  }),
  writeRunSave: ({ graph }) => { saves.push(graph); return true; },
  startDialogue, advanceDialogue, sfx: { dialogPop() {} },
});
const events = new EventEmitter();
const pack = [];
const sprite = (x, y, key) => Object.assign(new EventEmitter(), {
  x, y, texture: { key }, scene: { events },
  setTexture(key) { this.texture.key = key; },
  setOrigin() { return this; }, setAngle() { return this; }, setDepth() { return this; },
  setVisible() { return this; }, setFlipX() { return this; }, setPosition(x, y) { Object.assign(this, { x, y }); return this; }, destroy() { this.emit("destroy"); },
});
const hero = { x: 2, y: 0, healthPoints: 9, maxHealthPoints: 100, sprite: sprite() };
// No attacker is recorded. A non-combat trigger scatters the whole group.
const crowd = [3, 4, 1, 11, 13, 15, 22].map(x => ({ ...enemy(x), sprite: sprite() }));
crowd[3].terrorImmune = true;
crowd[4].status = 'rooted';
crowd[5].isDecoy = true;
const run = { floor: 3, player: hero, entities: [hero, ...crowd], currentLevel: [Array(30).fill(0)], upstairsX: 0, upstairsY: 0,
  onCutsceneChange: active => ui.push(active) };
const scene = Object.assign(Object.create(Scene0.prototype), {
  floorRooms: [], visible: new Set(['0,0', '1,0', '2,0', '3,0']),
  context: run, turnManager: turns, input: { enabled: true, keyboard: new EventEmitter() }, activePointers: new Set(),
  floors: new Map([[0, { features: [{ feature: 'scientist', x: 7, y: 8 }] }]]),
  scene: { sleep: key => ui.push('sleep ' + key), wake: key => ui.push('wake ' + key) },
  cameras: { main: { width: 800, height: 600, setZoom() {}, fadeIn() {}, fadeOut() {}, flash() {} } },
  add: { sprite(x, y, key) {
    const dog = sprite(x, y, key);
    if (key === 'undead-dog') pack.push(dog);
    return dog;
  }, circle: sprite }, time: { delayedCall: (_, fn) => timers.push(fn) },
  tweens: { add() {}, addCounter({ onUpdate, onComplete, to }) {
    onUpdate({ getValue: () => to });
    onComplete?.();
  } },
  saveFloor() {}, resetCameraToPlayer() {}, recomputeFOV() {}, syncDialogBubble() {},
  restoreFloor(floor, _, point) { run.floor = floor; Object.assign(hero, point);
    assert.equal(this.finishDogReturn(), floor !== 0);
  },
});
scene.fetchHero();
assert.deepEqual(crowd.map(e => e.x), [7, 8, 0, 11, 13, 15, 22],
  'adjacent ranks flee together, a cornered monster stops and immune, rooted, decoy and distant actors stay');
assert.equal(run.dogFetchActive, true);
const checkpoint = { floor: 3, x: 2, hp: 9, done: true, pending: true };
assert.deepEqual(saves, [checkpoint]);
let waitedForPlayer = false;
while (timers.length || run.dialog) {
  assert.equal(scene.input.enabled, !!run.dialog);
  scene.autosave(true);
  assert.deepEqual(saves, [checkpoint]);
  // Reloading at any stage completes the same return before the first turn.
  const saved = saves[0];
  const resumedHero = { x: saved.x, y: 0, healthPoints: saved.hp, maxHealthPoints: hero.maxHealthPoints };
  const resumed = Object.assign(Object.create(Scene0.prototype), {
    dogReturnPending: saved.pending,
    context: { floor: saved.floor, player: resumedHero, dogsFetchedHero: saved.done,
      currentLevel: run.currentLevel, entities: [resumedHero, enemy(3)] },
  });
  assert.equal(resumed.finishDogReturn(), true);
  assert.ok(bodyDistance(resumedHero, resumed.context.entities[1]) > 15);
  assert.equal(shouldFetch(resumed.context), false);
  assert.equal(resumed.finishDogReturn(), false);
  if (run.dialog) {
    waitedForPlayer = true;
    events.emit('postupdate', 100);
    assert.match(pack[0].texture.key, /^undead-dog-[2-5]$/);
    events.emit('postupdate', 200);
    assert.equal(pack[0].texture.key, 'undead-dog-1');
    events.emit('postupdate', 1100);
    assert.equal(pack[0].texture.key, 'undead-dog');
    assert.equal(run.dialog.scriptId, 'dog-fetch');
    assert.equal(timers.length, 0, 'no automatic dismissal');
    const keyboard = scene.input.keyboard;
    keyboard.emit('keydown', { key: 'ArrowLeft' });
    keyboard.emit('keydown', { key: ' ', repeat: true });
    assert.ok(run.dialog);
    keyboard.emit('keydown', { key: 'Enter', preventDefault() {} });
    assert.equal(run.dialog, undefined);
    assert.equal(keyboard.listenerCount('keydown'), 0);
    assert.equal(timers.length, 1, 'dismissal starts the magic effect');
  } else timers.shift()();
}
assert.ok(waitedForPlayer);
assert.equal(run.dogFetchActive, false);
assert.deepEqual(saves, [checkpoint, { ...checkpoint, pending: false }]);
assert.deepEqual(ui, [true, 'sleep ui-scene', 'wake ui-scene', false]);
assert.equal(scene.input.enabled, true);
assert.equal(events.listenerCount('postupdate'), 0);
