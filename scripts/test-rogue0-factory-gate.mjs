import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('factory-gate');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
import { createTerrain } from '../src/games/rogue0/terrain.ts';
import { blocksProjectile, blocksSight } from '../src/games/rogue0/fov.ts';
import {
  gateZapRaises, gateDecaySteps, nextGateDecayAfterHit, distillerReadyAt,
  countLiquidFlameFlasks, stairsAccidentTriggers, factoryUpstairsLocked,
  GATE_DAMAGE_THRESHOLD, GATE_MAX_HEIGHT, DISTILLER_REFILL_TURNS, STAIRS_FLASK_LIMIT
} from '../src/games/rogue0/factoryGate.ts';
import {
  startDialogue, advanceDialogue, DWIJ_STORY_DIALOG, DWIJ_AWAKENING_DIALOG
} from '../src/games/rogue0/dialogue.ts';
import {
  dialogBubbleMaxWidth, dialogBubbleWrapWidth, layoutDialogBubble,
  DIALOG_BUBBLE_MAX_WIDTH, DIALOG_BUBBLE_MARGIN
} from '../src/games/rogue0/dialogBubbleLayout.ts';
import { isModalOpen } from '../src/games/rogue0/context.ts';
import { sfx } from '../src/games/rogue0/audio.ts';

// Every new factory sound exists and is safe to call headless (no audio ctx).
for (const name of ['gateRise', 'gateSink', 'gateLock', 'gateThud', 'gatePing', 'distillerDrip',
  'flaskReady', 'steamSigh', 'stairsCrash', 'stoneGrind', 'stoneBump', 'glyphSizzle',
  'dialogPop', 'dialogTick', 'wakeStone', 'departUp']) {
  assert.equal(typeof sfx[name], 'function', `sfx.${name} exists`);
  sfx[name]();
}

// --- Pure rules ---------------------------------------------------------------
assert.equal(GATE_DAMAGE_THRESHOLD, 6);
assert.equal(gateZapRaises('fire', 6), true, 'a fire hit of exactly 6 counts');
assert.equal(gateZapRaises('fire', 12), true, 'a fused firebolt always lands in 6..12');
assert.equal(gateZapRaises('fire', 5), false, 'a short fire hit does not count');
assert.equal(gateZapRaises('frost', 12), false, 'frost never counts, however hard');
assert.equal(gateZapRaises('shock', 12), false, 'lightning never counts');
assert.equal(gateZapRaises('magic', 25), false, 'blast damage never counts');
assert.equal(nextGateDecayAfterHit(10), 11.001, 'decay is due just after the next turn');

assert.equal(gateDecaySteps(9.0, 9.001, 4), 0, 'no decay falls due before its moment');
assert.equal(gateDecaySteps(10.5, 9.001, 4), 2, 'decays at 9.001 and 10.001 both fall due by 10.5');
assert.equal(gateDecaySteps(10.001, 9.001, 4), 2, 'two whole decay turns have passed by 10.001');
assert.equal(gateDecaySteps(30, 9.001, 3), 3, 'catch-up decay is capped at the current height');
assert.equal(gateDecaySteps(30, 9.001, 0), 0);

assert.equal(distillerReadyAt(4), 4 + DISTILLER_REFILL_TURNS);
assert.equal(STAIRS_FLASK_LIMIT, 6);
assert.equal(countLiquidFlameFlasks([
  { name: 'Potion of Liquid Flame', count: 4 },
  { name: 'Potion of Liquid Flame', count: 3 },
  { name: 'Potion of Healing', count: 9 }
]), 7, 'stacks count per flask, other potions ignored');
assert.equal(stairsAccidentTriggers(6), false);
assert.equal(stairsAccidentTriggers(7), true);
assert.equal(factoryUpstairsLocked(10, 0), true, 'floor 10 upstairs is locked while the gate is shut');
assert.equal(factoryUpstairsLocked(10, 5), true, 'a part-raised gate does not unlock the upstairs');
assert.equal(factoryUpstairsLocked(10, 6), false, 'locking the gate open unlocks the upstairs');
assert.equal(factoryUpstairsLocked(10, Number.NaN), true, 'an unknown gate height stays locked on floor 10');
assert.equal(factoryUpstairsLocked(9, 0), false, 'other floors have no factory upstairs lock');
assert.equal(factoryUpstairsLocked(11, 0), false, 'the lock applies only while standing on floor 10');

// --- Dialogue scripts: Dwij teaches fusion and nothing else -------------------
{
  assert.ok(DWIJ_STORY_DIALOG.lines.every(line => line.speaker === 'Dwij'));
  assert.match(DWIJ_STORY_DIALOG.lines[0].text, /I am Dwij/);
  const awakeningText = DWIJ_AWAKENING_DIALOG.lines.map(line => line.text).join(' ');
  assert.match(awakeningText, /side by side/, 'the awakening talk teaches the fusion ritual');
  assert.doesNotMatch(awakeningText, /gate/i, 'Dwij never speaks of the gate');
  assert.doesNotMatch(awakeningText, /stairs/i, 'Dwij never warns about the stairs');
  assert.doesNotMatch(awakeningText, /distiller/i, 'Dwij says nothing about distiller production');
  let dialog = startDialogue(DWIJ_AWAKENING_DIALOG);
  assert.equal(dialog.index, 0);
  for (let i = 1; i < DWIJ_AWAKENING_DIALOG.lines.length; i++) {
    const result = advanceDialogue(dialog);
    assert.equal(result.completed, false);
    dialog = result.dialog;
    assert.equal(dialog.index, i);
  }
  assert.deepEqual(advanceDialogue(dialog), { dialog: null, completed: true },
    'advancing past the last line finishes the conversation');
}

// --- Speech-bubble layout: fits the visible world, even in phone portrait ----
{
  // Desktop landscape: the natural width wins and the bubble centres on Dwij.
  assert.equal(dialogBubbleMaxWidth(640), DIALOG_BUBBLE_MAX_WIDTH);
  assert.equal(dialogBubbleWrapWidth(640), DIALOG_BUBBLE_MAX_WIDTH - 16);
  const wide = layoutDialogBubble({
    view: { x: 0, y: 0, width: 640, height: 400 }, anchorX: 200, anchorY: 200,
    textWidth: 216, textHeight: 60
  });
  assert.equal(wide.w, DIALOG_BUBBLE_MAX_WIDTH, 'a long line gets the full natural bubble width');
  assert.equal(wide.x + wide.w / 2, 200, 'the bubble centres on the statue');
  assert.equal(wide.tailX, wide.w / 2, 'the tail points at the statue');
  assert.equal(wide.tailBelow, true, 'the bubble floats above the statue when there is room');

  // Phone portrait at the default zoom 2 (360 CSS px wide => 180 world units):
  // the old fixed 232-wide bubble overflowed by 56 units; now the bubble is
  // capped to the visible width and the text re-wraps inside it.
  const portraitView = { x: 0, y: 0, width: 180, height: 422 };
  assert.equal(dialogBubbleMaxWidth(180), 180 - DIALOG_BUBBLE_MARGIN * 2);
  assert.equal(dialogBubbleWrapWidth(180), 180 - DIALOG_BUBBLE_MARGIN * 2 - 16);
  const portrait = layoutDialogBubble({
    view: portraitView, anchorX: 40, anchorY: 200, textWidth: dialogBubbleWrapWidth(180), textHeight: 90
  });
  assert.ok(portrait.x >= DIALOG_BUBBLE_MARGIN, 'portrait bubble keeps off the left edge');
  assert.ok(portrait.x + portrait.w <= portraitView.width - DIALOG_BUBBLE_MARGIN,
    `portrait bubble fits the screen (right edge ${portrait.x + portrait.w} <= ${portraitView.width - DIALOG_BUBBLE_MARGIN})`);
  assert.equal(portrait.w + 16, portrait.wrapWidth + 32, 'the wrapped text fits inside the bubble');
  assert.ok(portrait.tailX >= 0 && portrait.tailX <= portrait.w, 'the tail stays on the bubble');

  // A statue near the top of the view flips the bubble below him, in view.
  const flipped = layoutDialogBubble({
    view: portraitView, anchorX: 90, anchorY: 10, textWidth: 156, textHeight: 90
  });
  assert.equal(flipped.tailBelow, false, 'a statue at the top edge puts the bubble below him');
  assert.ok(flipped.y >= DIALOG_BUBBLE_MARGIN && flipped.y + flipped.h <= portraitView.height,
    'the flipped bubble stays on screen');
}

// --- Terrain blocking for the new features ------------------------------------
{
  const terrain = createTerrain();
  const map = Array.from({ length: 5 }, () => Array(12).fill(0));
  terrain.setFeature(5, 2, 'gate', { gateHeight: 0 });
  assert.equal(terrain.isBlocking(5, 2), true, 'a shut gate blocks movement');
  assert.equal(blocksProjectile(map, 5, 2, terrain), true, 'a shut gate stops bolts');
  assert.equal(blocksSight(map, 5, 2, terrain), true, 'a shut gate hides what is behind it');
  terrain.setFeature(5, 2, 'gate', { gateHeight: 6 });
  assert.equal(terrain.isBlocking(5, 2), false, 'a locked-open gate lets actors through');
  assert.equal(blocksProjectile(map, 5, 2, terrain), false, 'an open gate stops no bolts');
  assert.equal(blocksSight(map, 5, 2, terrain), false, 'an open gate hides nothing');

  terrain.setFeature(7, 2, 'glyph', { glyphKind: 'gate' });
  assert.equal(terrain.isBlocking(7, 2), true, 'a glyph stone blocks movement');
  assert.equal(blocksProjectile(map, 7, 2, terrain), false, 'a glyph stone can be zapped');
  terrain.setFeature(9, 2, 'statue', { statueState: 0 });
  assert.equal(terrain.isBlocking(9, 2), true, 'the statue blocks movement');
  assert.equal(blocksProjectile(map, 9, 2, terrain), true, 'the statue stops bolts');
  terrain.setFeature(9, 2, 'statue', { statueState: 5 });
  assert.equal(terrain.isBlocking(9, 2), false, 'a departed Dwij blocks nothing');

  // Mid-floor states survive a snapshot/restore round trip (save & reload).
  terrain.setFeature(5, 2, 'gate', { gateHeight: 3 });
  terrain.setFeature(7, 2, 'glyph', { glyphKind: 'gate', nextDecayAt: 12.5 });
  terrain.setFeature(9, 2, 'statue', { statueState: 4 });
  terrain.setFeature(10, 2, 'distillerTray', { bottleEmptySince: 7, bottleReadyAt: 17 });
  const restored = createTerrain();
  restored.restore(terrain.snapshot());
  assert.equal(restored.getTileState(5, 2)?.gateHeight, 3, 'gate height persists');
  assert.equal(restored.getTileState(7, 2)?.nextDecayAt, 12.5, 'the decay clock persists');
  assert.equal(restored.getTileState(9, 2)?.statueState, 4, 'Dwij mid-departure persists');
  assert.equal(restored.getTileState(10, 2)?.bottleReadyAt, 17, 'the distiller refill persists');
}

// --- Real zap impacts on the gate glyph ----------------------------------------
const level = Array.from({ length: 8 }, () => Array(20).fill(0));
const terrain = createTerrain();
const pathCalls = [];
let terrainChanges = 0;
const dungeon = {
  log: () => {},
  getCurrentLevel: () => level,
  firstActorInPath: () => undefined,
  entityAtTile: () => undefined,
  procWandCurse: () => false,
  applyHitEffects: () => {},
  getPathGrid: () => ({ setWalkableAt: (x, y, walkable) => pathCalls.push({ x, y, walkable }) }),
  onTerrainChanged: () => { terrainChanges += 1; }
};
const loadRogue = (name, bindings) => load(`src/games/rogue0/${name}.ts`, bindings);
const { Entity } = loadRogue('entity');
const Wand = loadRogue('items/wand', { Entity, dungeon, identify: () => {} }).default;
const fov = loadRogue('fov');
const zapSounds = [];
const zapSfx = Object.fromEntries(
  ['gateRise', 'gateLock', 'gateThud', 'gatePing', 'steamSigh', 'glyphSizzle', 'wakeStone']
    .map(name => [name, () => zapSounds.push(name)]));
const Hero = loadRogue('classes/basicHero', {
  Entity, Wand, dungeon, sfx: zapSfx, ...fov,
  hasLineOfSight: () => false,
  isGrassConcealed: () => false,
  terrainFor: () => terrain,
  gateZapRaises, nextGateDecayAfterHit, GATE_MAX_HEIGHT
}).default;

const GLYPH = { x: 6, y: 2 };
const GATE_TILES = [{ x: 5, y: 1 }, { x: 5, y: 2 }, { x: 5, y: 3 }];
function zapFixture() {
  zapSounds.length = 0;
  terrain.clearAllFeatures();
  for (const tile of GATE_TILES) terrain.setFeature(tile.x, tile.y, 'gate', { gateHeight: 0 });
  terrain.setFeature(GLYPH.x, GLYPH.y, 'glyph', { glyphKind: 'gate' });
  terrain.setFeature(3, 5, 'distillerTray', { bottleEmptySince: 1, bottleReadyAt: 11 });
  pathCalls.length = 0;
  terrainChanges = 0;
  const context = {
    entities: [], messages: [], visibleTiles: new Set(), simulationTime: 10,
    onWandZap: (_zap, onImpact) => onImpact?.()
  };
  const wand = Object.assign(Object.create(Wand.prototype), {
    name: 'Wand of Firebolt', type: 'item', identified: true,
    charges: 9, maxCharges: 9, level: 0, damageType: 'fire', roll: 6,
    damage() { this.charges -= 1; return this.roll; },
    wandEffects() { return []; }
  });
  const hero = Object.assign(Object.create(Hero.prototype), {
    context, backpack: [wand], x: 6, y: 4, effects: [], moving: false, zapping: true,
    canAct: () => true, spendTurn() {}, refreshUI() {}
  });
  wand.context = context;
  context.entities.push(hero, wand);
  context.throwMode = true;
  context.throwItem = wand;
  return { context, hero, wand };
}
const gateHeight = () => terrain.getTileState(GATE_TILES[0].x, GATE_TILES[0].y)?.gateHeight;

{
  const { context, hero, wand } = zapFixture();
  wand.roll = 6;
  hero.throwAt(GLYPH.x, GLYPH.y);
  assert.equal(gateHeight(), 1, 'a 6-damage fire hit raises the gate one step');
  assert.equal(terrain.getTileState(GLYPH.x, GLYPH.y)?.nextDecayAt, 11.001,
    'the decay clock restarts just after the next turn');
  assert.ok(terrainChanges >= 1, 'the gate change re-syncs visuals');
  assert.deepEqual(zapSounds, ['gateRise'], 'a counting hit sounds the rising clank');
}
{
  const { hero, wand } = zapFixture();
  wand.roll = 5;
  hero.throwAt(GLYPH.x, GLYPH.y);
  assert.equal(gateHeight(), 0, 'a 5-damage fire hit does not raise the gate');
  assert.equal(terrain.getTileState(GLYPH.x, GLYPH.y)?.nextDecayAt, undefined,
    'a short hit starts no decay clock');
  assert.deepEqual(zapSounds, ['gateThud'], 'a short fire hit sounds only the dull thud');
}
{
  const { hero, wand } = zapFixture();
  wand.damageType = 'ice';
  wand.roll = 12;
  hero.throwAt(GLYPH.x, GLYPH.y);
  assert.equal(gateHeight(), 0, 'a frost hit of any damage does not raise the gate');
  assert.deepEqual(zapSounds, ['gatePing'], 'a wrong-element hit sounds only the metallic ping');
}
{
  const { hero, wand } = zapFixture();
  wand.roll = 6;
  for (let i = 0; i < GATE_MAX_HEIGHT; i++) {
    hero.zapping = true;
    hero.context.throwMode = true;
    hero.context.throwItem = wand;
    hero.throwAt(GLYPH.x, GLYPH.y);
  }
  assert.equal(gateHeight(), GATE_MAX_HEIGHT, 'six counting hits lock the gate open');
  assert.equal(terrain.getTileState(GLYPH.x, GLYPH.y)?.nextDecayAt, undefined,
    'a locked gate never sinks');
  assert.deepEqual(pathCalls.map(c => `${c.x},${c.y}:${c.walkable}`).sort(),
    GATE_TILES.map(t => `${t.x},${t.y}:true`).sort(),
    'locking the gate opens every gate tile on the path grid');
  assert.equal(terrain.getTileState(3, 5)?.bottleReadyAt, undefined,
    'locking the gate cancels any distiller bottle in progress');
  assert.ok(zapSounds.includes('gateLock') && zapSounds.includes('steamSigh'),
    'locking sounds the final clank and the steam sigh');
}

// --- Zapping Dwij's glyph: any firebolt wakes him once he has spoken ----------
const statueMessages = [];
function statueZapFixture(stage, damageType = 'fire', roll = 1) {
  zapSounds.length = 0;
  terrain.clearAllFeatures();
  terrain.setFeature(6, 2, 'statue', { statueState: stage });
  terrain.setFeature(7, 2, 'glyph', { glyphKind: 'statue' });
  const context = {
    entities: [], messages: [], visibleTiles: new Set(), simulationTime: 10,
    onWandZap: (_zap, onImpact) => onImpact?.()
  };
  dungeon.log = (_context, message) => statueMessages.push(message);
  const wand = Object.assign(Object.create(Wand.prototype), {
    name: 'Wand of Firebolt', type: 'item', identified: true,
    charges: 9, maxCharges: 9, level: 0, damageType, roll,
    damage() { this.charges -= 1; return this.roll; },
    wandEffects() { return []; }
  });
  const hero = Object.assign(Object.create(Hero.prototype), {
    context, backpack: [wand], x: 7, y: 4, effects: [], moving: false, zapping: true,
    canAct: () => true, spendTurn() {}, refreshUI() {}
  });
  wand.context = context;
  context.entities.push(hero, wand);
  context.throwMode = true;
  context.throwItem = wand;
  hero.throwAt(7, 2);
  return terrain.getTileState(6, 2)?.statueState;
}
assert.equal(statueZapFixture(2, 'fire', 1), 3,
  'even a weakest-roll firebolt wakes Dwij once he has spoken');
assert.deepEqual(zapSounds, ['wakeStone'], 'waking sounds the breaking stone');
assert.equal(statueZapFixture(2, 'ice', 12), 2, 'frost never wakes him');
assert.equal(statueZapFixture(0, 'fire', 12), 0, 'fire on a silent stone wakes nobody');
assert.deepEqual(zapSounds, ['glyphSizzle'], 'fire on the silent stone only sizzles');
assert.equal(statueZapFixture(1, 'fire', 12), 1, 'fire before he has spoken wakes nobody');
assert.match(statueMessages.at(-1), /stone eyes are dull/, 'the silent stone answers fire with dull eyes');

// --- Scene factory tick: decay and distiller ----------------------------------
const Phaser = { Scene: class {}, Math: { Between: (min, max) => max } };
class FakeFlask {
  constructor(context, x, y) {
    Object.assign(this, { name: 'Potion of Liquid Flame', type: 'item', count: 1, context, x, y });
  }
}
const sceneMessages = [];
const sceneDungeon = {
  log: (_context, message) => sceneMessages.push(message),
  getPathGrid: () => ({ setWalkableAt: () => {} }),
  onTerrainChanged: () => {}
};
const appliedEffects = [];
const sceneSounds = [];
const sceneSfx = Object.fromEntries(
  ['gateSink', 'flaskReady', 'step', 'departUp', 'stairsCrash', 'stairs', 'stoneGrind',
    'dialogPop', 'dialogTick', 'stoneBump', 'distillerDrip']
    .map(name => [name, () => sceneSounds.push(name)]));
const sceneTerrain = createTerrain();
let sceneRemoved = [];
const sceneBindings = {
  Phaser, dungeon: sceneDungeon, sfx: sceneSfx,
  terrainFor: () => sceneTerrain,
  gateDecaySteps, distillerReadyAt, countLiquidFlameFlasks, stairsAccidentTriggers, factoryUpstairsLocked,
  FACTORY_GATE_MAX_HEIGHT: GATE_MAX_HEIGHT,
  isModalOpen,
  startDialogue, advanceDialogue, DWIJ_STORY_DIALOG, DWIJ_AWAKENING_DIALOG,
  LIQUID_FLAME_POTION_NAME: 'Potion of Liquid Flame',
  applyEffect: (target, effect) => appliedEffects.push({ target, effect }),
  createBurningEffect: (duration) => ({ id: 'burning', duration }),
  removeEntity: (_context, entity) => sceneRemoved.push(entity)
};
// The scene's loot table references every item/monster class at load time;
// bind lightweight stand-ins like the progression suite does.
const sceneSource = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
for (const match of sceneSource.matchAll(/import (\w+) from "\.\/(?:items|monsters)\/[^";]+";/g)) {
  sceneBindings[match[1]] = class { constructor(context, x, y) { Object.assign(this, { context, x, y }); } };
}
sceneBindings.PotionOfLiquidFlame = FakeFlask;
sceneBindings.TieredWeapon = class { constructor(context, x, y) { Object.assign(this, { context, x, y }); } };
sceneBindings.TieredArmor = sceneBindings.TieredWeapon;
sceneBindings.NON_REMAINS_EQUIPMENT_SCALE = 1;
const { Scene0 } = load('src/games/rogue0/scene0.ts', sceneBindings);
function factoryScene() {
  sceneTerrain.clearAllFeatures();
  for (const tile of GATE_TILES) sceneTerrain.setFeature(tile.x, tile.y, 'gate', { gateHeight: 0 });
  sceneTerrain.setFeature(GLYPH.x, GLYPH.y, 'glyph', { glyphKind: 'gate' });
  sceneTerrain.setFeature(3, 5, 'distillerTray', {});
  const scene = Object.create(Scene0.prototype);
  scene.ended = false;
  scene.context = {
    floor: 10, simulationTime: 0, entities: [], messages: sceneMessages,
    visibleTiles: new Set(['3,5'])
  };
  return scene;
}
const trayFlasks = (scene, x = 3, y = 5) =>
  scene.context.entities.filter(e => e.name === 'Potion of Liquid Flame' && e.x === x && e.y === y);

{
  const scene = factoryScene();
  // Gate decay: due just after the next turn, then one step per turn.
  sceneTerrain.setFeature(GATE_TILES[0].x, GATE_TILES[0].y, 'gate', { gateHeight: 3 });
  sceneTerrain.setFeature(GLYPH.x, GLYPH.y, 'glyph', { glyphKind: 'gate', nextDecayAt: 10.001 });
  scene.context.simulationTime = 10;
  scene.tickFactory();
  assert.equal(sceneTerrain.getTileState(GATE_TILES[0].x, GATE_TILES[0].y)?.gateHeight, 3,
    'no decay before its moment');
  scene.context.simulationTime = 10.001;
  sceneSounds.length = 0;
  scene.tickFactory();
  assert.equal(sceneTerrain.getTileState(GATE_TILES[0].x, GATE_TILES[0].y)?.gateHeight, 2,
    'the gate sinks one step when the turn passes unhit');
  assert.deepEqual(sceneSounds, ['gateSink'], 'sinking sounds the descending clank');
  scene.context.simulationTime = 15;
  scene.tickFactory();
  assert.equal(sceneTerrain.getTileState(GATE_TILES[0].x, GATE_TILES[0].y)?.gateHeight, 0,
    'steps missed while away catch up and sink the gate shut');
  assert.equal(sceneTerrain.getTileState(GLYPH.x, GLYPH.y)?.nextDecayAt, undefined,
    'a shut gate has no decay clock');
}
{
  const scene = factoryScene();
  // Distiller: empty tray starts a 10-turn bottle; a flask in the tray waits.
  scene.tickFactory();
  assert.equal(sceneTerrain.getTileState(3, 5)?.bottleReadyAt, 10,
    'an empty tray starts the next bottle at once');
  scene.context.simulationTime = 9.99;
  scene.tickFactory();
  assert.equal(trayFlasks(scene).length, 0, 'no flask before ten turns pass');
  scene.context.simulationTime = 10;
  sceneSounds.length = 0;
  scene.tickFactory();
  assert.equal(trayFlasks(scene).length, 1, 'the flask appears after ten empty turns');
  assert.deepEqual(sceneSounds, ['flaskReady'], 'a visible bottling sounds the glass clink');
  assert.equal(sceneTerrain.getTileState(3, 5)?.bottleReadyAt, undefined, 'the timer clears once bottled');
  assert.match(sceneMessages.at(-1), /distiller tray/, 'a visible bottling is announced');

  // Taking the flask away starts the next bottle even though the hero still
  // carries the first one (it is in the entity list, but not on the tray).
  const first = trayFlasks(scene)[0];
  first.x = 9; first.y = 9; // carried away from the tray
  scene.context.simulationTime = 11;
  scene.tickFactory();
  assert.equal(sceneTerrain.getTileState(3, 5)?.bottleReadyAt, 21,
    'the next bottle starts once the tray stands empty');
  scene.time = { now: 1000 };
  sceneSounds.length = 0;
  scene.updateDistillerDripSound();
  scene.updateDistillerDripSound();
  assert.deepEqual(sceneSounds, ['distillerDrip'], 'a visible refill drips at most once per brief interval');
  scene.context.simulationTime = 21;
  scene.tickFactory();
  assert.equal(trayFlasks(scene).length, 1, 'a second flask waits in the tray');
  assert.notEqual(trayFlasks(scene)[0], first, 'the tray flask is newly bottled');

  // A flask standing in the tray blocks further production indefinitely.
  scene.context.simulationTime = 100;
  scene.tickFactory();
  assert.equal(trayFlasks(scene).length, 1, 'no pile grows in the tray itself');

  // Once the gate is fully open, production is over for good.
  scene.context.entities = scene.context.entities.filter(e => e.x !== 3 || e.y !== 5);
  sceneTerrain.setFeature(GATE_TILES[0].x, GATE_TILES[0].y, 'gate', { gateHeight: 6 });
  scene.context.simulationTime = 101;
  scene.tickFactory();
  scene.context.simulationTime = 200;
  scene.tickFactory();
  assert.equal(trayFlasks(scene).length, 0, 'no flask is ever bottled after the gate opens');
  assert.equal(sceneTerrain.getTileState(3, 5)?.bottleReadyAt, undefined,
    'an open gate cancels any bottle in progress');
}

// --- Stairs accident ------------------------------------------------------------
function accidentScene(floor, carriedCount) {
  sceneRemoved = [];
  appliedEffects.length = 0;
  sceneMessages.length = 0;
  sceneSounds.length = 0;
  const flask = { name: 'Potion of Liquid Flame', type: 'item', count: carriedCount, x: undefined, y: undefined };
  const backpack = carriedCount > 0 ? [flask] : [];
  const player = Object.assign(Object.create(Hero.prototype), {
    backpack, effects: [],
    getAllItems() { return [...this.backpack]; },
    removeItem(item) {
      if (item.count > 1) { item.count -= 1; return; }
      this.backpack = this.backpack.filter(candidate => candidate !== item);
    }
  });
  const scene = factoryScene();
  scene.context.floor = floor;
  scene.context.player = player;
  scene.context.entities.push(player, flask);
  return { scene, player, flask };
}
{
  const { scene, player, flask } = accidentScene(10, 7);
  scene.liquidFlameStairsAccident('down');
  assert.equal(player.backpack.length, 0, 'seven flasks down: every flask is gone');
  assert.equal(sceneRemoved.includes(flask), true, 'the shattered stack leaves the world');
  assert.deepEqual(appliedEffects.map(a => [a.effect.id, a.effect.duration]), [['burning', 12]],
    'the hero catches fire like drinking a flask');
  assert.match(sceneMessages.at(-1), /fall down the stairs, shattering/);
  assert.deepEqual(sceneSounds, ['stairsCrash'], 'the accident sounds the shattering crash');
}
{
  const { scene, player } = accidentScene(10, 6);
  scene.liquidFlameStairsAccident('down');
  assert.equal(player.backpack.length, 1, 'six flasks cross safely');
  assert.equal(appliedEffects.length, 0, 'no burning at the limit');
}
{
  const { scene, player } = accidentScene(10, 9);
  scene.liquidFlameStairsAccident('up');
  assert.equal(player.backpack.length, 0, 'nine flasks up towards the shop: every flask is gone');
  assert.match(sceneMessages.at(-1), /tumble on the steps/, 'the upward accident has its own message');
}
{
  const { scene, player } = accidentScene(9, 7);
  scene.liquidFlameStairsAccident('down');
  assert.equal(player.backpack.length, 0, 'seven flasks down into floor 10 also shatter');
}
{
  const { scene, player } = accidentScene(5, 7);
  scene.liquidFlameStairsAccident('down');
  scene.liquidFlameStairsAccident('up');
  assert.equal(player.backpack.length, 1, 'stairs elsewhere in the dungeon never trigger the accident');
  assert.equal(appliedEffects.length, 0);
}

// --- Floor 10 upstairs lock: hero waits for the gate, Dwij does not ------------
// (Dwij's own walk to the upstairs is covered by the departure test below.)
{
  const scene = factoryScene();
  const carried = [];
  const player = {
    x: 9, y: 9, canAct: () => true,
    getAllItems: () => [...carried],
    removeItem(item) { const index = carried.indexOf(item); if (index >= 0) carried.splice(index, 1); }
  };
  scene.context.player = player;
  scene.context.entities = [player];
  scene.context.upstairsX = 9;
  scene.context.upstairsY = 9;
  const savedFloor9 = { down: { x: 4, y: 5 } };
  scene.floors = new Map([[9, savedFloor9]]);
  let restored;
  let saved = false;
  scene.restoreFloor = (...args) => { restored = args; };
  scene.saveFloor = () => { saved = true; };

  sceneMessages.length = 0;
  scene.tryAscend();
  assert.equal(restored, undefined, 'the hero cannot ascend while the gate is shut');
  assert.equal(saved, false, 'a blocked ascent does not save the floor');
  assert.match(sceneMessages.at(-1), /upstairs is locked until the iron gate stands open/);

  sceneTerrain.setFeature(GATE_TILES[0].x, GATE_TILES[0].y, 'gate', { gateHeight: 5 });
  scene.tryAscend();
  assert.equal(restored, undefined, 'a part-raised gate does not unlock the upstairs');

  sceneTerrain.setFeature(GATE_TILES[0].x, GATE_TILES[0].y, 'gate', { gateHeight: 6 });
  scene.tryAscend();
  assert.deepEqual(restored, [9, savedFloor9, { x: 4, y: 5 }], 'locking the gate open lets the hero ascend');
  assert.equal(saved, true);
  assert.match(sceneMessages.at(-1), /You ascend to floor 9\./);

  // The lock does not retire the anti-hoarding accident: once the gate is
  // open, seven carried flasks still shatter on the way up (and the hero
  // still ascends).
  const flask = { name: 'Potion of Liquid Flame', type: 'item', count: 7 };
  carried.push(flask);
  sceneRemoved = [];
  restored = undefined;
  scene.tryAscend();
  assert.equal(carried.length, 0, 'seven flasks up after the gate opens still shatter');
  assert.equal(sceneRemoved.includes(flask), true);
  assert.equal(restored?.[0], 9, 'the accident does not block the ascent itself');
}

// --- Engaging Dwij, talking, and his walk to the upstairs ----------------------
function dialogScene(stage) {
  const scene = factoryScene();
  sceneTerrain.clearAllFeatures();
  sceneTerrain.setFeature(2, 9, 'statue', { statueState: stage });
  sceneTerrain.setFeature(3, 9, 'glyph', { glyphKind: 'statue' });
  const level = Array.from({ length: 12 }, () => Array(16).fill(0));
  const player = {
    x: 2, y: 8, canAct: () => true, inputBuffer: [1], walkPath: [{ x: 2, y: 9 }],
    walkTargetEntity: {}, effects: [], getAllItems: () => []
  };
  scene.context.currentLevel = level;
  scene.context.upstairsX = 9;
  scene.context.upstairsY = 9;
  scene.context.player = player;
  scene.context.entities = [player];
  scene.map = { tileToWorldX: x => x * 16, tileToWorldY: y => y * 16 };
  scene.context.map = scene.map;
  scene.cameras = { main: { worldView: { x: 0, y: 0, width: 320, height: 320 } } };
  const chain = (extra = {}) => Object.assign({
    setDepth() { return this; }, setVisible() { return this; }, setPosition() { return this; },
    // Real text re-wraps (and shrinks to the wrap width) when the width changes.
    setWordWrapWidth(width) { this.wrapWidth = width; this.width = Math.min(216, width); return this; },
    add() { return this; }, setText() { return this; }, clear() { return this; },
    fillStyle() { return this; }, lineStyle() { return this; },
    fillTriangle() { return this; }, fillRoundedRect() { return this; }, strokeRoundedRect() { return this; }
  }, extra);
  scene.add = {
    container: () => chain(),
    graphics: () => chain(),
    text: () => chain({ width: 120, height: 36 })
  };
  scene.syncFeatures = () => {};
  return { scene, player };
}
const statueAt = () => {
  let found;
  sceneTerrain.forEachFeature((x, y, tile) => {
    if (tile.feature === 'statue') found = { x, y, stage: tile.statueState ?? 0 };
  });
  return found;
};
{
  const { scene, player } = dialogScene(0);
  sceneSounds.length = 0;
  assert.equal(scene.tryEngageDwij(2, 9), true, 'walking into the silent stone is consumed');
  assert.deepEqual(sceneSounds, ['stoneBump'], 'the silent stone answers with a dull bump');
  assert.equal(scene.context.dialog, undefined, 'a silent stone starts no conversation');
  assert.equal(player.x, 2, 'the hero never enters the statue tile');
  assert.equal(player.y, 8);
}
{
  const { scene, player } = dialogScene(1);
  sceneSounds.length = 0;
  assert.equal(scene.tryEngageDwij(2, 9), true, 'walking into the listening statue engages Dwij');
  assert.deepEqual(sceneSounds, ['dialogPop'], 'opening the bubble pops');
  assert.equal(scene.context.dialog?.scriptId, 'dwij-story');
  assert.equal(scene.context.dialog?.index, 0);
  assert.equal(player.x, 2, 'engaging leaves the hero on his own tile');
  assert.ok(scene.dialogBubbleBounds, 'the speech bubble is laid out beside Dwij');
  // Phone portrait (360 CSS px at zoom 2 => 180 world units wide): the bubble
  // must re-wrap and stay fully on screen instead of spilling off the edge.
  scene.cameras.main.worldView = { x: 0, y: 0, width: 180, height: 422 };
  scene.syncDialogBubble();
  const portraitBounds = scene.dialogBubbleBounds;
  assert.ok(portraitBounds.x >= 4 && portraitBounds.x + portraitBounds.w <= 180 - 4,
    `the bubble fits a portrait phone screen (${portraitBounds.x}..${portraitBounds.x + portraitBounds.w} of 180)`);
  assert.equal(portraitBounds.w, 172, 'the bubble takes the full portrait width minus margins');
  sceneSounds.length = 0;
  scene.advanceDwijDialog();
  assert.deepEqual(sceneSounds, ['dialogTick'], 'advancing a line ticks');
  assert.equal(scene.context.dialog?.index, 1, 'advancing moves to the next line');
  scene.advanceDwijDialog();
  scene.advanceDwijDialog();
  assert.equal(scene.context.dialog, undefined, 'the last line closes the conversation');
  assert.equal(statueAt().stage, 2, 'having spoken, Dwij is ready to be woken');
  assert.equal(scene.tryEngageDwij(2, 9), true);
  assert.equal(scene.context.dialog, undefined, 'a spoken-to stone starts no new conversation');

  // Awake at last: engaging him teaches fusion, and ending that talk —
  // by leaving the last line or skipping — sends him walking upstairs.
  sceneTerrain.setFeature(2, 9, 'statue', { statueState: 3 });
  assert.equal(scene.tryEngageDwij(2, 9), true);
  assert.equal(scene.context.dialog?.scriptId, 'dwij-awakening');
  scene.skipDwijDialog();
  assert.equal(scene.context.dialog, undefined);
  assert.equal(statueAt().stage, 4, 'finishing the awakening talk sets Dwij walking');

  const walked = [];
  sceneSounds.length = 0;
  for (let i = 0; i < 16 && statueAt(); i++) {
    scene.context.simulationTime += 1;
    scene.tickFactory();
    const now = statueAt();
    if (now) walked.push(`${now.x},${now.y}`);
  }
  assert.equal(statueAt(), undefined, 'reaching the upstairs, Dwij disappears');
  assert.ok(sceneSounds.includes('step'), 'his walk sounds footsteps');
  assert.equal(sceneSounds.at(-1), 'departUp', 'arriving upstairs sounds the fading climb');
  assert.ok(walked.length >= 6, 'he walks tile by tile rather than vanishing at once');
  const [firstX, firstY] = walked[0].split(',').map(Number);
  assert.ok(Math.abs(firstX - 2) + Math.abs(firstY - 9) === 1,
    'his first step leaves the statue tile one tile at a time (detouring around his glyph stone)');
  const last = walked.at(-1).split(',').map(Number);
  assert.ok(Math.abs(last[0] - 9) + Math.abs(last[1] - 9) === 1,
    'his last recorded tile stands next to the upstairs he disappears onto');
}

console.log('Factory gate: 6+ fire damage rule, decay and locking, distiller tray timing and cutoff, both-directions stairs accident, Dwij waking, bubble dialogue and departure passed');
