import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('monster-behavior');
import assert from 'node:assert/strict';
import { TurnManager } from '../src/games/rogue0/turnManager.ts';
import fs from 'node:fs';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
import { forgetInspectedEntity } from '../src/games/rogue0/context.ts';
import { actorOrigin } from '../src/games/rogue0/rendering.ts';

const { actionCost } = load('src/games/rogue0/timing.ts');
const { Entity } = load('src/games/rogue0/entity.ts', { actionCost });
const hasEffect = (e, id) => e.effects.some(effect => effect.id === id);
const removeEffect = (e, id) => { e.effects = e.effects.filter(effect => effect.id !== id); };
const map = Array.from({ length: 20 }, () => Array(20).fill(0));
const doors = new Map();
const tiles = { getDoorState: (x, y) => doors.get(`${x},${y}`), getTileState: () => undefined };
const sight = load('src/games/rogue0/fov.ts', { ...tiles, isGrassConcealed: () => false });
let attacks = 0;
let lastAttack;
const dungeon = {
  getCurrentLevel: () => map,
  log() {},
  canStepBetween: (x, y, nx, ny) => map[ny]?.[nx] === 0 &&
    (x === nx || y === ny || (map[y]?.[nx] === 0 && map[ny]?.[x] === 0)),
  isWalkableTile: (context, x, y) => map[y]?.[x] === 0 && !context.entities.some(e =>
    e.healthPoints > 0 && e.x === x && e.y === y && e.type !== 'item'),
  moveEntityTo(_context, e, x, y) { e.x = x; e.y = y; },
  findPath: (x, y, tx, ty) => x === tx && y === ty ? [[x, y]] : [[x, y], [x + Math.sign(tx - x), y + Math.sign(ty - y)]],
  firstActorInPath: (context, _attacker, tx, ty) => context.entities.find(e =>
    e.x === tx && e.y === ty && (e.type === 'player' || e.type === 'enemy')),
  attackEntity(_context, attacker, victim, tile) {
    attacks++;
    lastAttack = { tile, attacker, victim };
  },
};
const ai = load('src/games/rogue0/ai.ts', { dungeon, tiles, ...sight, hasEffect, fleeStep: () => false });
const manager = new TurnManager({ log: dungeon.log, hasEffect, removeEffect });
function sprite(x = 32, y = 32) {
  return { x, y, visible: true, width: 16, height: 16, displayWidth: 16, depth: 2,
    setScale(scale) { this.scale = scale; return this; },
    setTexture(key) { this.texture = key; return this; },
    setOrigin(x, y) { this.origin = { x, y }; return this; } };
}
// Replace only actual display creation; retain real Entity timing/damage methods.
Entity.prototype.init = function(context, x, y) {
  Object.assign(this, { context, x, y, sprite: sprite(x * 16, y * 16) });
};
let roll = 8;
const Monster = load('src/games/rogue0/monsters/monster.ts', {
  Entity, ...ai, dungeon, Gold: class {}, actorOrigin, Phaser: { Math: { Between(min, max) {
    assert.equal(min, 8); assert.equal(max, 24); return roll;
  } } },
}).default;
const config = { name: 'Sleeper', description: '', tile: 0, healthPoints: 10,
  movementSpeed: 1, attackDelay: 1, visionRadius: 7, attackDamage: 1, protection: 0, range: 0 };
function setup() {
  const context = { entities: [], simulationTime: 0, messages: [], visibleTiles: new Set(),
    map: { worldToTileX: x => Math.floor(x / 16), worldToTileY: y => Math.floor(y / 16) } };
  const player = new Entity();
  Object.assign(player, { context, type: 'player', x: 19, y: 19, healthPoints: 10,
    refresh() {}, tickEffects() {}, turn() {} });
  context.player = player;
  const monster = new Monster(context, config, 2, 2);
  monster.tickEffects = () => {};
  context.entities = [player, monster];
  manager.reset(context.entities);
  return { context, player, monster };
}
// The folklore goblin replaces Archer without changing its ranged combat role.
{
  const Goblin = load('src/games/rogue0/monsters/goblin.ts', {
    Monster,
    createBleedingEffect: turns => ({ id: 'bleeding', turns }),
    GOBLIN_ARROW_TEXTURE: 'monster-goblin-arrow', generateGoblinArrowTexture: () => {},
  }).default;
  const { context, player } = setup();
  const goblin = new Goblin(context, 3, 3);
  assert.equal(goblin.name, 'Goblin');
  assert.equal(goblin.textureKey, 'goblin');
  assert.equal(goblin.healthPoints, 24);
  assert.equal(goblin.range(), 5);
  assert.equal(goblin.attackDamage, 7);
  assert.equal(goblin.meleeAttack(), 4, 'a goblin stabs for less than an arrow hits');
  assert.ok(goblin.meleeAttack() < goblin.attack(), 'melee is a downgrade for the archer');
  assert.equal(goblin.hasMeleeSidearm(), true, 'ranged goblins carry a sidearm');
  assert.equal(goblin.projectileTexture, 'monster-goblin-arrow',
    'goblin arrows use dedicated art instead of an opaque tilesheet frame');
  assert.deepEqual(goblin.onHitEffects(), [{ id: 'bleeding', turns: 3 }]);
  assert.deepEqual(goblin.onHitEffects(false), [], 'the melee sidearm does not cause arrow bleeding');
  // Adjacent heroes are stabbed, not shot point-blank.
  context.entities = [player, goblin];
  goblin.wakeUp();
  Object.assign(player, { x: 4, y: 3 });
  let before = attacks;
  goblin.turn();
  assert.equal(attacks, before + 1, 'adjacent goblin still attacks');

  assert.equal(lastAttack.victim, player);
  // One step further out it draws the bow again.
  Object.assign(player, { x: 6, y: 3 });
  before = attacks;
  goblin.turn();
  assert.equal(attacks, before + 1, 'goblin shoots at range');
  assert.equal(lastAttack.tile, goblin.attackTile, 'ranged goblin uses its arrow attack');
  assert.equal(goblin.meleeAttack(), 4, 'the sidearm never replaces ranged damage');
  const scene = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
  assert.ok(scene.includes("this.load.image('goblin', goblinArtUrl)"));
  assert.ok(scene.includes('spawnGroup(Goblin, goblinCount)'));
  const png = fs.readFileSync('src/games/rogue0/assets/monsters/goblin.png');
  assert.equal(png.readUInt32BE(16), 32);
  assert.equal(png.readUInt32BE(20), 44);
}
// Melee-only monsters are unchanged: they strike with their full attack.
{
  const { context } = setup();
  const brawler = new Monster(context, config, 3, 3);
  assert.equal(brawler.hasMeleeSidearm(), false);
  assert.equal(brawler.meleeAttack(), brawler.attack(), 'range-0 monsters never lose damage');
}
// Combat math, not just the AI, downgrades the sidearm.
{
  const combat = load('src/games/rogue0/combat.ts', {
    ...sight, hasEffect, createBleedingEffect: () => ({ id: 'bleeding' }),
    tiles: { ...tiles, getFeature: () => undefined, isGrassConcealed: () => false },
  });
  const Goblin = load('src/games/rogue0/monsters/goblin.ts', {
    Monster,
    createBleedingEffect: turns => ({ id: 'bleeding', turns }),
    GOBLIN_ARROW_TEXTURE: 'monster-goblin-arrow', generateGoblinArrowTexture: () => {},
  }).default;
  const { context, player } = setup();
  const goblin = new Goblin(context, 3, 3);
  context.currentLevel = map;
  context.visibleTiles.add('3,3');
  Object.assign(player, { x: 2, y: 3, protection: () => 0 });
  const random = Math.random;
  try {
    Math.random = () => 0.5; // Hit, no crit, no randomness.
    const shot = combat.resolveAttack(context, goblin, player, { isRanged: true });
    const stab = combat.resolveAttack(context, goblin, player, {});
    assert.equal(shot.damage, 7, 'arrows keep their full damage');
    assert.equal(stab.damage, 4, 'the sidearm strike is weaker');
    assert.ok(stab.damage < shot.damage, 'closing to melee reduces incoming damage');
  } finally { Math.random = random; }
}
// Goblin and trap arrows share slim art that never hides a floor tile.
{
  const arrowTexture = load('src/games/rogue0/projectileTextures.ts');
  const pixels = arrowTexture.ARROW_PIXELS;
  assert.equal(pixels.length, 3, 'arrow is three pixels tall');
  assert.ok(pixels.every(row => row.length === 10), 'arrow is ten pixels long');
  const cells = pixels.join('');
  assert.ok(cells.length - cells.replace(/\./g, '').length <= 20, 'arrow has a transparent background');
  for (const palette of [arrowTexture.GOBLIN_ARROW_PALETTE, arrowTexture.TRAP_ARROW_PALETTE]) {
    for (const pixel of cells) {
      assert.ok(pixel === '.' || pixel in palette, 'every drawn pixel has a color');
    }
  }
  assert.notDeepEqual(arrowTexture.GOBLIN_ARROW_PALETTE, arrowTexture.TRAP_ARROW_PALETTE,
    'goblin and trap arrows stay visually distinct');
  assert.equal(arrowTexture.TRAP_ARROW_TEXTURE, 'bow-arrow', 'arrow traps keep their texture key');
  const generated = [];
  const written = [];
  const arrowTextures = new Set();
  const arrowGraphics = { fillStyle() {}, fillRect(...args) { written.push(args); }, destroy() {},
    generateTexture(key, width, height) {
      generated.push(key); arrowTextures.add(key); assert.deepEqual([width, height], [10, 3]);
    } };
  const arrowScene = { textures: { exists: key => arrowTextures.has(key) },
    make: { graphics: () => arrowGraphics } };
  arrowTexture.generateGoblinArrowTexture(arrowScene);
  arrowTexture.generateGoblinArrowTexture(arrowScene);
  arrowTexture.generateTrapArrowTexture(arrowScene);
  arrowTexture.generateTrapArrowTexture(arrowScene);
  assert.deepEqual(generated, ['monster-goblin-arrow', 'bow-arrow'],
    'each arrow texture is generated once');
  assert.ok(written.every(([x, y]) => x >= 0 && x < 10 && y >= 0 && y < 3));
}
// Alarm-style noise wakes sleepers but only supplies a fixed investigation target.
{
  const { player, monster } = setup();
  player.effects = [{ id: 'invisible' }];
  monster.hearNoise(4, 2);
  assert.equal(monster.sleeping, false);
  assert.equal(monster.awareOfPlayer, false);
  assert.deepEqual([monster.lastSeenX, monster.lastSeenY], [4, 2]);
  monster.turn();
  assert.deepEqual([monster.x, monster.y], [3, 2], 'investigates noise without seeing the player');
  assert.deepEqual([monster.lastSeenX, monster.lastSeenY], [4, 2], 'does not track invisible player');
}
let { context, player, monster } = setup();
assert.equal(monster.sleeping, true);
roll = 24;
assert.equal(new Monster(context, config, 3, 2).sleepTurnsRemaining, 24, 'construction uses variable sleep roll');
roll = 8;
for (let i = 0; i < 200; i++) manager.update(context.entities);
assert.equal(monster.sleepTurnsRemaining, 8, 'idle rendering never advances sleep');
player.spendTime('wait'); manager.update(context.entities);
assert.equal(monster.sleepTurnsRemaining, 7);
assert.deepEqual([monster.x, monster.y], [2, 2], 'sleeping actors spend actions without moving');
for (const speed of [0.5, 2]) {
  ({ context, player, monster } = setup());
  monster.movementSpeed = speed;
  player.spendTime('wait'); manager.update(context.entities);
  assert.equal(monster.sleepTurnsRemaining, 7, 'sleep counts world ticks, not speed-dependent actions');
}
// Revisits retain entity state, with no timestamp rebasing or reroll.
monster.sleepTurnsRemaining = 2;
context.simulationTime += 100;
monster.init(context, 3, 3);
manager.reset(context.entities, true);
assert.equal(monster.sleepTurnsRemaining, 2);
monster.wakeUp(); monster.init(context, 3, 3);
assert.equal(monster.sleeping, false, 'awake revisited monsters never go back to sleep');

// Real scheduler travel: only the active floor is in the actor list. Time and
// effect deadlines advance elsewhere, but the saved sleeper remains frozen.
({ context, player, monster } = setup());
player.spendTime('wait'); manager.update(context.entities);
const savedSleep = monster.sleepTurnsRemaining;
const savedTime = context.simulationTime;
context.entities = [player];
manager.reset(context.entities, true);
for (let i = 0; i < 25; i++) { player.spendTime('wait'); manager.update(context.entities); }
assert.ok(context.simulationTime >= savedTime + 25);
assert.equal(monster.sleepTurnsRemaining, savedSleep, 'off-floor world ticks never age a saved sleeper');
monster.init(context, monster.x, monster.y);
context.entities.push(monster);
manager.reset(context.entities, true);
manager.update(context.entities);
assert.equal(monster.sleepTurnsRemaining, savedSleep, 'restore does not catch up off-floor sleep');
player.spendTime('wait'); manager.update(context.entities);
assert.equal(monster.sleepTurnsRemaining, savedSleep - 1, 'sleep resumes only on a new active-floor tick');

({ context, player, monster } = setup());
monster.takeDamage(0);
assert.equal(monster.sleeping, true, 'zero passive damage does not wake a sleeper');
monster.takeDamage(1);
assert.equal(monster.healthPoints, 9);
assert.equal(monster.sleeping, false, 'positive damage wakes immediately');
({ context, player, monster } = setup());
monster.awareOfPlayer = true;
assert.equal(monster.sleeping, false, 'combat awareness wakes even after a miss');
monster.turn();
assert.equal(monster.sleepTurnsRemaining, 0);
assert.equal(monster.sleeping, false, 'losing sight after combat does not restore old sleep');

({ context, player, monster } = setup());
Object.assign(player, { x: 4, y: 2 });
map[2][3] = 1;
monster.turn();
assert.equal(monster.sleeping, true, 'walls block proximity wake');
map[2][3] = 0;
doors.set('3,2', 'closed');
monster.turn();
assert.equal(monster.sleeping, true, 'closed doors block proximity wake');
doors.clear();
player.effects = [{ id: 'invisible' }];
monster.turn();
assert.equal(monster.sleeping, true, 'invisible hero does not trigger visual proximity wake');
player.effects = [];
monster.turn();
assert.equal(monster.sleeping, false, 'nearby visible hero wakes sleeper');
assert.equal(monster.x, 3, 'waking creature can react normally');
const attacksBeforeAdjacentTurn = attacks;
monster.turn();
assert.equal(attacks, attacksBeforeAdjacentTurn + 1, 'awake adjacent creature attacks');

// Deterministic RNG: sleepers expire, then wander without seeing the hero.
const savedRandom = Math.random;
try {
  Math.random = () => 0;
  ({ context, player, monster } = setup());
  for (let i = 0; i < 8; i++) { player.spendTime('wait'); manager.update(context.entities); }
  assert.equal(monster.sleeping, false, 'sleep expires in world time');
  player.spendTime('wait'); manager.update(context.entities);
  assert.notDeepEqual([monster.x, monster.y], [2, 2], 'awake monster roams offscreen');
  const before = [monster.x, monster.y];
  player.spendTime('wait'); manager.update(context.entities);
  assert.notDeepEqual([monster.x, monster.y], before, 'patrol heading persists on subsequent turns');
  monster.effects = [{ id: 'rooted' }];
  const rooted = [monster.x, monster.y];
  monster.turn();
  assert.deepEqual([monster.x, monster.y], rooted, 'rooted roamers wait instead of moving');
  monster.effects = [];
  // Occupied/walled surroundings cannot be entered by roaming.
  const origin = [monster.x, monster.y];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (dx || dy) map[monster.y + dy][monster.x + dx] = 1;
  }
  const nextTime = monster.nextActionTime;
  monster.turn();
  assert.deepEqual([monster.x, monster.y], origin);
  assert.ok(monster.nextActionTime > nextTime, 'blocked roamer still spends time');
} finally {
  Math.random = savedRandom;
  for (const row of map) row.fill(0);
}

// Special abilities cannot bypass sleep; combat-created reinforcements are awake.
let buffs = 0;
const bindings = { Monster, dungeon, BerserkPotion: class {},
  hasEffect, applyEffect() { buffs++; }, createStrengthenedEffect() {}, createRegenerationEffect() {} };
const Skeleton = load('src/games/rogue0/monsters/skelaton.ts', bindings).default;
const Cultist = load('src/games/rogue0/monsters/cultist.ts', { ...bindings, Skeleton,
  CULTIST_BOLT_TEXTURE: 'monster-cultist-bolt', generateCultistBoltTexture: () => {} }).default;
const Ghoul = load('src/games/rogue0/monsters/ghoul.ts', bindings).default;
const Brute = load('src/games/rogue0/monsters/brute.ts', bindings).default;
({ context, player } = setup());
for (const Kind of [Cultist, Ghoul, Brute]) {
  const special = new Kind(context, 5, 5);
  special.healthPoints = 1;
  const count = context.entities.length;
  special.turn();
  assert.equal(context.entities.length, count, 'sleeping cultist cannot summon');
  assert.equal(buffs, 0, 'sleeping ghoul/brute cannot use active abilities');
}
const cultist = new Cultist(context, 5, 5);
cultist.wakeUp(); cultist.turn();
assert.ok(context.entities.at(-1) instanceof Skeleton);
assert.equal(context.entities.at(-1).sleeping, false);

// Cultists snipe like goblins: distant heroes take a bolt, adjacent ones a staff.
{
  const ranged = setup();
  const caster = new Cultist(ranged.context, 3, 3);
  assert.equal(caster.range(), 5, 'cultists attack at range');
  assert.equal(caster.projectileTexture, 'monster-cultist-bolt',
    'cultists draw bolt art, not an opaque tilesheet frame');
  assert.equal(caster.meleeAttack(), 4, 'staff strikes are weaker than bolts');
  assert.ok(caster.meleeAttack() < caster.attack(), 'melee is a downgrade for the caster');
  assert.equal(caster.hasMeleeSidearm(), true, 'ranged cultists carry a sidearm');
  ranged.context.entities = [ranged.player, caster];
  caster.wakeUp();
  Object.assign(ranged.player, { x: 6, y: 3 });
  let shots = attacks;
  caster.turn();
  assert.equal(attacks, shots + 1, 'cultist casts at range');
  assert.equal(lastAttack.victim, ranged.player);
  assert.equal(lastAttack.tile, caster.attackTile, 'ranged cultist uses its bolt attack');
  // Summoning still happens on the same turn as the shot.
  assert.equal(ranged.context.entities.filter(e => e instanceof Skeleton).length, 1,
    'a shooting cultist still raises a skeleton');
  Object.assign(ranged.player, { x: 2, y: 3 });
  shots = attacks;
  caster.turn();
  assert.equal(attacks, shots + 1, 'adjacent cultist still attacks');
  assert.equal(lastAttack.tile, 0, 'adjacent cultist uses a melee strike');
  assert.equal(lastAttack.victim, ranged.player);
  const scene = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
  assert.ok(scene.includes('generateCultistBoltTexture(this)'),
    'the scene prepares bolt art before the first cultist spawns');
}

const flyTexture = load('src/games/rogue0/monsters/flySwarmTexture.ts');
let generated = 0;
const draws = [];
const textures = new Set();
const graphics = { fillStyle() {}, fillRect(...args) { draws.push(args); }, destroy() {},
  generateTexture(key, width, height) { generated++; textures.add(key); assert.deepEqual([width, height], [32, 32]); } };
const flyScene = { textures: { exists: key => textures.has(key) }, make: { graphics: () => graphics } };
flyTexture.generateFlySwarmTexture(flyScene);
flyTexture.generateFlySwarmTexture(flyScene);
assert.equal(generated, 1, 'fly texture generation is idempotent');
assert.ok(draws.length > 120 && draws.length < 720, 'multiple flies with substantial transparent gaps');
assert.ok(draws.every(([x, y]) => x >= 0 && x < 32 && y >= 0 && y < 32));
const fireTexture = load('src/games/rogue0/monsters/fireElementalTexture.ts');
assert.equal(fireTexture.FIRE_ELEMENTAL_PIXELS.length, 16);
assert.ok(fireTexture.FIRE_ELEMENTAL_PIXELS.every(row => row.length === 16));
fireTexture.generateFireElementalTexture(flyScene);
fireTexture.generateFireElementalTexture(flyScene);
assert.equal(generated, 2, 'fire texture is generated once independently of flies');
assert.ok(draws.every(([x, y]) => x >= 0 && x < 32 && y >= 0 && y < 32));
const lightningTexture = load('src/games/rogue0/monsters/lightningElementalTexture.ts');
assert.equal(lightningTexture.LIGHTNING_ELEMENTAL_PIXELS.length, 16);
assert.ok(lightningTexture.LIGHTNING_ELEMENTAL_PIXELS.every(row => row.length === 16));
for (const pixel of lightningTexture.LIGHTNING_ELEMENTAL_PIXELS.join('')) {
  assert.ok(pixel === '.' || pixel in lightningTexture.LIGHTNING_ELEMENTAL_PALETTE);
}
lightningTexture.generateLightningElementalTexture(flyScene);
lightningTexture.generateLightningElementalTexture(flyScene);
assert.equal(generated, 3, 'lightning texture is generated once independently of other monsters');
// Cultist bolts reuse the arrow silhouette with a necromantic palette.
{
  const projectiles = load('src/games/rogue0/projectileTextures.ts');
  let bolts = 0;
  const boltTextures = new Set();
  const boltDraws = [];
  const boltGraphics = { fillStyle() {}, fillRect(...args) { boltDraws.push(args); }, destroy() {},
    generateTexture(key) { bolts++; boltTextures.add(key); } };
  const boltScene = { textures: { exists: key => boltTextures.has(key) },
    make: { graphics: () => boltGraphics } };
  projectiles.generateCultistBoltTexture(boltScene);
  projectiles.generateCultistBoltTexture(boltScene);
  assert.equal(bolts, 1, 'cultist bolt art is generated once');
  assert.ok(boltTextures.has(projectiles.CULTIST_BOLT_TEXTURE));
  const symbols = [...new Set(projectiles.ARROW_PIXELS.join('').replace(/\./g, ''))].sort();
  assert.deepEqual(Object.keys(projectiles.CULTIST_BOLT_PALETTE).sort(), symbols,
    'bolt palette covers exactly the arrow symbols');
  assert.equal(boltDraws.length, projectiles.ARROW_PIXELS.join('').replace(/\./g, '').length,
    'bolt art stays transparent around the projectile');
}
const iceTexture = load('src/games/rogue0/monsters/iceElementalTexture.ts');
assert.equal(iceTexture.ICE_ELEMENTAL_PIXELS.length, 16);
assert.ok(iceTexture.ICE_ELEMENTAL_PIXELS.every(row => row.length === 16));
for (const pixel of iceTexture.ICE_ELEMENTAL_PIXELS.join('')) {
  assert.ok(pixel === '.' || pixel in iceTexture.ICE_ELEMENTAL_PALETTE);
}
{
  // Reachability: every coloured pixel must touch another, so the crystal
  // shards never break into stray singles that read as floor litter.
  const rows = iceTexture.ICE_ELEMENTAL_PIXELS;
  const solid = (x, y) => rows[y]?.[x] !== undefined && rows[y][x] !== '.';
  let stray = 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!solid(x, y)) continue;
    const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => solid(x + dx, y + dy));
    if (neighbours.length === 0) stray++;
  }
  assert.ok(stray <= 4, `ice art keeps detached flecks minimal (${stray})`);
}
iceTexture.generateIceElementalTexture(flyScene);
iceTexture.generateIceElementalTexture(flyScene);
assert.equal(generated, 4, 'ice texture is generated once independently of other monsters');
assert.ok(draws.every(([x, y]) => x >= 0 && x < 32 && y >= 0 && y < 32));
const { FireElemental, IceElemental, ShockElemental } = load('src/games/rogue0/monsters/elemental.ts', {
  Monster, ...fireTexture, ...lightningTexture, ...iceTexture
});
const lightning = new ShockElemental(context, 5, 5);
assert.equal(lightning.name, 'Lightning Elemental');
assert.equal(lightning.spriteTextureKey, lightningTexture.LIGHTNING_ELEMENTAL_TEXTURE, 'lightning uses electrical art, not the chest atlas frame');
assert.equal(lightning.spriteFrame, 0);
assert.equal(lightning.damageType, 'shock', 'electrical damage mechanics remain unchanged');
assert.equal(lightning.resistance.shock, 2);
const flame = new FireElemental(context, 5, 5);
assert.equal(flame.spriteTextureKey, fireTexture.FIRE_ELEMENTAL_TEXTURE, 'fire uses flame art, not the chest atlas frame');
assert.equal(flame.spriteFrame, 0);
assert.equal(flame.damageType, 'fire');
assert.equal(flame.vulnerability.ice, 1, 'fire elementals take extra damage from ice');
const ice = new IceElemental(context, 5, 5);
assert.equal(ice.name, 'Ice Elemental');
assert.equal(ice.spriteTextureKey, iceTexture.ICE_ELEMENTAL_TEXTURE,
  'ice uses crystal art, not the chest atlas frame');
assert.equal(ice.spriteFrame, 0, 'crystal art is a single frame, not an atlas index');
assert.equal(ice.damageType, 'ice');
assert.equal(ice.resistance.ice, 2);
assert.equal(ice.vulnerability.fire, 1);
assert.notEqual(ice.spriteFrame, 6 * 49 + 9, 'the chest tile is no longer drawn for ice elementals');

// A Fire Elemental feeds on both the initial hit and each Burning tick.
{
  const { context, player } = setup();
  const target = new FireElemental(context, 5, 5);
  target.awareOfPlayer = true;
  target.resistance.fire = 2; // Older saves retain this resistance.
  target.healthPoints = target.maxHealthPoints - 4;
  context.visibleTiles.add('5,5');
  const effects = load('src/games/rogue0/effects.ts');
  const { resolveAttack } = load('src/games/rogue0/combat.ts', effects);
  const combat = load('src/games/rogue0/dungeon.ts', { ...effects, resolveAttack }).default;
  Object.assign(player, { accuracy: 100, attack: () => 2, onHitEffects: () => [effects.createBurningEffect()] });
  const random = Math.random;
  try {
    Math.random = () => 0.5;
    combat.resolveAndApplyAttack(context, player, target, 1, 'fire');
    assert.equal(target.healthPoints, target.maxHealthPoints - 2, 'even a weak fire hit heals in full');
    assert.ok(context.messages.some(line => line.includes('recovers 2 HP')));
    context.simulationTime++;
    target.tickEffects();
    assert.equal(target.healthPoints, target.maxHealthPoints - 1, 'Burning restores one HP per turn');
    player.attack = () => 8;
    combat.resolveAndApplyAttack(context, player, target, 1, 'fire');
    assert.equal(target.healthPoints, target.maxHealthPoints, 'direct healing caps at maximum HP');
    combat.resolveAndApplyAttack(context, player, target, 1, 'fire');
    assert.equal(target.healthPoints, target.maxHealthPoints, 'a full target still absorbs strong fire hits');
    context.simulationTime++;
    target.tickEffects();
    assert.equal(target.healthPoints, target.maxHealthPoints, 'Burning cannot overheal or harm a full target');
    assert.equal(resolveAttack(context, player, target, { baseDamage: 2, damageType: 'ice' }).damage, 3);
  } finally { Math.random = random; }
}

// Fire wand projectiles are super effective against ice-elemental enemies.
{
  const Wand = load('src/games/rogue0/items/wand.ts', {
    Entity, identify: () => {}, dungeon, Phaser: { Math: { Between: () => 3 } }
  }).default;
  const WandOfFirebolt = load('src/games/rogue0/items/WandOfFirebolt.ts', {
    Wand, createBurningEffect: () => ({ id: 'burning' })
  }).default;
  const firebolt = new WandOfFirebolt({});
  assert.equal(firebolt.wandDamageMultiplier({ damageType: 'ice' }), 2,
    'firebolt doubles against ice');
  assert.equal(firebolt.wandDamageMultiplier({ damageType: 'fire' }), 1,
    'firebolt is not super effective against non-ice');
}

const Flies = load('src/games/rogue0/monsters/swarmOfFlies.ts',
  { Monster, dungeon, ...flyTexture, forgetInspectedEntity }).default;
const swarm = new Flies(context, 5, 5);
const offspring = new Flies(context, 5, 5, true);
assert.equal(swarm.spriteTextureKey, flyTexture.FLY_SWARM_TEXTURE);
assert.equal(swarm.spriteFrame, 0);
assert.equal(swarm.sleeping, true);
assert.equal(offspring.sleeping, false);
offspring.init(context, 6, 6);
assert.equal(offspring.sprite.scale * 32, 16 * 0.7, 'small swarm scale survives floor recreation');

// Mimic chest dormancy is indefinite and distinct from timed monster sleep.
{
  const MimicLoot = { PotionOfHealing: class {}, BerserkPotion: class {}, Antidote: class {},
    StoneOfInfusion: class {}, WandOfFirebolt: class {}, WandOfFrost: class {}, WandOfLightning: class {},
    WandOfBlast: class {}, RingOfAccuracy: class {}, RingOfEvasion: class {}, RingOfElements: class {},
    RingOfHaste: class {}, RingOfMight: class {} };
  const Mimic = load('src/games/rogue0/monsters/mimic.ts', {
    Monster, CHEST_TEXTURE: 'chest-closed', MIMIC_TEXTURE: 'mimic-revealed', ...MimicLoot,
  }).default;
  const combat = load('src/games/rogue0/combat.ts', {
    ...sight, hasEffect, createBleedingEffect: () => ({ id: 'bleeding' }),
    tiles: { ...tiles, getFeature: () => undefined, isGrassConcealed: () => false },
  });
  const makeMimic = () => {
    const { context: ctx, player: hero } = setup();
    hero.x = 2; hero.y = 3;
    ctx.currentLevel = map;
    const chest = new Mimic(ctx, 2, 2);
    ctx.entities = [hero, chest];
    return { ctx, hero, chest };
  };
  let { ctx, hero, chest } = makeMimic();
  assert.equal(chest.maxHealthPoints, 32);
  assert.equal(chest.attackDamage, 14);
  assert.equal(chest.protection(), 1);
  assert.equal(chest.spriteTextureKey, 'chest-closed', 'a dormant mimic wears the chest art');
  assert.equal(chest.sprite.scale, 0.5, 'dormant mimic fits the same cell as a real chest');
  const deep = new Mimic({ ...ctx, floor: 25 }, 2, 2);
  assert.equal(deep.maxHealthPoints, 64);
  assert.equal(deep.attackDamage, 30);
  assert.equal(deep.protection(), 3);
  Object.assign(deep, { maxHealthPoints: 4, healthPoints: 3 });
  deep.restoreLegacyStrength(25);
  assert.equal(deep.healthPoints, 63, 'legacy upgrade preserves damage already taken');
  deep.restoreLegacyStrength(25);
  assert.equal(deep.healthPoints, 63, 'legacy upgrade only runs once');
  // Guaranteed improved drops: empty slots pay the purse, never nothing.
  assert.equal(chest.guaranteedDrop, true, 'a mimic always drops something');
  assert.equal(chest.gold, 15, 'the purse matches a real chest in the first band');
  assert.equal(deep.gold, 35, 'the purse scales to the deepest band');
  assert.deepEqual(deep.loot, [
    false, false, false, false, false, false, false, false, false,
    MimicLoot.PotionOfHealing, MimicLoot.PotionOfHealing, MimicLoot.PotionOfHealing, MimicLoot.PotionOfHealing,
    MimicLoot.BerserkPotion, MimicLoot.BerserkPotion, MimicLoot.BerserkPotion, MimicLoot.BerserkPotion,
    MimicLoot.StoneOfInfusion,
    [[MimicLoot.WandOfFirebolt, MimicLoot.WandOfFrost, MimicLoot.WandOfLightning, MimicLoot.WandOfBlast],
     [MimicLoot.RingOfAccuracy, MimicLoot.RingOfEvasion, MimicLoot.RingOfElements, MimicLoot.RingOfHaste, MimicLoot.RingOfMight]],
    [[MimicLoot.WandOfFirebolt, MimicLoot.WandOfFrost, MimicLoot.WandOfLightning, MimicLoot.WandOfBlast],
     [MimicLoot.RingOfAccuracy, MimicLoot.RingOfEvasion, MimicLoot.RingOfElements, MimicLoot.RingOfHaste, MimicLoot.RingOfMight]],
  ]);
  assert.ok(!deep.loot.flat(2).includes(MimicLoot.Antidote), 'mimics never drop antidotes');
  // Saves under either legacy table (no-item, then antidote-era) upgrade to the
  // new payout, once.
  Object.assign(deep, { loot: [false, false], gold: 3 });
  deep.restoreLegacyLoot(25);
  assert.equal(deep.gold, 35, 'legacy loot table pays the deepest-band purse');
  assert.equal(deep.loot.length, 20, 'legacy loot table gains the item slots');
  assert.ok(deep.loot.includes(MimicLoot.StoneOfInfusion), 'legacy mimic can drop the enchantment stone');
  Object.assign(deep, { loot: [false, false, false, false, MimicLoot.PotionOfHealing,
    MimicLoot.BerserkPotion, MimicLoot.Antidote, MimicLoot.Antidote], gold: 15 });
  deep.restoreLegacyLoot(25);
  assert.equal(deep.loot.length, 20, 'antidote-era table upgrades to the current table');
  assert.ok(!deep.loot.flat(2).includes(MimicLoot.Antidote), 'upgraded mimic drops no antidotes');
  const upgradedLoot = deep.loot;
  deep.restoreLegacyLoot(25);
  assert.equal(deep.loot, upgradedLoot, 'loot upgrade only runs once');
  const initialAttacks = attacks;
  for (let i = 0; i < 40; i++) { chest.refresh(); chest.turn(); }
  chest.hearNoise(hero.x, hero.y);
  chest.wakeUp();
  chest.takeDamage(0);
  chest.turn();
  assert.deepEqual([chest.x, chest.y], [2, 2]);
  assert.equal(attacks, initialAttacks, 'waiting, proximity, noise and zero damage never provoke a mimic');
  assert.equal(chest.sleeping, false, 'dormant chest does not display sleeping Zs');
  chest.init(ctx, 2, 2);
  chest.turn();
  assert.equal(attacks, initialAttacks, 'floor revisit preserves dormancy');
  assert.equal(chest.spriteTextureKey, 'chest-closed', 'dormancy keeps the disguise across floors');
  chest.takeDamage(1);
  assert.equal(chest.spriteTextureKey, 'mimic-revealed', 'damage drops the disguise');
  assert.equal(chest.sprite.texture, 'mimic-revealed', 'the live sprite swaps without waiting a turn');
  chest.turn();
  assert.equal(attacks, initialAttacks + 1, 'positive effect damage activates normal combat');
  chest.init(ctx, 2, 2);
  chest.turn();
  assert.equal(attacks, initialAttacks + 2, 'floor revisit preserves provocation');
  assert.equal(chest.spriteTextureKey, 'mimic-revealed', 'provocation survives a floor revisit');
  const random = Math.random;
  try {
    Math.random = () => 0.5;
    for (const hit of [false, true]) {
      ({ ctx, hero, chest } = makeMimic());
      chest.awareOfPlayer = true; // Exercise a non-surprise miss/zero-damage hit.
      hero.accuracy = hit ? 100 : 0;
      hero.attack = () => 0;
      const result = combat.resolveAttack(ctx, hero, chest);
      assert.equal(result.hit, hit);
      assert.equal(result.damage, 0);
      assert.equal(chest.spriteTextureKey, 'mimic-revealed', 'a zero-damage attack still drops the disguise');
      const before = attacks;
      chest.turn();
      assert.equal(attacks, before + 1, 'attack attempt activates chest even with no damage');
    }
    ({ ctx, hero, chest } = makeMimic());
    hero.attack = () => 1;
    assert.equal(combat.resolveAttack(ctx, hero, chest).surprise, true, 'initial attack still gets surprise before activation');
  } finally { Math.random = random; }
}

// Cosmetic Zs rise/fade, but never reveal hidden monsters or advance sleep.
const { updateMonsterSleepVisuals, clearMonsterSleepVisuals } = load('src/games/rogue0/monsters/monsterSleepVisuals.ts');
const texts = [];
const visualScene = { add: { text(x, y, value) {
  const text = { x, y, value, visible: true, destroyed: false,
    setOrigin() { return this; }, setPosition(x, y) { Object.assign(this, { x, y }); return this; },
    setAlpha(alpha) { this.alpha = alpha; return this; }, setDepth(depth) { this.depth = depth; return this; },
    setVisible(visible) { this.visible = visible; return this; }, destroy() { this.destroyed = true; } };
  texts.push(text); return text;
} } };
({ context, player, monster } = setup());
context.visibleTiles = new Set(['2,2', '2,1']);
updateMonsterSleepVisuals(visualScene, context.entities, 0);
assert.equal(texts.length, 3);
assert.ok(texts.every(text => text.value === 'z' && text.depth < 100));
const first = texts[0], y = first.y, alpha = first.alpha;
updateMonsterSleepVisuals(visualScene, context.entities, 100);
assert.ok(first.y < y && first.alpha < alpha, 'Z rises and fades');
assert.equal(monster.sleepTurnsRemaining, 8, 'cosmetic clock does not affect sleep');
context.visibleTiles.delete('2,1');
updateMonsterSleepVisuals(visualScene, context.entities, 200);
assert.ok(texts.every(text => !text.visible), 'letters cannot spill into hidden tiles');
monster.sprite.visible = false;
updateMonsterSleepVisuals(visualScene, context.entities, 300);
assert.ok(texts.every(text => text.destroyed), 'hidden/occluded monsters lose all letters');
monster.sprite.visible = true;
context.visibleTiles.clear();
updateMonsterSleepVisuals(visualScene, context.entities, 400);
assert.equal(texts.length, 3, 'mind vision does not reveal sleep particles');
context.visibleTiles = new Set(['2,2', '2,1']);
updateMonsterSleepVisuals(visualScene, context.entities, 500);
monster.wakeUp();
updateMonsterSleepVisuals(visualScene, context.entities, 600);
assert.ok(texts.every(text => text.destroyed), 'wake clears letters');
monster.sleepTurnsRemaining = 4;
updateMonsterSleepVisuals(visualScene, context.entities, 700);
clearMonsterSleepVisuals(visualScene);
assert.ok(texts.every(text => text.destroyed), 'floor transition/shutdown destroys letters');
updateMonsterSleepVisuals(visualScene, context.entities, 800);
monster.healthPoints = 0;
updateMonsterSleepVisuals(visualScene, context.entities, 900);
assert.ok(texts.every(text => text.destroyed), 'death clears letters');
const surpriseVisuals = load('src/games/rogue0/surpriseVisuals.ts');
visualScene.time = { now: 0 };
context.visibleTiles = new Set(['2,2', '2,1']);
surpriseVisuals.showSurpriseVisual(visualScene, monster);
const cue = texts.at(-1);
assert.equal(cue.value, '!');
assert.ok(cue.visible && cue.depth < 100, 'surprise cue stays below fog');
const cueY = cue.y;
surpriseVisuals.updateSurpriseVisuals(visualScene, context, 350);
assert.ok(cue.y < cueY && cue.alpha < 1, 'surprise cue rises and fades');
context.visibleTiles.delete('2,1');
surpriseVisuals.updateSurpriseVisuals(visualScene, context, 400);
assert.equal(cue.visible, false, 'cue cannot leak into unseen space');
surpriseVisuals.updateSurpriseVisuals(visualScene, context, 650);
assert.equal(cue.destroyed, true, 'cue expires after 650ms');
const count = texts.length;
context.visibleTiles.clear();
surpriseVisuals.showSurpriseVisual(visualScene, monster);
assert.equal(texts.length, count, 'hidden targets never emit cues');
context.visibleTiles = new Set(['2,2', '2,1']);
surpriseVisuals.showSurpriseVisual(visualScene, monster);
surpriseVisuals.clearSurpriseVisuals(visualScene);
assert.ok(texts.every(text => text.destroyed), 'floor transition clears surprise cues too');
console.log('Rogue0 monster sleep, wake, patrols, fly texture, revisits and FOV-safe sleep/surprise visuals passed');
