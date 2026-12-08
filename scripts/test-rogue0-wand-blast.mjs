import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('wand-blast');
import assert from 'node:assert/strict';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import { createGameContext } from '../src/games/rogue0/context.ts';
import { terrainFor } from '../src/games/rogue0/terrain.ts';
import { placeChasmFallen } from '../src/games/rogue0/chasmDrops.ts';
import { actionCost } from '../src/games/rogue0/timing.ts';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';
import { encodeGraph, decodeGraph } from '../src/games/rogue0/saveCodec.ts';
import * as fov from '../src/games/rogue0/fov.ts';
import { resolveEntityVisibility } from '../src/games/rogue0/actorVisibility.ts';

const load = (name, bindings = {}) => loadLogic(`src/games/rogue0/${name}.ts`, bindings);
const sfx = { step() {}, death() {} };
const Phaser = { Math: { Between: min => min } };
const { Entity, removeEntity } = load('entity', { sfx, actionCost });
const dungeon = load('dungeon', { sfx, terrainFor, removeEntity, ...fov,
  hasEffect: (...args) => effects.hasEffect(...args),
  applyEffect: (...args) => effects.applyEffect(...args),
  createStunnedEffect: (...args) => effects.createStunnedEffect(...args),
}).default;
const effects = load('effects', { dungeon, terrainFor, spawnEntityFloatingText() {} });
const Wand = load('items/wand', { Entity, dungeon, Phaser }).default;
const Blast = load('items/WandOfBlast', { Wand, dungeon }).default;
const Hero = load('classes/basicHero', { Entity, Wand, dungeon, terrainFor, ...fov,
  hasEffect: effects.hasEffect,
  resolveAttack() { throw Error('Blast is displacement, not a damage/accuracy roll'); },
}).default;
class Loot extends Entity {
  constructor(context) { super(); this.init(context); this.name = 'Loot'; this.type = 'item'; }
}
const Monster = load('monsters/monster', { Entity, Phaser, Gold: Loot,
  enemyCanSeePlayer: () => false, enemyTurn() {},
}).default;

function fixture(enemyX = 5, enemyY = 5, width = 14, height = 12) {
  const context = createGameContext();
  context.floor = 2;
  const level = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) =>
    x === 0 || y === 0 || x === width - 1 || y === height - 1 ? 1 : 0));
  context.currentLevel = level;
  dungeon.currentLevel = level;
  context.map = { tileToWorldX: x => x * 16, tileToWorldY: y => y * 16 };
  context.scene = { tweens: { killTweensOf() {}, add: config => config.onComplete?.() },
    events: { emit(event) { if (event === 'player-died') context.playerDeaths = (context.playerDeaths ?? 0) + 1; } } };
  context.visibleTiles = new Set(level.flatMap((row, y) => row.map((_, x) => `${x},${y}`)));
  const hero = Object.assign(new Entity(), { context, type: 'player', name: 'Hero', x: 3, y: 5,
    healthPoints: 30, backpack: [], walkPath: [], inputBuffer: [], actionReady: true,
    gainXp(n) { this.earnedXp = (this.earnedXp ?? 0) + n; },
    spendTurn(action) { this.spendTime(action); }, refreshUI() {},
  });
  Object.setPrototypeOf(hero, Hero.prototype);
  context.player = hero;
  const enemy = new Monster(context, { name: 'Victim', description: '', healthPoints: 10,
    movementSpeed: 1, attackDelay: 1, visionRadius: 8, attackDamage: 1, protection: 0,
    range: 0, loot: [Loot], initiallyAwake: true });
  Object.assign(enemy, { x: enemyX, y: enemyY });
  const wand = new Blast(context);
  wand.identified = true;
  hero.backpack.push(wand);
  context.entities = [hero, enemy];
  let impact;
  context.onWandZap = (_zap, callback) => { impact = callback; };
  const fire = () => {
    hero.zapping = true; context.throwMode = true; context.throwItem = wand;
    hero.throwAt(enemy.x, enemy.y);
  };
  return { context, hero, enemy, wand, level, tiles: terrainFor(context), fire, impact: () => impact?.() };
}

// Full firing route: one charge/action, bolt landing gates displacement, no damage.
{
  const f = fixture();
  f.fire();
  assert.equal(f.wand.charges, 2);
  assert.equal(f.hero.nextActionTime, 1);
  assert.equal(f.hero.moving, true);
  assert.equal(f.enemy.x, 5);
  f.impact();
  assert.equal(f.hero.moving, false);
  assert.deepEqual([f.enemy.x, f.enemy.y], [10, 5]);
  assert.equal(f.hero.x, 3, 'no distant recoil');
  assert.equal(f.enemy.healthPoints, 10);
  assert.equal(f.enemy.nextActionTime, 0, 'push does not spend victim actions');
  assert.equal(f.enemy.sleeping, false);
}

// Keep the actual Maw's 3x3 flying body visible along the slide, not at its
// already-reserved destination. Deferred tweens catch bugs hidden by the
// usual headless fixture's immediate onComplete callback.
for (const blocked of [false, true]) {
  const f = fixture(5, 5, 24);
  const Boss = load('monsters/boss', { Monster, PotionOfHealing: Loot,
    BOSS_TEXTURE: 'boss', generateBossTexture() {},
  }).default;
  const boss = new Boss(f.context);
  Object.assign(boss, { x: 5, y: 5 });
  f.context.entities = [f.hero, boss];
  const sprite = boss.sprite = {
    x: 80, y: 80,
    setPosition(x, y) { Object.assign(this, { x, y }); return this; },
  };
  const tweens = [];
  f.context.scene.tweens.add = config => { tweens.push(config); };
  if (blocked) f.level[5][10] = 1;
  const hp = boss.healthPoints;
  f.wand.applySpecialImpact(f.hero, boss);
  const endX = blocked ? 8 : 10;
  assert.deepEqual([boss.x, boss.y], [endX, 5], 'reserve the full footprint destination');
  assert.equal(boss.healthPoints, hp - (blocked ? 3 : 0));
  assert.equal(tweens.length, 1, 'one continuous slide, including a wall-shortened push');
  const tween = tweens[0];
  assert.equal(tween.targets, sprite);
  assert.deepEqual([tween.x, tween.y], [endX * 16, 80]);
  assert.equal(tween.duration, (endX - 5) * 60);
  assert.deepEqual([sprite.x, sprite.y], [80, 80], 'do not snap the sprite to the logical destination');
  assert.equal(boss.moving, true, 'scheduler waits until the slide completes');

  // Only the near edge of the Maw is in view. Its final footprint is out of
  // sight; rendering must not hide the entire animation at impact time.
  const view = { visibleTiles: new Set(['4,5', '5,5']), isSeen: () => true,
    isGrassConcealed: () => false, foreground: new Set([boss]) };
  assert.equal(resolveEntityVisibility(boss, view).rendered, true,
    'Maw stays visible at the start of knockback even when its destination is unseen');
  const destinationView = { ...view, visibleTiles: new Set([`${endX},5`]) };
  assert.equal(resolveEntityVisibility(boss, destinationView).rendered, false,
    'a visible destination must not reveal a sprite still outside sight');
  assert.equal(resolveEntityVisibility(boss, { ...view,
    isGrassConcealed: (x) => x <= 6 }).rendered, false,
  'concealment is checked at the animated footprint, not the destination');
  sprite.x = 6 * 16;
  assert.equal(resolveEntityVisibility(boss, view).rendered, true,
    'the trailing footprint edge remains visible during knockback');
  sprite.x = 7 * 16;
  assert.equal(resolveEntityVisibility(boss, view).rendered, false,
    'hide only after the animated body leaves sight');
  sprite.setPosition(tween.x, tween.y);
  tween.onComplete();
  assert.equal(boss.moving, false);
  assert.equal(resolveEntityVisibility(boss, view).rendered, false);
  assert.equal(resolveEntityVisibility(boss, destinationView).rendered, true);
  sprite.x = 80;
  assert.equal(resolveEntityVisibility(boss, view).rendered, false,
    'stationary actors use logical positions even if a sprite is stale');
}

// The visibility fix is shared, not boss-specific. Exercise real grounded,
// flying and tall/disguised monsters in every blast direction, plus the
// cardinal one-tile knockback used by geysers and equipment push glyphs.
const pushMonsters = [
  load('monsters/goblin', { Monster, generateGoblinArrowTexture() {} }).default,
  load('monsters/swarmOfFlies', { Monster, FLY_SWARM_TEXTURE: 'flies',
    generateFlySwarmTexture() {} }).default,
  load('monsters/mimic', { Monster, CHEST_TEXTURE: 'chest', MIMIC_TEXTURE: 'mimic',
    PotionOfHealing: class {}, BerserkPotion: class {}, Ration: class {}, StoneOfInfusion: class {},
    WandOfFirebolt: class {}, WandOfFrost: class {}, WandOfLightning: class {}, WandOfBlast: class {},
    RingOfAccuracy: class {}, RingOfEvasion: class {}, RingOfElements: class {}, RingOfHaste: class {},
    RingOfMight: class {} }).default,
];
const directions = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
for (const Creature of pushMonsters) {
  for (const [dx, dy] of directions) {
    for (const mode of ['blast', 'wall', 'knockback']) {
      if (mode === 'knockback' && dx && dy) continue;
      const f = fixture(10, 10, 24, 24);
      const actor = new Creature(f.context);
      Object.assign(actor, { x: 10, y: 10 });
      f.context.entities = [f.hero, actor];
      const sprite = actor.sprite = {
        x: 160, y: 160,
        setPosition(x, y) { Object.assign(this, { x, y }); return this; },
        setTexture() { return this; },
      };
      const tweens = [];
      f.context.scene.tweens.add = config => { tweens.push(config); };
      if (mode === 'wall') f.level[10 + dy * 4][10 + dx * 4] = 1;
      if (actor.isFlying) {
        f.tiles.setFeature(10 + dx, 10 + dy, 'chasm');
        f.tiles.setFeature(10 + dx * 2, 10 + dy * 2, 'chasm');
      }
      const view = { visibleTiles: new Set(['10,10']), isSeen: () => true,
        isGrassConcealed: () => false, foreground: new Set([actor]) };
      f.context.visibleTiles = view.visibleTiles;
      const label = `${actor.name} ${mode} (${dx},${dy})`;
      if (mode === 'knockback') assert.equal(dungeon.knockback(f.context, actor, dx, dy), true, label);
      else dungeon.blastPush(f.context, actor, dx, dy, 5);
      const distance = mode === 'knockback' ? 1 : mode === 'wall' ? 3 : 5;
      assert.deepEqual([actor.x, actor.y], [10 + dx * distance, 10 + dy * distance], label);
      assert.equal(tweens.length, 1, `${label}: one movement tween`);
      const tween = tweens[0];
      assert.equal(tween.targets, sprite, label);
      assert.deepEqual([tween.x, tween.y], [actor.x * 16, actor.y * 16], label);
      assert.deepEqual([sprite.x, sprite.y], [160, 160], `${label}: no initial snap`);
      assert.equal(actor.moving, true, label);
      assert.equal(resolveEntityVisibility(actor, view).rendered, true, `${label}: visible at start`);
      const destinationView = { ...view, visibleTiles: new Set([`${actor.x},${actor.y}`]) };
      assert.equal(resolveEntityVisibility(actor, destinationView).rendered, false,
        `${label}: do not reveal the unseen starting sprite from its destination`);
      assert.equal(resolveEntityVisibility(actor, { ...view, isGrassConcealed: () => true }).rendered,
        actor.visibleAboveGrass, `${label}: preserve ordinary concealment and the mimic exception`);
      sprite.setPosition(160 + dx * 4, 160 + dy * 4);
      assert.equal(resolveEntityVisibility(actor, view).rendered, true, `${label}: still leaving the visible tile`);
      sprite.setPosition(160 + dx * 12, 160 + dy * 12);
      assert.equal(resolveEntityVisibility(actor, view).rendered, false, `${label}: now outside sight`);
      sprite.setPosition(tween.x, tween.y);
      tween.onComplete();
      assert.equal(actor.moving, false, label);
      assert.equal(resolveEntityVisibility(actor, destinationView).rendered, true, `${label}: arrival`);
    }
  }
}

// Upgrades, recharging and save graphs retain the utility wand's prototype.
{
  const f = fixture();
  f.wand.level = 1; f.wand.onUpgrade();
  assert.equal(f.wand.maxCharges, 4);
  f.wand.charges = 2;
  f.wand.description = 'Pushes an enemy up to 3 tiles away.'; // Older save text.
  const registry = { './items/WandOfBlast.ts:default': Blast };
  const graph = encodeGraph({ backpack: [f.wand], quickslots: [f.wand] }, registry);
  const restored = decodeGraph(JSON.parse(JSON.stringify(graph)), registry, item => { item.context = f.context; });
  const wand = restored.backpack[0];
  assert.ok(wand instanceof Blast);
  assert.equal(wand, restored.quickslots[0]);
  assert.equal(wand.charges, 2);
  for (let i = 0; i < 20; i++) wand.refresh();
  assert.equal(wand.charges, 3);
  wand.applySpecialImpact(f.hero, f.enemy);
  assert.equal(f.enemy.x, 11, 'saved +1 wand pushes six tiles');
  assert.equal(f.enemy.healthPoints, 10);
  assert.match(wand.baseDescription, /Push distance: 6 tiles/);
  assert.doesNotMatch(wand.baseDescription, /up to 3 tiles/);
}

// Base distance and each upgrade apply to both the enemy and point-blank recoil.
for (const level of [0, 1, 2, 3, 8]) {
  const f = fixture(19, 5, 40);
  f.hero.x = 18;
  f.wand.level = level;
  const distance = 5 + level;
  f.fire(); f.impact();
  assert.equal(f.enemy.x, 19 + distance);
  assert.equal(f.hero.x, 18 - distance);
  assert.equal(effects.hasEffect(f.enemy, 'stunned'), false);
  assert.equal(effects.hasEffect(f.hero, 'stunned'), false);
  assert.equal(f.wand.charges, 2, 'greater distance still costs one charge');
  assert.match(f.wand.baseDescription, new RegExp(`Push distance: ${distance} tiles`));
}

// Upgraded blasts still resolve every intervening tile, not just the endpoint.
for (const hazard of ['wall', 'chasm']) {
  const f = fixture(5, 5, 30);
  f.wand.level = 3;
  if (hazard === 'wall') f.level[5][11] = 1;
  else f.tiles.setFeature(11, 5, 'chasm');
  f.fire(); f.impact();
  if (hazard === 'wall') {
    assert.equal(f.enemy.x, 10);
    assert.equal(f.enemy.healthPoints, 7, 'later impact deals damage once');
    assert.equal(f.enemy.effects.find(e => e.id === 'stunned')?.duration, 3);
  } else {
    assert.equal(f.enemy.healthPoints, 0);
    assert.equal(f.context.chasmFallenItems.get(3).length, 1);
  }
}

// Immediate wall, later wall, closed/secret doors, boundaries; no wall clipping.
for (const blocker of ['wall', 'later-wall', 'door', 'secretDoor', 'boundary']) {
  const f = fixture();
  const x = blocker === 'later-wall' ? 8 : 6;
  if (blocker.includes('wall')) f.level[5][x] = 1;
  else if (blocker === 'boundary') f.enemy.x = 12;
  else f.tiles.setFeature(x, 5, blocker, { door: 'closed' });
  f.fire(); f.impact();
  assert.equal(f.enemy.x, blocker === 'boundary' ? 12 : x - 1);
  assert.equal(f.enemy.effects.find(e => e.id === 'stunned')?.duration, 3);
  assert.equal(f.enemy.healthPoints, 7);
}
for (const anchored of [false, true]) {
  const f = fixture();
  if (anchored) effects.applyEffect(f.enemy, effects.createRootedEffect());
  else f.context.entities.push(Object.assign(new Entity(), { type: 'enemy', healthPoints: 10, x: 6, y: 5 }));
  f.fire(); f.impact();
  assert.equal(f.enemy.x, 5);
  assert.equal(effects.hasEffect(f.enemy, 'stunned'), false, 'bodies and roots are not walls');
  assert.equal(f.enemy.healthPoints, 10, 'bodies and roots cause no impact damage');
}

// Diagonal displacement and recoil, without changing actor scheduling deadlines.
{
  const f = fixture(4, 6);
  f.fire(); f.impact();
  assert.deepEqual([f.enemy.x, f.enemy.y], [8, 10]);
  assert.equal(effects.hasEffect(f.enemy, 'stunned'), true, 'longer diagonal push reaches the wall');
  assert.deepEqual([f.hero.x, f.hero.y], [1, 3]);
  assert.equal(effects.hasEffect(f.hero, 'stunned'), true, 'diagonal recoil reaches boundary');
  assert.equal(f.enemy.healthPoints, 7);
  assert.equal(f.hero.healthPoints, 27, 'recoil damages the hero too');
  assert.equal(f.hero.canAct(), false);
}

// Adjacent hits recoil even if the enemy falls/dies; normal monster death queues
// actual loot and XP exactly once, and the lower floor distributes it safely.
{
  const f = fixture(4);
  f.tiles.setFeature(5, 5, 'chasm');
  f.tiles.setFeature(2, 5, 'chasm');
  f.hero.walkPath = [[8, 5]]; f.hero.inputBuffer = ['right'];
  f.fire(); f.impact();
  assert.equal(f.enemy.healthPoints, 0);
  assert.equal(f.context.entities.includes(f.enemy), false);
  assert.equal(f.context.kills, 1);
  assert.equal(f.hero.earnedXp, 5);
  assert.equal(f.context.pendingFall, true, 'recoil queues the normal player fall');
  assert.equal(f.hero.x, 2);
  assert.equal(f.hero.healthPoints, 30, 'arrival, not blast impact, applies fall damage');
  assert.deepEqual(f.hero.walkPath, []); assert.deepEqual(f.hero.inputBuffer, []);
  const loot = f.context.chasmFallenItems.get(3)[0];
  assert.ok(loot instanceof Loot);
  assert.equal(f.context.entities.includes(loot), false);
  f.context.floor = 3;
  f.context.scene = undefined; // Placement supports headless floor construction.
  const placed = placeChasmFallen(f.context, f.level, new Set(['3,5']), 14);
  assert.deepEqual(placed, [loot]);
  assert.notEqual(f.tiles.getFeature(loot.x, loot.y), 'chasm');
  assert.equal(f.level[loot.y][loot.x], 0);
  assert.deepEqual(placeChasmFallen(f.context, f.level, new Set(), 14), []);
}

// Levitation protects either side; large bodies fall when any occupied cell
// crosses the rim, even when their anchor remains on solid ground.
for (const player of [false, true]) {
  const f = fixture(4);
  const actor = player ? f.hero : f.enemy;
  effects.applyEffect(actor, effects.createLevitatingEffect());
  f.tiles.setFeature(player ? 2 : 5, 5, 'chasm');
  f.fire(); f.impact();
  assert.equal(actor.healthPoints, player ? 27 : 10, 'flight prevents falls but not recoil wall damage');
  assert.ok(f.context.entities.includes(actor));
  assert.ok(!f.context.pendingFall);
}
{
  const f = fixture(5);
  Object.defineProperty(f.enemy, 'footprint', { value: { width: 2, height: 2, originX: 0, originY: 0 } });
  f.tiles.setFeature(7, 6, 'chasm');
  f.fire(); f.impact();
  assert.equal(f.enemy.healthPoints, 0);
  assert.equal(f.context.chasmFallenItems.get(3).length, 1);
}

// Large bodies collide if any leading body cell hits a wall.
{
  const f = fixture();
  Object.defineProperty(f.enemy, 'footprint', { value: { width: 2, height: 2, originX: 0, originY: 0 } });
  f.level[6][7] = 1;
  f.fire(); f.impact();
  assert.equal(f.enemy.x, 5);
  assert.equal(f.enemy.healthPoints, 7);
}

// Lethal impacts use normal death hooks once, including loot/XP and hero death.
for (const player of [false, true]) {
  const f = fixture(4);
  const actor = player ? f.hero : f.enemy;
  actor.healthPoints = 3;
  f.level[5][player ? 2 : 5] = 1;
  f.fire(); f.impact();
  assert.equal(actor.healthPoints, 0);
  assert.equal(f.context.entities.includes(actor), false);
  dungeon.blastPush(f.context, actor, 1, 0, 5);
  if (player) assert.equal(f.context.playerDeaths, 1);
  else {
    assert.equal(f.context.kills, 1);
    assert.equal(f.hero.earnedXp, 5);
    assert.equal(f.context.entities.filter(e => e instanceof Loot).length, 1);
    assert.equal(f.context.chasmFallenItems?.size ?? 0, 0, 'wall kills leave loot on this floor');
    assert.equal(f.hero.healthPoints, 27, 'fatal enemy collision still recoils the hero');
  }
}

// Invalid/empty shots retain existing targeting and charge rules.
{
  const f = fixture();
  f.level[5][4] = 1;
  f.fire(); f.impact();
  assert.equal(f.wand.charges, 3);
  assert.equal(f.hero.nextActionTime, 0);
  assert.equal(f.enemy.x, 5);
}
{
  const f = fixture();
  f.context.entities = [f.hero];
  f.fire(); f.impact();
  assert.equal(f.wand.charges, 2);
  assert.equal(f.hero.x, 3);
  assert.equal(f.hero.moving, false);
}

// Stuns skip exactly three actions on both sides and do not expire on world
// ticks. Healing can cure them; save restoration retains remaining actions.
for (const player of [false, true]) {
  const f = fixture();
  const actor = player ? f.hero : f.enemy;
  let turns = 0;
  actor.turn = () => { turns++; };
  f.hero.turn = () => { if (player) turns++; };
  if (player) f.enemy.turn = () => f.enemy.spendTime('wait');
  for (const entity of f.context.entities) {
    entity.refresh = () => {};
    entity.tickEffects = () => effects.tickEffects(entity, f.context);
  }
  const manager = new TurnManager({ ...effects, log() {} });
  manager.reset(f.context.entities);
  effects.applyEffect(actor, effects.createStunnedEffect());
  f.context.simulationTime = 10;
  effects.tickEffects(actor, f.context);
  assert.equal(actor.effects[0].duration, 3);
  const saved = JSON.parse(JSON.stringify(actor.effects));
  const { restoreEffects } = load('saveEffects', { effects, ChaliceOfBlood: class {} });
  actor.effects = restoreEffects(saved);
  if (!player) f.hero.nextActionTime = 4;
  manager.update(f.context.entities);
  assert.equal(turns, 1, 'first real action after the three skipped actions');
  assert.equal(effects.hasEffect(actor, 'stunned'), false);
  assert.equal(actor.nextActionTime, 3);
  effects.applyEffect(actor, effects.createStunnedEffect());
  assert.deepEqual(effects.cureDebuffs(actor), ['Stunned']);
}
console.log('Rogue0 wand blast: firing, walls/stuns, recoil, diagonals, roots/bodies, flight, large bodies, chasm loot, scheduler and effect persistence passed');
