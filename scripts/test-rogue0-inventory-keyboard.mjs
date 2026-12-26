import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('inventory-keyboard');
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
const { InventoryWindow, moveInventoryFocus, inventoryFocusStep } = loadLogic(
  'src/games/rogue0/inventoryWindow.ts', { Wand: class {}, attachTooltip() {} });

// Pure stepping: the equipped row (5 wide) sits above the backpack (4 wide),
// so vertical moves clamp the column when crossing between zones.
assert.deepEqual(inventoryFocusStep({ row: -1, col: 4 }, 0, 1, 5), { row: 0, col: 3 },
  'down from the artifact slot lands in the last backpack column');
assert.deepEqual(inventoryFocusStep({ row: 0, col: 3 }, 0, -1, 5), { row: -1, col: 3 },
  'up from the backpack reaches the equipped row');
assert.deepEqual(inventoryFocusStep({ row: -1, col: 0 }, -1, 0, 5), { row: -1, col: 0 },
  'horizontal movement clamps instead of wrapping');
assert.deepEqual(
  moveInventoryFocus({ row: 0, col: 0 }, 1, 0, 5, coord => coord.col === 2),
  { row: 0, col: 2 }, 'movement skips ineligible cells, landing on the next eligible one');
assert.deepEqual(
  moveInventoryFocus({ row: 0, col: 0 }, 1, 0, 5, () => false),
  { row: 0, col: 0 }, 'no eligible cell in that direction keeps the current focus');

function makeItem(name, opts = {}) {
  return {
    displayName: name, identified: true, cursed: false, curseScanned: false, glyph: '',
    count: 1, spriteTextureKey: `item-${name}`, spriteFrame: 0,
    displayDescription: `${name} description`, strengthDescription: () => '',
    ...opts,
  };
}

function windowScene() {
  const make = () => Object.assign(new EventEmitter(), {
    setOrigin() { return this; }, setStrokeStyle() { return this; }, setFillStyle() { return this; },
    setScale() { return this; }, setPosition() { return this; }, setDepth() { return this; },
    setInteractive() { return this; }, setAlpha() { return this; }, setColor() { return this; },
    setSize() { return this; }, add() { return this; }, destroy() {},
  });
  return {
    scale: { width: 800, height: 600 },
    add: {
      rectangle: (x, y, w, h, color) => Object.assign(make(), { x, y, w, h, color }),
      sprite: (x, y, key, frame) => Object.assign(make(), { x, y, key, frame }),
      text: (x, y, content) => Object.assign(make(), { x, y, content, height: 16 }),
      container: () => make(),
    },
    tweens: { add() { return { remove() {} }; } },
  };
}

function windowPlayer(backpack, weapon) {
  const calls = [];
  const player = {
    gold: 10, capacity: 20, backpack, weapon,
    armor: undefined, ring1: undefined, ring2: undefined, artifact: undefined,
    slotOf(item) {
      if (item === player.weapon) return 'weapon';
      if (item === player.armor) return 'armor';
      return undefined;
    },
    slotFor: item => item.equipSlot,
    canQuickslot: () => true,
    canAct: () => true,
    strength: 10,
    assignQuickslot(index, item) { calls.push(['assignQuickslot', index, item]); return true; },
    useItem(item) { calls.push(['use', item]); },
    equipItem(item) {
      calls.push(['equip', item]);
      player.backpack = player.backpack.filter(candidate => candidate !== item);
      player.weapon = item;
    },
    unequipItem(item) { calls.push(['unequip', item]); },
    dropItem(item) {
      calls.push(['drop', item]);
      player.backpack = player.backpack.filter(candidate => candidate !== item);
    },
    beginThrow(item) { calls.push(['throw', item]); },
    sortBackpack() { calls.push(['sort']); player.backpack.reverse(); },
  };
  return { player, calls };
}

function press(win, key, repeat = false) {
  let prevented = 0;
  const handled = win.handleKey({ key, repeat, preventDefault() { prevented++; } });
  return { handled, prevented };
}

function denseWindow() {
  const sword = makeItem('Equipped Sword', { equipSlot: 'weapon' });
  const potion = makeItem('Potion', { consumable: true });
  const blade = makeItem('Blade', { equipSlot: 'weapon' });
  const tonic = makeItem('Tonic', { consumable: true });
  const rest = ['D', 'E', 'F', 'G', 'H'].map(name => makeItem(name));
  const backpack = [potion, blade, tonic, ...rest];
  const { player, calls } = windowPlayer(backpack, sword);
  const context = { player };
  const win = new InventoryWindow(windowScene(), context);
  return { win, context, player, calls, sword, potion, blade, tonic, rest };
}

// Grid navigation with dungeon movement keys, zone crossing, and the item
// menu layered on top (Esc dismisses the menu before the window).
{
  const { win, context, player, calls, sword, potion, blade } = denseWindow();
  win.openWindow();
  assert.equal(win.focusItem, potion, 'focus starts on the first backpack item');
  assert.equal(press(win, 'ArrowRight').prevented, 1);
  assert.equal(win.focusItem, blade);
  press(win, 'ArrowDown');
  assert.equal(win.focusItem, player.backpack[5], 'down reaches the second backpack row');
  press(win, 'h');
  assert.equal(win.focusItem, player.backpack[4]);
  press(win, 'u');
  assert.equal(win.focusItem, potion, 'diagonal up-left returns to the first backpack row');
  press(win, 'ArrowUp');
  assert.equal(win.focusItem, sword, 'up from the backpack crosses to the equipped row');
  assert.equal(win.focusIndex, 0);
  press(win, 'ArrowRight');
  assert.equal(win.focusItem, sword, 'empty equipped slots are skipped to the edge, focus stays');
  press(win, 'ArrowDown');
  assert.equal(win.focusItem, potion);
  press(win, 'PageDown');
  assert.equal(win.focusItem, player.backpack[5], 'PageDown is the down-right diagonal');
  press(win, 'k');
  assert.equal(win.focusItem, blade);

  // Item menu: arrows choose among enabled actions, Enter runs the focused one.
  press(win, 'Enter');
  assert.equal(win.menuItem, blade);
  assert.equal(win.menuActionIndex, 0, 'first enabled action (Equip) is focused');
  press(win, 'j');
  assert.equal(win.menuActionIndex, 1);
  press(win, 'ArrowDown');
  assert.equal(win.menuActionIndex, 2);
  press(win, 'ArrowDown');
  assert.equal(win.menuActionIndex, 2, 'menu focus clamps at the last action');
  press(win, 'k');
  press(win, 'k');
  assert.equal(win.menuActionIndex, 0);
  press(win, 'Enter');
  assert.deepEqual(calls, [['equip', blade]]);
  assert.equal(win.menuItem, undefined, 'running an action closes the item menu');
  assert.equal(win.isOpen(), true, 'equipping (a free action) keeps the window open');
  assert.equal(win.focusItem, blade, 'focus follows the equipped item to the weapon slot');
  assert.equal(win.focusIndex, 0);

  // Esc peels layers: menu first, then the window.
  press(win, 'Enter');
  assert.equal(win.menuItem, blade);
  press(win, 'Escape');
  assert.equal(win.menuItem, undefined);
  assert.equal(win.isOpen(), true);
  assert.equal(context.inventoryOpen, true);
  press(win, 'Escape');
  assert.equal(win.isOpen(), false);
  assert.equal(context.inventoryOpen, false);

  // Sort is a keyboard action too, and focus follows the item through it.
  win.openWindow();
  assert.equal(win.focusItem, potion, 'reopening resets focus to the first backpack item');
  press(win, 's');
  assert.deepEqual(calls.at(-1), ['sort']);
  assert.equal(win.isOpen(), true, 'sorting does not close the window');
  assert.equal(win.focusItem, potion, 'focus stays on the same item after sorting');
  press(win, 'b');
  assert.equal(win.isOpen(), false, 'b closes from the grid');
}

// Drop (consuming the focused item) moves focus to the item that shifted in.
{
  const { win, player, calls, potion } = denseWindow();
  win.openWindow();
  press(win, 'Enter');
  assert.equal(win.menuItem, potion);
  press(win, 'ArrowDown'); // Use -> Drop
  press(win, 'Enter');
  assert.deepEqual(calls, [['drop', potion]]);
  assert.equal(win.focusItem, player.backpack[0], 'focus falls to the shifted-in item');
  assert.equal(win.focusIndex, 5);
}

// A held Enter must not fire actions repeatedly.
{
  const { win, calls, potion } = denseWindow();
  win.openWindow();
  press(win, 'Enter');
  press(win, 'Enter', true);
  assert.deepEqual(calls, [], 'repeated Enter does not use the potion');
  assert.equal(win.menuItem, potion, 'menu is still open');
}

// Sparse backpacks: gaps are skipped in every direction.
{
  const potion = makeItem('Potion', { consumable: true });
  const tonic = makeItem('Tonic', { consumable: true });
  const { player } = windowPlayer([potion, undefined, tonic], undefined);
  const win = new InventoryWindow(windowScene(), { player });
  win.openWindow();
  assert.equal(win.focusItem, potion);
  press(win, 'ArrowRight');
  assert.equal(win.focusItem, tonic, 'right skips the empty slot');
  press(win, 'ArrowLeft');
  assert.equal(win.focusItem, potion, 'left skips back over the empty slot');
  press(win, 'ArrowDown');
  assert.equal(win.focusItem, potion, 'down with nothing below keeps focus');
}

// Quickslot and item-target pickers confirm with the same keys, and skip
// ineligible items exactly like the pointer dimming does.
{
  const { win, calls, blade } = denseWindow();
  win.chooseQuickslot(2);
  assert.equal(win.focusItem.displayName, 'Potion');
  press(win, 'ArrowRight');
  press(win, 'Enter');
  assert.deepEqual(calls, [['assignQuickslot', 2, blade]]);
  assert.equal(win.isOpen(), false, 'assigning a quickslot closes the window');
}
{
  const { win, calls, blade, tonic } = denseWindow();
  win.openWindow();
  const used = [];
  win.targetedItem = {
    itemTargetTitle: 'CHOOSE',
    canTargetItem: item => item !== blade,
    useOnItem: item => { used.push(item); return true; },
  };
  win.render();
  press(win, 'ArrowRight');
  assert.equal(win.focusItem, tonic, 'picker focus skips the ineligible Blade');
  press(win, 'Enter');
  assert.deepEqual(used, [tonic]);
  assert.deepEqual(calls, []);
  assert.equal(win.isOpen(), false);
}

// Empty inventory: keys are harmless no-ops.
{
  const { player } = windowPlayer([], undefined);
  const win = new InventoryWindow(windowScene(), { player });
  win.openWindow();
  assert.equal(win.focusIndex, -1);
  press(win, 'ArrowRight');
  press(win, 'Enter');
  assert.equal(win.focusIndex, -1);
  assert.equal(win.menuItem, undefined);
  assert.equal(win.isOpen(), true);
  press(win, 'Escape');
  assert.equal(win.isOpen(), false);
}

console.log('Rogue0 inventory keyboard: grid/diagonal navigation, zone crossing, item menu actions, Esc layering, sort, pickers, repeat guard and sparse/empty backpacks passed');
