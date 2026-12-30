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
let deathSounds = 0;
const sfx = { step() {}, death() { deathSounds++; } };
const Phaser = { Math: { Between: min => min } };
const floatingTexts = [];
const { Entity, removeEntity } = load('entity', { sfx, actionCost });
const dungeon = load('dungeon', { sfx, terrainFor, removeEntity, ...fov,
  spawnEntityFloatingText: (entity, text) => floatingTexts.push({ entity, text }),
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

// Announce the cast, not a later, possibly hidden impact.
for (const [element, cue] of Object.entries({ magic: 'blast', ice: 'frost', fire: 'firebolt', shock: 'lightning' })) {
  const f = fixture();
  const heard = [];
  f.context.onSound = id => heard.push(id);
  f.hero.cancelThrow = () => {};
  f.wand.damageType = element;
  f.wand.charges = 0;
  f.fire();
  assert.deepEqual(heard, []);
  f.wand.charges = 1;
  f.fire();
  assert.deepEqual(heard, [cue]);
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

// The actual Maw's 3x3 flying body is push-immune: Wand of Blast neither
// displaces it (no slide, wall slam or stun) nor recoils an adjacent caster,
// and the shared blastPush/knockback primitives refuse it too. The blast
// still rouses it (noise), spends its charge, and logs the immunity.
{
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
  const hp = boss.healthPoints;
  assert.equal(boss.pushImmune, true);
  assert.equal(boss.sleeping, true, 'Maw starts asleep in its arena');
  // Hero at (3,5) is adjacent to the Maw's footprint (edge tile 4,5), so a
  // successful push would also recoil the hero.
  assert.equal(f.wand.applySpecialImpact(f.hero, boss), true);
  assert.deepEqual([boss.x, boss.y], [5, 5], 'immune Maw is not displaced');
  assert.equal(boss.healthPoints, hp, 'no wall slam against an immune Maw');
  assert.equal(effects.hasEffect(boss, 'stunned'), false);
  assert.equal(tweens.length, 0, 'no slide tween for an immune Maw');
  assert.equal(boss.moving, false);
  assert.deepEqual([f.hero.x, f.hero.y], [3, 5], 'no recoil when the Maw shrugs the blast off');
  assert.equal(boss.sleeping, false, 'the blast still rouses the Maw');
  assert.match(f.context.messages[0] ?? '', /The Writhing Maw is immune to being pushed!/);

  // The shared primitives refuse it as well (push glyphs and geysers knockback).
  dungeon.blastPush(f.context, boss, 1, 0, 5);
  assert.deepEqual([boss.x, boss.y], [5, 5]);
  assert.equal(dungeon.knockback(f.context, boss, 1, 0), false);
  assert.deepEqual([boss.x, boss.y], [5, 5]);
  assert.equal(boss.healthPoints, hp);

  // Full firing route: charge spent, impact handled (no damage fallback).
  f.fire(); f.impact();
  assert.equal(f.wand.charges, 2, 'zapping an immune Maw still spends the charge');
  assert.deepEqual([boss.x, boss.y], [5, 5]);
  assert.equal(boss.healthPoints, hp, 'handled blast impact deals no fallback damage');

  // Restored saves keep immunity without running the boss constructor.
  const restored = Object.assign(Object.create(Boss.prototype), boss, { x: 5, y: 5 });
  assert.equal(restored.pushImmune, true);
  assert.equal(restored.terrorImmune, true);

  // Push immunity does not freeze the Maw's own movement: its 3x3 body must
  // still stay visible along a normal movement slide, not at its destination.
  const view = { visibleTiles: new Set(['4,5', '5,5']), isSeen: () => true,
    isGrassConcealed: () => false, foreground: new Set([boss]) };
  assert.equal(resolveEntityVisibility(boss, view).rendered, true);
  boss.moving = true;
  const destinationView = { ...view, visibleTiles: new Set(['10,5']) };
  assert.equal(resolveEntityVisibility(boss, destinationView).rendered, false,
    'a visible destination must not reveal a sprite still outside sight');
  assert.equal(resolveEntityVisibility(boss, { ...view,
    isGrassConcealed: (x) => x <= 6 }).rendered, false,
    'concealment is checked at the animated footprint, not the destination');
  sprite.x = 6 * 16;
  assert.equal(resolveEntityVisibility(boss, view).rendered, true,
    'the trailing footprint edge remains visible during movement');
  sprite.x = 7 * 16;
  assert.equal(resolveEntityVisibility(boss, view).rendered, false,
    'hide only after the animated body leaves sight');
  sprite.setPosition(10 * 16, 80);
  assert.equal(resolveEntityVisibility(boss, view).rendered, false);
  assert.equal(resolveEntityVisibility(boss, destinationView).rendered, true);
  boss.moving = false;
  assert.equal(resolveEntityVisibility(boss, view).rendered, true,
    'stationary actors use logical positions even if a sprite is stale');
}

// The visibility fix is shared, not boss-specific. Exercise real grounded,
// flying and tall/disguised monsters in every blast direction, plus the
// one-tile knockback used by equipment push glyphs (geysers use their own three-tile shove).
const pushMonsters = [
  load('monsters/goblin', { Monster, generateGoblinArrowTexture() {} }).default,
  load('monsters/swarmOfFlies', { Monster, FLY_SWARM_TEXTURE: 'flies',
    generateFlySwarmTexture() {} }).default,
  load('monsters/mimic', { Monster, CHEST_TEXTURE: 'chest', MIMIC_TEXTURE: 'mimic',
    PotionOfHealing: class {}, BerserkPotion: class {}, Antidote: class {}, StoneOfInfusion: class {},
    WandOfFirebolt: class {}, WandOfFrost: class {}, WandOfLightning: class {}, WandOfBlast: class {},
    RingOfAccuracy: class {}, RingOfEvasion: class {}, RingOfElements: class {}, RingOfHaste: class {},
    RingOfMight: class {} }).default,
];
const directions = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
for (const Creature of pushMonsters) {
  for (const [dx, dy] of directions) {
    for (const mode of ['blast', 'wall', 'knockback']) {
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
  for (let i = 0; i < 40; i++) wand.refresh();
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
    // Wall 6 tiles from the start (gap 6) => floored minimum damage 5, once.
    assert.equal(f.enemy.healthPoints, 5, 'later impact deals damage once');
    assert.equal(f.enemy.effects.find(e => e.id === 'stunned')?.duration, 3);
  } else {
    assert.equal(f.enemy.healthPoints, 0);
    assert.equal(f.context.chasmFallenItems.get(3).length, 1);
  }
}

// Immediate wall, later wall, closed/secret doors, boundaries; no wall clipping.
// Damage scales with the starting gap: starting next to the wall (gap 1, no
// travel into the slam) is a third, 7; gap 3 => 14.
for (const blocker of ['wall', 'later-wall', 'door', 'secretDoor', 'boundary']) {
  const f = fixture();
  f.enemy.healthPoints = 100;
  const x = blocker === 'later-wall' ? 8 : 6;
  if (blocker.includes('wall')) f.level[5][x] = 1;
  else if (blocker === 'boundary') f.enemy.x = 12;
  else f.tiles.setFeature(x, 5, blocker, { door: 'closed' });
  f.fire(); f.impact();
  assert.equal(f.enemy.x, blocker === 'boundary' ? 12 : x - 1);
  assert.equal(f.enemy.effects.find(e => e.id === 'stunned')?.duration, 3);
  assert.equal(f.enemy.healthPoints, blocker === 'later-wall' ? 86 : 93,
    `${blocker} slam damage scales with starting gap`);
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
  // Enemy started 5 tiles from the boundary wall (gap 5) => 8 damage;
  // hero recoil started 3 tiles out (gap 3) => 14 damage.
  assert.equal(f.enemy.healthPoints, 2);
  assert.equal(f.hero.healthPoints, 16, 'recoil damages the hero too');
  assert.equal(f.hero.canAct(), false);
}

// Start the cry at the rim, not on launch or when the death hook runs.
for (const visible of [true, false]) {
  const f = fixture();
  f.tiles.setFeature(6, 5, 'chasm');
  if (!visible) f.context.visibleTiles.clear();
  const sounds = [], tweens = [];
  f.context.onSound = id => sounds.push(id);
  f.context.scene.tweens.add = tween => tweens.push(tween);
  f.enemy.sprite = { x: 80, y: 80, setPosition(x, y) { this.x = x; this.y = y; } };
  const before = deathSounds;
  dungeon.blastPush(f.context, f.enemy, 1, 0, 3);
  assert.deepEqual(sounds, []);
  if (visible) tweens.shift().onComplete(); // Slide reaches the edge.
  assert.deepEqual(sounds, visible ? ['monsterFall'] : []);
  dungeon.fallIntoChasm(f.context, f.enemy);
  assert.equal(tweens.length, 1, 'one shrink animation even if re-entered');
  tweens.shift().onComplete();
  assert.deepEqual(sounds, visible ? ['monsterFall'] : []);
  assert.equal(deathSounds, before, 'no second death sound over the fall');
  assert.equal(f.context.kills, 1);
}

// Adjacent hits recoil even if the enemy falls/dies; normal monster death queues
// actual loot and XP exactly once, and the lower floor distributes it safely.
{
  const f = fixture(4);
  f.tiles.setFeature(5, 5, 'chasm');
  f.tiles.setFeature(2, 5, 'chasm');
  f.hero.walkPath = [[8, 5]]; f.hero.inputBuffer = ['right'];
  const heard = [];
  f.context.onSound = id => heard.push(id);
  f.fire(); f.impact();
  assert.deepEqual(heard, ['blast', 'monsterFall', 'fall'], 'recoil has a separate player fall');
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
  // Hero recoil starts 3 tiles from the boundary (gap 3) => 14 damage.
  assert.equal(actor.healthPoints, player ? 16 : 10, 'flight prevents falls but not recoil wall damage');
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
  f.enemy.healthPoints = 100;
  Object.defineProperty(f.enemy, 'footprint', { value: { width: 2, height: 2, originX: 0, originY: 0 } });
  f.level[6][7] = 1;
  f.fire(); f.impact();
  assert.equal(f.enemy.x, 5);
  // Blocked on the first step: leading edge starts next to the wall, so a third (7).
  assert.equal(f.enemy.healthPoints, 93);
}

// Lethal impacts use normal death hooks once, including loot/XP and hero death.
for (const player of [false, true]) {
  const f = fixture(4);
  const actor = player ? f.hero : f.enemy;
  actor.healthPoints = 7; // Exactly the starting-next-to-wall (gap 1) slam damage.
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
    // Hero recoil starts 3 tiles from the boundary (gap 3) => 14 damage.
    assert.equal(f.hero.healthPoints, 16, 'fatal enemy collision still recoils the hero');
  }
}

// Wall feedback follows the visual collision, not the synchronous damage roll.
{
  const f = fixture();
  const sounds = [];
  f.context.onSound = id => sounds.push(id);
  f.enemy.healthPoints = 100;
  f.enemy.sprite = { x: 80, y: 80, setPosition(x, y) { this.x = x; this.y = y; } };
  f.level[5][8] = 1;
  let slide;
  f.context.scene.tweens.add = tween => { slide = tween; };
  dungeon.blastPush(f.context, f.enemy, 1, 0, 5);
  assert.deepEqual(sounds, [], 'not before arrival');
  slide.onComplete();
  assert.deepEqual(sounds, ['wallSlam']);
  dungeon.knockback(f.context, f.enemy, 1, 0);
  assert.deepEqual(sounds, ['wallSlam', 'wallSlam'], 'a point-blank collision sounds immediately');
  f.context.visibleTiles.clear();
  dungeon.wallImpact(f.context, f.enemy);
  assert.equal(sounds.length, 2, 'no hidden slam');
}

// Slam damage floats like a hero's hit: visible victims get the scaled
// number, hidden ones get neither it nor the log line, and a lethal slam
// still shows it.
{
  const f = fixture();
  f.enemy.healthPoints = 100;
  floatingTexts.length = 0;
  f.level[5][8] = 1;
  f.fire(); f.impact();
  // Enemy started 3 tiles from the wall (gap 3) => 14 damage.
  assert.equal(f.enemy.healthPoints, 86);
  assert.deepEqual(floatingTexts, [{ entity: f.enemy, text: '-14' }],
    'wall slam shows floating damage like a melee/wand hit');
  assert.match(f.context.messages[0] ?? '', /slams into a wall for 14 damage/);

  floatingTexts.length = 0;
  assert.equal(dungeon.knockback(f.context, f.enemy, 1, 0), false, 'knockback into the wall is blocked');
  // One-tile knockback victim starts next to the wall and never travels: a third (7).
  assert.equal(f.enemy.healthPoints, 79);
  assert.deepEqual(floatingTexts, [{ entity: f.enemy, text: '-7' }],
    'one-tile knockback slams (geyser/push glyphs) float damage too');

  const hidden = fixture();
  hidden.enemy.healthPoints = 100;
  floatingTexts.length = 0;
  hidden.context.visibleTiles = new Set();
  dungeon.wallImpact(hidden.context, hidden.enemy);
  assert.equal(hidden.enemy.healthPoints, 93, 'hidden slam still deals its (starting-next-to-wall) damage');
  assert.deepEqual(floatingTexts, [], 'no damage number over a monster the hero cannot see');
  assert.doesNotMatch(hidden.context.messages.join('\n'), /slams into a wall/);

  const lethal = fixture();
  lethal.enemy.healthPoints = 7;
  lethal.level[5][6] = 1;
  floatingTexts.length = 0;
  lethal.fire(); lethal.impact();
  assert.equal(lethal.enemy.healthPoints, 0);
  assert.equal(lethal.context.entities.includes(lethal.enemy), false);
  assert.deepEqual(floatingTexts, [{ entity: lethal.enemy, text: '-7' }],
    'a fatal slam still floats its damage before removal');
}

// Slam damage is a third (7) when starting on the tile next to the wall,
// otherwise 20 at gap 2, 3 less per extra tile of gap, floored at 5;
// skeletons take double the scaled amount.
{
  const Skeleton = load('monsters/skelaton', { Monster, BerserkPotion: class {},
    playSkeletonDeath: () => false }).default;
  // [wallX (enemy starts at x=5), expected damage] — gap = wallX - 5.
  const cases = [[6, 7], [7, 17], [8, 14], [9, 11], [10, 8], [11, 5], [13, 5]];
  for (const [wallX, damage] of cases) {
    const f = fixture(5, 5, 30);
    f.enemy.healthPoints = 100;
    f.level[5][wallX] = 1;
    floatingTexts.length = 0;
    dungeon.blastPush(f.context, f.enemy, 1, 0, 10);
    assert.equal(f.enemy.x, wallX - 1, `gap ${wallX - 5}: stops against the wall`);
    assert.equal(f.enemy.healthPoints, 100 - damage, `gap ${wallX - 5} deals ${damage}`);
    assert.deepEqual(floatingTexts, [{ entity: f.enemy, text: `-${damage}` }]);
    assert.match(f.context.messages[0] ?? '', new RegExp(`slams into a wall for ${damage} damage`));
  }
  for (const [wallX, damage] of [[6, 14], [8, 28], [11, 10]]) {
    const f = fixture(5, 5, 30);
    const skeleton = new Skeleton(f.context);
    Object.assign(skeleton, { x: 5, y: 5, healthPoints: 200 });
    f.context.entities = [f.hero, skeleton];
    f.level[5][wallX] = 1;
    floatingTexts.length = 0;
    dungeon.blastPush(f.context, skeleton, 1, 0, 10);
    assert.equal(skeleton.x, wallX - 1);
    assert.equal(skeleton.healthPoints, 200 - damage,
      `skeleton takes double at gap ${wallX - 5} (${damage})`);
    assert.deepEqual(floatingTexts, [{ entity: skeleton, text: `-${damage}` }]);
  }
  // A starting-next-to-the-wall knockback slam is a third, doubled for a skeleton.
  const f = fixture(5, 5, 30);
  const skeleton = new Skeleton(f.context);
  Object.assign(skeleton, { x: 5, y: 5, healthPoints: 200 });
  f.context.entities = [f.hero, skeleton];
  f.level[5][6] = 1;
  assert.equal(dungeon.knockback(f.context, skeleton, 1, 0), false);
  assert.equal(skeleton.healthPoints, 186, 'skeleton knockback slam: 2 x 7');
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
  const { restoreEffects } = load('saveEffects', { effects, ChaliceOfNutrition: class {} });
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
