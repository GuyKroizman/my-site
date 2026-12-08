import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('inventory-colors');
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { loadLogic } from './lib/rogue0-logic-loader.mjs';
const { InventoryWindow } = loadLogic('src/games/rogue0/inventoryWindow.ts', { attachTooltip() {} });
function render(item, equipped = false, selected = false) {
  const children = [], tweens = [], icons = [];
  const make = () => Object.assign(new EventEmitter(), {
    setOrigin() { return this; }, setStrokeStyle() { return this; },
    setScale(scale) { this.iconScale = scale; return this; },
    setInteractive() { return this; }, setAlpha(alpha) { this.alpha = alpha; return this; },
  });
  const scene = {
    add: {
      rectangle(x, y, w, h, color) { return Object.assign(make(), { color }); },
      sprite(x, y, key, frame) {
        const icon = Object.assign(make(), { key, frame });
        icons.push(icon);
        return icon;
      },
      text: make,
      graphics() {
        return Object.assign(make(), {
          rects: [],
          setPosition(x, y) { this.position = [x, y]; return this; },
          setScale(sx, sy) { this.scale = [sx, sy]; return this; },
          fillStyle(color, alpha) { this.fill = [color, alpha]; return this; },
          fillRect(x, y, w, h) { this.rects.push([x, y, w, h, ...this.fill]); return this; },
        });
      },
    },
    tweens: { add(config) {
      const tween = { ...config, remove() { this.removed = true; } };
      tweens.push(tween);
      return tween;
    } },
  };
  const ui = new InventoryWindow(scene, { player: { slotOf: () => equipped ? 'weapon' : undefined } });
  ui.winRoot = { add: child => children.push(child) };
  ui.renderCell(0, 0, item, selected);
  return { children, tweens, icons };
}
const item = { identified: false, cursed: false, count: 1 };
const unknown = render(item);
assert.equal(unknown.children[0].color, 0x352c22);
assert.equal(render({ ...item, cursed: true }).children[0].color, unknown.children[0].color);
assert.equal(render({ ...item, cursed: true }).tweens.length, 0);
assert.equal(render({ ...item, identified: true }).children[0].color, 0x102846);
assert.equal(render(item, true).children[0].color, 0x102846);
// Learning the curse outcome without identifying the item (Stone of Detect
// Curse, a zap reveal, or a Remove Curse scroll) also turns an unknown cell blue.
assert.equal(render({ ...item, curseScanned: true }).children[0].color, 0x102846);
assert.equal(render({ ...item, cursed: true, curseScanned: true }).children[0].color, 0x49151c);
for (const selected of [false, true]) {
  const cursed = render({ ...item, identified: true, cursed: true }, false, selected);
  assert.equal(cursed.children[0].color, 0x49151c);
  assert.equal(cursed.tweens.length, 1);
  assert.equal(cursed.tweens[0].yoyo, true);
  assert.equal(cursed.tweens[0].repeat, -1);
  assert.equal(cursed.tweens[0].targets, cursed.children[1]);
  cursed.children[1].emit('destroy');
  assert.equal(cursed.tweens[0].removed, true);
}
assert.equal(render({ ...item, cursed: true }, true).tweens.length, 1);
assert.equal(render(undefined).children[0].color, 0x16121c);
// Check rendered output, not the spelling of getter calls in the source.
// Identification must not replace visible floor art with a generic unknown icon.
for (const identified of [false, true]) {
  for (const [key, frame] of [['custom-item', 0], ['tiles', 123]]) {
    const item = Object.freeze({ identified, count: 1, tint: 0xabc123,
      spriteTextureKey: key, spriteFrame: frame, unidentifiedTextureKey: 'wrong-placeholder' });
    const { icons } = render(item);
    assert.equal(icons.length, 1);
    assert.deepEqual([icons[0].key, icons[0].frame, icons[0].tint], [key, frame, item.tint]);
  }
}
// A fire glyph (visible even before identification) gets small flickering
// flames along one side of the sword's diagonal blade: a slim halo/tongues
// layer behind the icon and shorter licks over that edge in front.
for (const glyph of ['', 'frost']) {
  const plain = render({ ...item, glyph });
  assert.equal(plain.tweens.length, 0, `a ${glyph || 'plain'} glyph animates nothing`);
  assert.ok(!plain.children.some(child => child.rects), `a ${glyph || 'plain'} glyph draws no flames`);
}
{
  const fired = render({ ...item, glyph: 'fire', spriteTextureKey: 'weapon-dagger', spriteFrame: 0 });
  const flames = fired.children.filter(child => child.rects);
  assert.equal(fired.icons.length, 1, 'flames are graphics, not extra item sprites');
  assert.equal(flames.length, 2, 'fire sword has a back and a front flame layer');
  const iconIndex = fired.children.indexOf(fired.icons[0]);
  assert.ok(fired.children.indexOf(flames[0]) < iconIndex, 'tall flames sit behind the icon');
  assert.ok(fired.children.indexOf(flames[1]) > iconIndex, 'short flames lick over the blade');
  const fireColors = new Set([0xa63824, 0xf58427, 0xffd66d, 0xffe596]);
  // The blade runs from the guard near the icon centre to the tip at the
  // upper-right: every flame rect must hug that line on its upper-left
  // (cutting-edge) side only, stay small, and none may sit at the hilt.
  const bladeA = [1, -2], bladeB = [9, -13];
  const bladeDir = [bladeB[0] - bladeA[0], bladeB[1] - bladeA[1]];
  const bladeLen2 = bladeDir[0] ** 2 + bladeDir[1] ** 2;
  let minCross = 0, flameArea = 0;
  for (const flame of flames) {
    // Icon centre (19, 19) in the 38px cell; flames are anchored there.
    assert.deepEqual(flame.position, [19, 19]);
    assert.ok(flame.rects.length >= 8, 'flames are drawn as coloured tongues');
    for (const [x, y, w, h, color] of flame.rects) {
      assert.ok(x >= -19 && x + w <= 19, 'flames stay within the cell width');
      assert.ok(y >= -19 && y + h <= 19, 'flames stay within the cell height');
      assert.ok(w <= 7 && h <= 7, 'flame rects stay small');
      assert.ok(fireColors.has(color), 'flame rects use the fire palette');
      flameArea += w * h;
      const cx = x + w / 2, cy = y + h / 2;
      const t = Math.min(1, Math.max(0, ((cx - bladeA[0]) * bladeDir[0] + (cy - bladeA[1]) * bladeDir[1]) / bladeLen2));
      const dist = Math.hypot(cx - (bladeA[0] + t * bladeDir[0]), cy - (bladeA[1] + t * bladeDir[1]));
      assert.ok(dist <= 8, `flame at (${cx}, ${cy}) hugs the blade line`);
      assert.ok(cy <= 2, 'no flames at the hilt or foot of the icon');
      // Cross < 0 is the upper-left side of the blade; > 0 would be the
      // lower-right edge, which must stay clean.
      const cross = bladeDir[0] * (cy - bladeA[1]) - bladeDir[1] * (cx - bladeA[0]);
      assert.ok(cross <= 0, `flame at (${cx}, ${cy}) stays on the cutting-edge side`);
      minCross = Math.min(minCross, cross);
    }
  }
  assert.ok(minCross < -50, 'flames actually reach out on the cutting-edge side');
  assert.ok(flameArea < 650, `total flame area stays small (was ${flameArea})`);
  assert.equal(fired.tweens.length, 2, 'each flame layer flickers');
  assert.deepEqual(fired.tweens.map(tween => tween.targets), flames);
  assert.notEqual(fired.tweens[0].duration, fired.tweens[1].duration, 'layers flicker out of phase');
  for (const [index, tween] of fired.tweens.entries()) {
    assert.equal(tween.yoyo, true);
    assert.equal(tween.repeat, -1);
    assert.equal(tween.alpha, 1);
    assert.equal(tween.scaleY, 1.04, 'blade flames breathe around the icon centre');
    flames[index].emit('destroy');
    assert.equal(tween.removed, true, 'closing the inventory stops the flicker tween');
  }
  // A cursed fire sword keeps its curse pulse alongside the flames.
  assert.equal(render({ ...item, glyph: 'fire', cursed: true, identified: true }).tweens.length, 3);
  // Non-blade weapons (axe/hammer art) keep the foot-of-icon flame anchor.
  const axe = render({ ...item, glyph: 'fire', spriteTextureKey: 'weapon-axe', spriteFrame: 0 });
  const axeFlames = axe.children.filter(child => child.rects);
  assert.equal(axeFlames.length, 2);
  assert.deepEqual(axeFlames[0].position, [19, 35], 'axe flames rise from the icon foot');
  assert.equal(axe.tweens[0].scaleY, 1.14);
}
console.log('Rogue0 inventory curse colors, hidden status, selection, pulse cleanup, fire glyph flames and item artwork passed');
