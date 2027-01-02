import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('store-detail');
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
import * as layout from '../src/games/rogue0/store/storeLayout.ts';
import * as gestures from '../src/games/rogue0/store/storePanGesture.ts';
import { sellableItems } from '../src/games/rogue0/store/shopModel.ts';

// StoreScene is a Phaser scene, so guard the rendered text the same way the
// button-hints suite does: read the real source, not a copy of the label.
const source = fs.readFileSync(new URL('../src/games/rogue0/store/StoreScene.ts', import.meta.url), 'utf8');

// The item-detail panel is shared: buy opens it from a shelf, sell-detail from
// the sell grid.
const detailStart = source.indexOf('const item = this.detail!;');
assert.ok(detailStart !== -1, 'the shared item-detail block still exists');
const detailBlock = source.slice(detailStart);

assert.match(detailBlock, /buying \? 'Buy \[Enter\]' : 'Sell 1 \[Enter\]'/,
  'the detail panel has buy / sell-one buttons');
assert.match(detailBlock, /'Sell all \[A\]'[^\n]*this\.trade\(item\.count\)/,
  'sell-all still trades that same count');

// Counts remain visible where the item is picked, too.
assert.match(source, /`×\$\{slot\.item\.count\}`/, 'shelves keep their stack badge');
assert.match(source, /String\(item\.count\), 16\)\.setOrigin\(1\)/, 'sell grid keeps its stack count');

// Execute the real scene rendering/navigation with a recording Phaser boundary.
// Unlike source checks, this catches rows that exist but are offscreen or covered
// by the footer, and a stale camera viewport after an orientation change.
const { StoreScene } = loadLogic('src/games/rogue0/store/StoreScene.ts', {
  Phaser: { Scene: class {} }, ...layout, ...gestures, sellableItems,
  sellPrice: () => 5, purchaseFailure: () => undefined,
  buttonLabel: label => label, isTouchFirstDevice: () => true,
});
const items = Array.from({ length: 20 }, (_, i) => ({
  type: 'item', count: 2, displayName: `Item ${i}`, spriteTextureKey: 'item',
}));
const context = { storeOpen: true, player: { backpack: items, gold: 0 },
  shop: { stock: Array.from({ length: 15 }, () => ({})) } };
const scene = new StoreScene(context);
let drawn = [];
function object(kind, x, y, width, height, value) {
  const result = { kind, x, y, width, height, value, handlers: {},
    setOrigin() { return this; }, setStrokeStyle() { return this; },
    setInteractive() { return this; }, setScale(scale) { this.scale = scale; return this; },
    setColor() { return this; }, setCrop() { return this; },
    setX(x) { this.x = x; return this; }, add(child) { child.parent = this; return this; },
    on(name, action) { this.handlers[name] = action; return this; },
  };
  drawn.push(result);
  return result;
}
scene.add = {
  rectangle: (x, y, w, h, color) => object('rect', x, y, w, h, color),
  image: (x, y) => object('image', x, y),
  container: (x, y) => object('container', x, y),
  sprite: (x, y, key) => {
    const size = key === 'weapon-falchion' ? 32 : 16;
    return object('icon', x, y, size, size, key);
  },
  graphics: () => Object.assign(object('glyph'), {
    setPosition(x, y) { Object.assign(this, { x, y }); },
    setAlpha() {}, fillStyle() { return this; }, fillRect() {}, once() {},
  }),
};
scene.tweens = { add: () => ({ remove() {} }) };
scene.text = (x, y, value) => object('text', x, y, 0, 0, value);
scene.children = { removeAll() { drawn = []; } };
scene.cameras = { main: {
  width: 1280, height: 800,
  setViewport(x, y, width, height) { Object.assign(this, { x, y, width, height }); },
} };
scene.mode = 'sell';
// Portrait, landscape, tall screens and repeated rotation in the same scene.
for (const [width, height] of [[360, 640], [640, 360], [390, 844], [844, 390],
  [320, 568], [568, 320], [1080, 1920], [1920, 1080], [360, 640]]) {
  scene.scale = { width, height };
  scene.renderStore();
  assert.equal(scene.cameras.main.width, width, 'camera follows viewport width');
  assert.equal(scene.cameras.main.height, height, 'camera follows viewport height');
  const cells = drawn.filter(o => o.kind === 'rect' && o.value === 0x382d3d);
  assert.equal(cells.length, 20, 'all four backpack rows are rendered');
  const footer = drawn.find(o => o.kind === 'text' && o.value.includes('g each'));
  for (const cell of cells) {
    assert.ok(cell.x >= 0 && cell.x + cell.width <= width, 'cell fits horizontally');
    assert.ok(cell.y >= 0 && cell.y + cell.height <= height, 'cell fits vertically');
    assert.ok(cell.y + cell.height < footer.y, 'footer never covers a sell target');
    assert.ok(cell.width >= 40, 'normal phone sizes retain tappable cells');
  }
  cells[19].handlers.pointerup();
  assert.equal(scene.mode, 'sell-detail', 'bottom row is tappable');
  assert.equal(scene.detail, items[19], 'bottom-right tap opens the correct item');
  scene.back();
  assert.equal(scene.mode, 'sell');
  assert.equal(scene.sellSelected, 19, 'returning from detail preserves selection');
}
scene.sellSelected = 0;
for (let row = 0; row < 3; row++) scene.key({ key: 'ArrowDown', preventDefault() {} });
assert.equal(scene.sellSelected, 15, 'keyboard can reach the fourth row');
scene.key({ key: 'Enter', preventDefault() {} });
assert.equal(scene.detail, items[15]);
scene.back();

// Keyboard polish: letter bindings ignore case (the buttons advertise
// [S]/[A]), diagonals follow the dungeon movement keys, and the detail
// panel confirms with Space as well as Enter and scrolls by keyboard.
scene.scale = { width: 800, height: 600 };
scene.mode = 'shelves'; scene.selected = 0; scene.renderStore();
scene.key({ key: 'L', preventDefault() {} });
assert.equal(scene.selected, 1, 'uppercase L moves shelf selection right');
scene.key({ key: 'i', preventDefault() {} });
assert.equal(scene.selected, 2, 'i is the up-right diagonal on the shelves');
scene.key({ key: 'S', preventDefault() {} });
assert.equal(scene.mode, 'sell', 'uppercase S opens the sell grid');
assert.match(source, /const lower = key\.length === 1 \? key\.toLowerCase\(\) : key;/,
  'letter keys are normalized so Shift/Caps cannot dead-end [S]/[A]');
assert.match(detailBlock, /key === 'Enter' \|\| key === ' '\) this\.trade\(1\)/,
  'Space confirms in the buy/sell detail panel like Enter');
assert.match(source, /this\.detailScroller\?\.\(/,
  'arrow keys scroll the detail description through the shared scroller');
context.player.backpack = [];
scene.renderStore();
assert.equal(scene.sellSelected, 0);
assert.ok(drawn.some(o => o.value === 'You have nothing to sell.'));

// Only stacks of multiple items need a count in the shared detail title.
scene.selected = 0;
for (const mode of ['buy', 'sell-detail']) {
  scene.mode = mode;
  for (const [displayName, count, title] of [
    ['Leather armor', 1, 'Leather armor'], ['Potion', 1, 'Potion'], ['Potion', 3, 'Potion ×3'],
  ]) {
    scene.detail = { ...items[0], displayName, count };
    context.shop.stock[0] = { item: scene.detail, price: 10 };
    scene.renderStore();
    assert.equal(drawn.find(o => o.kind === 'text' && o.value.startsWith(displayName))?.value,
      title, `${mode} title for ${count} × ${displayName}`);
  }
}

// A shelf icon moves with the panorama; its larger detail and sell icons do not.
const blade = { ...items[0], spriteTextureKey: 'weapon-falchion', glyph: 'frost' };
scene.scale = { width: 360, height: 640 };
context.shop.stock[0] = { item: blade, price: 10 };
context.player.backpack = [blade];
scene.selected = 0;
scene.detail = blade;
for (const mode of ['shelves', 'sell', 'sell-detail']) {
  scene.mode = mode;
  scene.renderStore();
  const icons = drawn.filter(o => o.kind === 'icon');
  assert.equal(icons.length, mode === 'shelves' ? 1 : 2);
  assert.ok(scene.artLayer, 'portrait shelves use panorama');
  for (const [i, icon] of icons.entries()) {
    const index = drawn.indexOf(icon);
    for (const layer of [drawn[index - 1], drawn[index + 1]]) {
      assert.equal(layer.kind, 'glyph');
      assert.equal(layer.parent, i === 0 ? scene.artLayer : undefined);
      assert.deepEqual([layer.x, layer.y], [icon.x, icon.y]);
      assert.equal(layer.scale, 0.98 * icon.scale * (icon.width / 32), 'effect follows the rendered icon size');
    }
  }
}
console.log('Store detail: stack counts, full sell-grid bounds, camera resizing, bottom-row taps, keyboard navigation and glyph icons passed');
