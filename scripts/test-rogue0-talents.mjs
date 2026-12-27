import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('talents');
import assert from 'node:assert/strict';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
const load = (name, bindings) => loadLogic(`src/games/rogue0/${name}.ts`, bindings);
const { Entity } = load('entity');
const dungeon = { log() {} };
const { default: BasicHero, CLASS_TALENTS, MAX_TALENT_RANK } = load('classes/basicHero',
  { Entity, dungeon, sfx: { levelUp() {} }, spawnEntityFloatingText() {} });
const effects = load('effects', { dungeon });
const classes = Object.fromEntries(Object.keys(CLASS_TALENTS).map(name => [name,
  load(`classes/${name.toLowerCase()}`, { BasicHero, dungeon, ...effects }).default
]));
function hero(name) {
  const h = Object.create(classes[name].prototype);
  Object.assign(h, { talentClass: name, talentRanks: {}, level: 1, xp: 0,
    baseAttack: 0, strength: 10, healthPoints: 20, maxHealthPoints: 30,
    suppression: 100, maxSuppression: 100,
    evasion: 10, context: { simulationTime: 12.5 },
    refreshUI() {}, spendTurn() { this.spent = (this.spent ?? 0) + 1; } });
  return h;
}
// One point is earned per level from level 2; rank caps live on individual
// tree nodes, so unspent points can accumulate across levels.
assert.equal(MAX_TALENT_RANK, 2);
for (const name of Object.keys(classes)) {
  const h = hero(name);
  assert.equal(h.availableTalents.length, 1, `${name} offers one passive talent`);
  const [a] = h.availableTalents;
  assert.equal(h.learnTalent(a.id), false, 'level 1 locked');
  assert.equal(h.learnTalent('not-a-talent'), false);
  h.gainXp(8);
  assert.equal(h.level, 2); assert.equal(h.talentPoints, 1);
  assert.equal(h.learnTalent(a.id), true);
  assert.equal(h.learnTalent(a.id), false, 'cannot overspend');
  assert.equal(h.talentPoints, 0);
  h.gainXp(16 + 24);
  assert.equal(h.level, 4); assert.equal(h.talentPoints, 2, 'one point per level');
  assert.equal(h.learnTalent(a.id), true);
  assert.equal(h.learnTalent(a.id), false, 'rank cap');
  assert.equal(h.talentPoints, 1);
  h.gainXp(32 + 40);
  assert.equal(h.level, 6); assert.equal(h.talentPoints, 3, 'points keep accruing with levels');
  assert.equal(h.strength, 10); assert.equal(h.baseAttack, 5);
  assert.equal(h.maxHealthPoints, 55);
  assert.equal(h.context.simulationTime, 12.5); assert.equal(h.spent, undefined);
  assert.equal(h.talentRank('not-a-talent'), 0);
  h.healthPoints = 0; assert.equal(h.learnTalent(a.id), false);
}
// The active-skill API is gone from every class.
for (const name of Object.keys(classes)) {
  const h = hero(name);
  for (const removed of ['useSkill', 'tryUseSkill', 'skill', 'skillDescription', 'skillCooldown']) {
    assert.equal(h[removed], undefined, `${name} has no ${removed}`);
  }
}
const warrior = hero('Warrior');
warrior.healthPoints = 10; warrior.talentRanks = { fury: 2 };
assert.equal(warrior.attack(), 4);
warrior.healthPoints = 30; assert.equal(warrior.attack(), 0);
// Second Wind: suppression-scaled damage instead of healing, scaling per 5 levels.
warrior.talentRanks = { secondWind: 2 }; warrior.level = 9; warrior.suppression = 100;
assert.equal(warrior.suppressionDamageBonus(), 0, 'Second Wind is inactive while Normal');
warrior.suppression = 20;
assert.equal(warrior.suppressionDamageBonus(), 2, 'Active Second Wind at level 9');
assert.equal(warrior.attack(), 2);
warrior.suppression = 0;
assert.equal(warrior.suppressionDamageBonus(), 4, 'Critical Second Wind doubles the bonus');
warrior.level = 25;
assert.equal(warrior.suppressionDamageBonus(), 20, 'Critical Second Wind scales with hero level');
warrior.suppression = 20;
assert.equal(warrior.suppressionDamageBonus(), 10, 'Active Second Wind scales with hero level');
// Second Wind no longer heals: suppression still drains through it.
warrior.level = 9; warrior.suppression = 0; warrior.healthPoints = 10; warrior.refresh();
assert.equal(warrior.healthPoints, 9, 'Second Wind does not heal while critical');
// Sustained Rage keeps healing with food, but cannot cancel suppression.
warrior.talentRanks = { sustainedRage: 2 }; warrior.healthPoints = 10; warrior.refresh();
assert.equal(warrior.healthPoints, 9, 'Sustained Rage does not function while critical');
warrior.suppression = 20; warrior.healthPoints = 10; warrior.refresh();
assert.equal(warrior.healthPoints, 12, 'Sustained Rage heals while Active');
// Same-tick settlement: passive healing in the upkeep tick lands before the
// suppression death check, so it can save a hero at 1 HP.
warrior.talentRanks = {}; warrior.passiveRegenPerTick = () => 4;
warrior.suppression = 0; warrior.healthPoints = 1; warrior.refresh();
assert.equal(warrior.healthPoints, 4, 'healing settles before the suppression death check');
delete warrior.passiveRegenPerTick;
const dwarf = hero('Dwarf'); dwarf.talentRanks = { armor: 2 };
assert.equal(dwarf.protection(), 3);
const cleric = hero('Cleric'); cleric.talentRanks = { mending: 2 };
cleric.suppression = 20; // Active: isolate Divine Mending from natural regeneration.
cleric.healthPoints = 25; cleric.refresh();
assert.equal(cleric.healthPoints, 28, 'Divine Mending heals 1 + rank per turn');
cleric.healthPoints = 29; cleric.refresh();
assert.equal(cleric.healthPoints, 30, 'passive healing is capped at max HP');
cleric.talentRanks = {}; cleric.healthPoints = 20; cleric.refresh();
assert.equal(cleric.healthPoints, 21);
cleric.suppression = 0; cleric.healthPoints = 20; cleric.refresh();
assert.equal(cleric.healthPoints, 19, 'Divine Mending does not function while critical');
const elf = hero('Elf'); elf.talentRanks = { grace: 2 };
assert.equal(elf.effectiveEvasion, 20);
elf.armor = { requiredStrength: 11 }; assert.equal(elf.effectiveEvasion, 20 / 1.2);
const wizard = hero('Wizard'); wizard.talentRanks = { mastery: 2 };
wizard.weapon = { damage: () => 2, damageType: 'fire' };
wizard.currentWeapon = () => wizard.weapon;
assert.equal(wizard.attack(), 5, 'Elemental Mastery adds 1 + rank to typed damage');
wizard.weapon.damageType = 'physical'; assert.equal(wizard.attack(), 2);
wizard.talentRanks = {}; wizard.weapon.damageType = 'shock'; assert.equal(wizard.attack(), 3);
const foreign = hero('Warrior'); foreign.level = 4;
assert.equal(foreign.learnTalent('grace'), false);
foreign.talentRanks.grace = 2; assert.equal(foreign.talentRank('grace'), 0);
// The Hero-panel Talents button opens the fullscreen tree; ranks are spent
// there, never from the small modal, and opening it costs no world time.
const { UI } = load('ui', { Phaser: { Scene: class {} }, describeEffect: effects.describeEffect });
function widget() {
  return { events: {}, text: '', visible: true, x: undefined, y: undefined, destroyed: false,
    setDepth() { return this; }, setOrigin() { return this; }, setScale() { return this; },
    setStrokeStyle() { return this; }, setInteractive() { return this; },
    setColor() { return this; }, add() { return this; },
    setPosition(x, y) { this.x = x; this.y = y; return this; },
    setDisplaySize(width, height) { this.width = width; this.height = height; return this; },
    destroy() { this.destroyed = true; return this; },
    setVisible(value) { this.visible = value; return this; },
    setText(value) { this.text = value; return this; },
    on(event, callback) { this.events[event] = callback; return this; }
  };
}
function containerWidget(x, y, children = []) {
  const result = widget();
  result.x = x; result.y = y; result.children = [...children];
  result.add = (child) => { result.children.push(...(Array.isArray(child) ? child : [child])); return result; };
  result.removeAll = (destroy) => {
    if (destroy) result.children.forEach(child => child.destroy?.());
    result.children = [];
  };
  return result;
}
function textWidget(x, y, text, style) {
  const result = widget();
  result.x = x; result.y = y; result.text = text; result.style = style;
  return result;
}
function imageWidget(x, y, texture, frame) {
  const result = widget();
  result.x = x; result.y = y; result.texture = texture; result.frame = frame;
  return result;
}
const ui = Object.create(UI.prototype);
const choosing = hero('Warrior'); choosing.level = 2; choosing.effects = [];
choosing.statsText = () => 'Hero stats';
let opened = 0;
ui.context = { player: choosing, simulationTime: 12.5, onOpenTalentTree: () => { opened += 1; } };
ui.add = { container: containerWidget, rectangle: widget, text: textWidget, image: imageWidget };
ui.buildHeroModal(); ui.heroModalOpen = true;
ui.updateHeroModal();
assert.match(ui.talentButton.text, /Talents \(1\)/);
assert.match(ui.heroModalText.text, /Unspent talent points: 1/);
ui.talentButton.events.pointerup();
assert.equal(opened, 1, 'Talents button opens the fullscreen scene');
assert.equal(ui.heroModalOpen, false, 'the small modal closes first');
assert.equal(choosing.talentRank('fury'), 0, 'no spending happens in the modal');
assert.equal(choosing.spent, undefined); assert.equal(ui.context.simulationTime, 12.5);
// Each effect in the Hero modal gets its own status icon beside its label,
// with the same frame the HUD/inspect badges use (unknown ids fall back).
const { STATUS_ICON_TEXTURE, statusIconFrame } = load('statusIconTextures');
choosing.effects = [
  { id: 'burning', name: 'Burning', duration: 5 },
  { id: 'haste', name: 'Haste', duration: 8, description: 'Doubles movement speed.' },
  { id: 'brand-new-effect', name: 'Mystery', duration: 2 }
];
ui.updateHeroModal();
assert.match(ui.heroModalText.text, /Effects:/, 'the header stays in the modal text');
const effectIcons = () => ui.heroEffects.children.filter(child => child.texture);
const effectLabels = () => ui.heroEffects.children.filter(child => child.text);
assert.equal(effectIcons().length, 3, 'one icon per effect');
assert.deepEqual(effectIcons().map(icon => icon.frame), choosing.effects.map(effect => statusIconFrame(effect.id)));
assert.ok(effectIcons().every(icon => icon.texture === STATUS_ICON_TEXTURE && icon.width === 24 && icon.height === 24));
assert.match(effectLabels()[0].text, /^Burning \(5\) — Takes 1 fire damage per turn\./);
assert.equal(effectLabels()[1].text, 'Haste (8) — Doubles movement speed.');
assert.equal(effectLabels()[2].text, 'Mystery (2)');
effectIcons().forEach((icon, i) => {
  assert.ok(icon.x < effectLabels()[i].x && icon.y === effectLabels()[i].y,
    'the icon sits immediately beside its effect label');
});
assert.ok(effectLabels()[1].y > effectLabels()[0].y && effectLabels()[2].y > effectLabels()[1].y,
  'effect rows stack downwards');
const stableIcons = effectIcons();
ui.updateHeroModal();
assert.equal(effectIcons()[0], stableIcons[0], 'unchanged effects are not rebuilt every frame');
choosing.effects[0].duration = 4;
ui.updateHeroModal();
assert.ok(stableIcons.every(icon => icon.destroyed), 'a changed duration rebuilds the rows');
assert.match(effectLabels()[0].text, /^Burning \(4\) — /);
choosing.effects = [];
ui.updateHeroModal();
assert.equal(ui.heroEffects.children.length, 0, 'expired effects clear their icons');
console.log('Rogue0 talent awards, ranks, class restrictions, passive bonuses and panel actions passed');
