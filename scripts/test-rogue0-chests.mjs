import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('chests');
import assert from 'node:assert/strict';
import { loadLogic as load } from './lib/rogue0-logic-loader.mjs';
const { Entity } = load('src/games/rogue0/entity.ts');
Entity.prototype.init = function(context, x, y) { Object.assign(this, { context, x, y }); };
const rewards = {};
for (const name of ['Gold', 'Antidote', 'PotionOfHealing', 'TieredArmor']) {
  rewards[name] = class extends Entity {
    constructor(context, x, y, value) { super(); this.name = name; this.value = value; this.init(context, x, y); }
  };
}
let passable = true, openedDoors = 0;
const dungeon = { canStepBetween: () => passable,
  log: (ctx, text) => ctx.messages.push(text),
  entityAtTile: (ctx, x, y) => ctx.entities.find(e => e.x === x && e.y === y),
  isWalkableTile: () => false, canEnterChasm: () => false, openDoor() { openedDoors++; },
  getCurrentLevel: () => Array.from({ length: 5 }, () => Array(5).fill(0)),
};
const { thinTier1Armor } = load('src/games/rogue0/progression.ts');
const Chest = load('src/games/rogue0/items/chest.ts', { Entity, dungeon, maybeCurse: () => false,
  rollFoundUpgrade: load('src/games/rogue0/foundUpgrades.ts', { Entity }).rollFoundUpgrade,
  CHEST_TEXTURE: 'chest-closed', thinTier1Armor,
  ...rewards }).default;
const Hero = load('src/games/rogue0/classes/basicHero.ts', {
  Entity, dungeon, hasEffect: () => false, isModalOpen: () => false,
  getTrapState: () => undefined, isGrassConcealed: () => false,
}).default;
function setup() {
  const context = { floor: 11, messages: [], entities: [], visibleTiles: new Set() };
  let turns = 0, ready = true;
  const player = Object.assign(Object.create(Hero.prototype), {
    context, x: 1, y: 1, suppression: 100, healthPoints: 30, backpack: [], capacity: 0,
    walkPath: [], inputBuffer: [], acknowledgedWalkEnemies: new Set(),
    canAct: () => ready, spendTurn(action) { assert.equal(action, 'use'); turns++; ready = false; },
    refreshUI() {}, nextStepToward: () => ({ x: 2, y: 1 }),
  });
  context.player = player;
  const chest = new Chest(context, 2, 1);
  context.entities.push(chest);
  return { context, player, chest, turns: () => turns, ready: value => { ready = value; } };
}
const originalRandom = Math.random;
try {
  // Sweep all reward slots, but test container interactions only once per
  // reward category rather than repeating them for every weighted duplicate.
  // Retired gem slots and the former weapon slots now give gold — chests
  // never contain a weapon. Healing keeps its odds. Armor takes only the
  // last slot.
  const chestRewards = [
    ...Array(5).fill('Gold'), ...Array(4).fill('Antidote'),
    ...Array(4).fill('Gold'), 'PotionOfHealing',
    'Gold', 'Gold', 'Gold', 'TieredArmor'
  ];
  for (let roll = 0; roll < 18; roll++) {
    Math.random = () => (roll + 0.1) / 18;
    const { chest } = setup();
    assert.equal(chest.contents.length, 1);
    const content = chest.contents[0];
    assert.ok(content instanceof rewards[chestRewards[roll]], `reward slot ${roll}`);
    assert.equal(content.x, undefined, 'contents are not floor loot before opening');
    if (roll === 17) assert.equal(content.value, 3, 'equipment matches floor tier');
    if (roll < 5) assert.equal(content.value, 25);
  }
  // First-band cloth armor is thinned out in chests too, while a kept cloth
  // roll stays tier 1. The former weapon slots pay gold instead.
  {
    const context = { floor: 1, messages: [], entities: [], visibleTiles: new Set() };
    Math.random = () => 17.5 / 18; // armor slot, late keep roll
    const leather = new Chest(context, 1, 1);
    assert.equal(leather.contents[0].value, 2, 'tier-1 chest armor rolls as tier 2');
    const scripted = [17.5 / 18, 0]; // armor slot, early keep roll
    Math.random = () => scripted.shift() ?? 0;
    const cloth = new Chest(context, 1, 1);
    assert.equal(cloth.contents[0].value, 1, 'a kept cloth chest armor stays tier 1');
    Math.random = () => 14.5 / 18; // former weapon slot
    const purseSlot = new Chest(context, 1, 1);
    assert.ok(purseSlot.contents[0] instanceof rewards.Gold, 'former weapon slots pay gold, never a weapon');
    assert.equal(purseSlot.contents[0].value, 15, 'tier-1 chest gold matches the other gold slots');
  }
  // The chasm island's authored chest bypasses the random table and keeps the
  // exact loot it was given (a Stone of Infusion and a generous purse).
  {
    const { context } = setup();
    const stone = Object.assign(Object.create(Entity.prototype), { name: 'Stone of Infusion' });
    const purse = new rewards.Gold(context, undefined, undefined, 150);
    const authored = new Chest(context, 4, 4, [stone, purse]);
    assert.deepEqual(authored.contents, [stone, purse], 'authored contents replace the random roll');
    assert.equal(purse.value, 150, 'the chasm purse is far larger than a normal chest payout');
  }
  for (const category of new Set(chestRewards)) {
    Math.random = () => (chestRewards.indexOf(category) + 0.1) / 18;
    const { context, player, chest, turns, ready } = setup();
    const content = chest.contents[0];
    assert.equal(chest.textureKey, 'chest-closed', 'chests draw the generated chest art');
    assert.equal(chest.spriteFrame, 0, 'the generated texture is a single frame');
    assert.equal(player.addItem(chest), false, 'chests cannot enter inventory');
    const heard = [];
    context.onSound = id => heard.push(id);
    ready(false); assert.equal(chest.openContainer(), false); ready(true);
    player.x = 0; assert.equal(chest.openContainer(), false, 'must be adjacent'); player.x = 1;
    passable = false; assert.equal(chest.openContainer(), false, 'cannot open diagonally through blocked corners'); passable = true;
    assert.equal(chest.openContainer(), true, 'opening works with a full backpack');
    assert.equal(turns(), 1);
    assert.deepEqual([player.x, player.y], [1, 1], 'opening does not also move the hero');
    assert.deepEqual(context.entities, [content]);
    assert.deepEqual([content.x, content.y], [2, 1]);
    ready(true); assert.equal(chest.openContainer(), false, 'cannot collect a chest twice');
    assert.deepEqual(heard, ['chest'], 'only a successful open moves the latch');
    assert.equal(turns(), 1);
  }
  for (const mode of ['keyboard', 'auto-walk']) {
    const { player, chest, context, turns } = setup();
    if (mode === 'keyboard') player.processInput('ArrowRight');
    else { player.walkPath = [{ x: 2, y: 1 }]; player.stepAutoWalk(); }
    assert.equal(turns(), 1, mode);
    assert.ok(!context.entities.includes(chest));
    assert.equal(player.backpack.length, 0);
  }
  const { context, chest } = setup();
  const { encodeGraph, decodeGraph } = load('src/games/rogue0/saveCodec.ts');
  const registry = { Chest, ...rewards };
  const encoded = JSON.parse(JSON.stringify(encodeGraph([chest], registry)));
  Math.random = () => { throw Error('restoration must never reroll chest contents'); };
  const [restored] = decodeGraph(encoded, registry, entity => { entity.context = context; });
  assert.ok(restored instanceof Chest);
  assert.equal(restored.contents[0].name, chest.contents[0].name);
  context.entities = [restored];
  assert.equal(restored.openContainer(), true);
  assert.equal(context.entities[0].name, chest.contents.length ? chest.contents[0].name : '');
  assert.ok(context.entities.every(e => !e.isContainer), 'opened chest stays gone in floor snapshots');
} finally { Math.random = originalRandom; }

const { CHEST_ROWS, MIMIC_ROWS, CHEST_PALETTE, generateChestTextures } = await import('../src/games/rogue0/chestTextures.ts');
const { floorItemView } = await import('../src/games/rogue0/rendering.ts');
for (const rows of [CHEST_ROWS, MIMIC_ROWS]) {
  assert.equal(rows.length, 32);
  assert.ok(rows.every(row => row.length === 32));
  assert.ok([...rows.join('')].every(symbol => symbol === '.' || symbol in CHEST_PALETTE));
}
assert.notDeepEqual(CHEST_ROWS, MIMIC_ROWS);
const generated = [];
const artScene = {
  textures: { exists: key => generated.some(frame => frame.key === key) },
  make: { graphics: () => ({
    fillStyle() {}, fillRect() {}, destroy() {},
    generateTexture(key, width, height) { generated.push({ key, width, height }); }
  }) }
};
generateChestTextures(artScene);
generateChestTextures(artScene);
assert.deepEqual(generated, [
  { key: 'chest-closed', width: 32, height: 32 },
  { key: 'mimic-revealed', width: 32, height: 32 }
]);
assert.deepEqual(floorItemView('chest-closed'), { scale: 0.5, centred: false });
console.log('Rogue0 chests: artwork, reward categories, depth, opening costs, keyboard/auto-walk, full backpack, no duplicates and saved contents passed');
