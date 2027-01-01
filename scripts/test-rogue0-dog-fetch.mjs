import { EventEmitter } from 'node:events';
import { startDialogue, advanceDialogue } from '../src/games/rogue0/dialogue.ts';
import assert from 'node:assert/strict';
import { recordTestRun } from './rogue0-test-history.mjs';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { clearReturnArea, fetchRoute, shouldFetch } from '../src/games/rogue0/dogFetch.ts';
import { bodyDistance } from '../src/games/rogue0/actorBodies.ts';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';

recordTestRun('dog-fetch');
const player = { type: 'player', x: 0, y: 0, healthPoints: 15 };
const context = { player, floor: 1, entities: [player] };
player.context = context;
assert.equal(shouldFetch(context), false);
player.healthPoints = 14;
assert.equal(shouldFetch(context), true);
context.floor = 0;
assert.equal(shouldFetch(context), false);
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

const path = fetchRoute(player, { x: 2, y: 0 }, (x, y) =>
  x >= 0 && x <= 2 && y >= 0 && y <= 1 && (x !== 1 || y === 1));
assert.deepEqual(path.map(p => [p.x, p.y]), [[0,0], [0,1], [1,1], [2,1], [2,0]]);

const enemy = x => ({ type: 'enemy', x, y: 0, healthPoints: 3 });
const edge = enemy(15), far = enemy(19), large = enemy(16);
large.footprint = { width: 3, height: 1, originX: 1, originY: 0 };
context.entities.push(edge, far, large);
context.currentLevel = [Array(30).fill(0)];
clearReturnArea(context, (actor, x) => actor === large ? x === 24 : x === 27);
assert.ok([edge, large, far].every(actor => bodyDistance(player, actor) > 15));
assert.equal(far.x, 19);
assert.equal(context.entities.length, 4);

let sight = true;
const { default: Dog } = loadLogic('src/games/rogue0/monsters/undeadDog.ts', {
  Monster: class {
    constructor(context, config) { Object.assign(this, config, { context }); }
    spendTime(action) { this.action = action; }
  },
  hasEffect: () => false, enemyCanSeePlayer: () => sight,
  fleeStep: () => sight, wanderStep: () => { assert.ok(!sight); return false; },
});
const dog = new Dog(context);
dog.turn();
assert.equal(dog.action, 'move');
assert.ok(dog.movementSpeed > 1);
sight = false;
dog.turn();
assert.equal(dog.action, 'wait');

// Drive the scene callbacks with a manual clock, including exit saves mid-trip.
const saves = [], timers = [], ui = [];
const { Scene0 } = loadLogic('src/games/rogue0/scene0.ts', {
  Phaser: { Scene: class {}, Math: { Clamp: n => n } },
  fetchRoute, clearReturnArea, dungeon: { canFootprintOccupy: () => true },
  saveConsumableKnowledge: () => ({}), saveRegistry: {},
  encodeGraph: ({ floor, player, dogsFetchedHero, dogReturnPending }) => ({
    floor, x: player.x, hp: player.healthPoints, done: !!dogsFetchedHero, pending: dogReturnPending,
  }),
  writeRunSave: ({ graph }) => { saves.push(graph); return true; },
  startDialogue, advanceDialogue, sfx: { dialogPop() {} },
});
const sprite = () => ({
  setOrigin() { return this; }, setAngle() { return this; }, setDepth() { return this; },
  setFlipX() { return this; }, setPosition(x, y) { Object.assign(this, { x, y }); }, destroy() {},
});
const hero = { x: 2, y: 0, healthPoints: 9, sprite: sprite() };
const run = { floor: 3, player: hero, entities: [hero, enemy(3)], currentLevel: [Array(30).fill(0)], upstairsX: 0, upstairsY: 0,
  onCutsceneChange: active => ui.push(active) };
const scene = Object.assign(Object.create(Scene0.prototype), {
  context: run, turnManager: turns, input: { enabled: true, keyboard: new EventEmitter() }, activePointers: new Set(),
  floors: new Map([[0, { features: [{ feature: 'scientist', x: 7, y: 8 }] }]]),
  scene: { sleep: key => ui.push('sleep ' + key), wake: key => ui.push('wake ' + key) },
  cameras: { main: { width: 800, height: 600, setZoom() {}, fadeIn() {}, fadeOut() {}, flash() {} } },
  add: { sprite, circle: sprite }, time: { delayedCall: (_, fn) => timers.push(fn) },
  tweens: { add() {}, addCounter({ onUpdate, onComplete, to }) {
    onUpdate({ getValue: () => to });
    onComplete();
  } },
  saveFloor() {}, resetCameraToPlayer() {}, recomputeFOV() {}, syncDialogBubble() {},
  restoreFloor(floor, _, point) { run.floor = floor; Object.assign(hero, point);
    assert.equal(this.finishDogReturn(), floor !== 0);
  },
});
scene.fetchHero();
const checkpoint = { floor: 3, x: 2, hp: 9, done: true, pending: true };
assert.deepEqual(saves, [checkpoint]);
let waitedForPlayer = false;
while (timers.length || run.dialog) {
  assert.equal(scene.input.enabled, !!run.dialog);
  scene.autosave(true);
  assert.deepEqual(saves, [checkpoint]);
  // Reloading at any stage completes the same return before the first turn.
  const saved = saves[0];
  const resumedHero = { x: saved.x, y: 0, healthPoints: saved.hp };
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
assert.deepEqual(saves, [checkpoint, { ...checkpoint, pending: false }]);
assert.deepEqual(ui, [true, 'sleep ui-scene', 'wake ui-scene', false]);
assert.equal(scene.input.enabled, true);
