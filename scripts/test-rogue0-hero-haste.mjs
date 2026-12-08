import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('hero-haste');
import assert from 'node:assert/strict';
import { updateHeroHaste, clearHeroHaste } from '../src/games/rogue0/heroHasteVisuals.ts';
const created = [];
const scene = { add: { graphics() {
  const sheet = { rects: [], fills: [], destroyed: false,
    clear() { this.rects = []; this.fills = []; return this; },
    setVisible(v) { this.visible = v; return this; }, setAlpha(a) { this.alpha = a; return this; },
    setDepth(d) { this.depth = d; return this; },
    fillStyle(color, alpha) { this.fills.push({ color, alpha }); return this; },
    fillRect(...rect) { this.rects.push(rect); return this; }, destroy() { this.destroyed = true; },
  };
  created.push(sheet); return sheet;
} } };
// 16x24 hero art anchored at the cell bottom, matching rendering.actorOriginY.
const sprite = { x: 32, y: 48, width: 16, height: 24, displayOriginX: 0, displayOriginY: 8,
  scaleX: 1, scaleY: 1, depth: 5, alpha: 1, visible: true, tint: 0xffffff, flipX: false };
const hero = { sprite, effects: [], healthPoints: 30 };

updateHeroHaste(scene, hero, 0);
assert.equal(created.length, 0, 'an unhasted hero gets no streaks');
updateHeroHaste(scene, undefined, 0);
assert.equal(created.length, 0, 'no hero, no streaks');

hero.effects = [{ id: 'haste', duration: 8 }];
const random = Math.random;
try {
  Math.random = () => { throw Error('visuals must not consume gameplay RNG'); };
  updateHeroHaste(scene, hero, 0);
  const sheet = created[0];
  assert.equal(sheet.rects.length, 12, 'three lanes, two streaks each, halo plus core');
  assert.equal(sheet.fills.length, 12, 'each rect gets its own fill style');
  assert.equal(sheet.depth, 5.05, 'sits just above the hero sprite');
  // Default facing is right, so the streaks trail off the left edge (x=32),
  // down the lower body of the art (top=40, bottom=64).
  assert.deepEqual(sheet.rects[0], [28, 51, 4, 2], 'first halo hugs the trailing edge');
  assert.deepEqual(sheet.rects[1], [28, 52, 4, 1], 'first core sits inside its halo');
  for (const [x, y, w, h] of sheet.rects) {
    assert.ok(x + w <= 32, 'every streak trails behind rightward facing');
    assert.ok(x >= 32 - 20, 'streaks stay close behind the hero, not a wake across the map');
    assert.ok(y >= 50 && y + h <= 64, 'streaks stream over the legs and feet, not the face');
  }
  sheet.fills.forEach((fill, index) => {
    assert.equal(fill.color, index % 2 ? 0xfff6b0 : 0xf0d84a, 'gold halo with a pale core, matching the haste icon');
    assert.ok(fill.alpha > 0 && fill.alpha <= 1, 'alpha stays in range');
  });

  // Streaming: streaks travel and fade, then the cycle repeats exactly.
  const initial = structuredClone(sheet.rects);
  updateHeroHaste(scene, hero, 210);
  assert.notDeepEqual(sheet.rects, initial, 'the streaks stream backwards');
  updateHeroHaste(scene, hero, 420);
  assert.deepEqual(sheet.rects, initial, 'the cycle repeats deterministically');

  // The walking bob raises y and displayOriginY together, so the drawn art
  // does not move and neither should the streaks.
  sprite.x += 4; sprite.y += 2; sprite.displayOriginY += 2;
  updateHeroHaste(scene, hero, 0);
  for (let i = 0; i < initial.length; i++) {
    assert.equal(sheet.rects[i][0], initial[i][0] + 4, 'follows interpolated movement');
    assert.equal(sheet.rects[i][1], initial[i][1], 'stays glued to the drawn silhouette during the bob');
  }

  // The 4x Potion of Haste reads stronger than the ordinary 2x buff.
  const ordinaryReach = Math.min(...sheet.rects.map(([x]) => x));
  const ordinaryLength = Math.max(...sheet.rects.map(([, , w]) => w));
  hero.effects = [{ id: 'haste', duration: 40, speedMultiplier: 4 }];
  updateHeroHaste(scene, hero, 0);
  assert.ok(Math.max(...sheet.rects.map(([, , w]) => w)) > ordinaryLength, 'stronger haste stretches the streaks');
  assert.ok(Math.min(...sheet.rects.map(([x]) => x)) < ordinaryReach, 'stronger haste reaches further behind');
  hero.effects = [{ id: 'haste', duration: 8 }];

  sprite.scaleX = sprite.scaleY = 2;
  updateHeroHaste(scene, hero, 0);
  assert.equal(sheet.rects[0][3], 4, 'halo thickness scales with the art');
  assert.equal(sheet.rects[1][2], 8, 'streak length scales with the art');
  sprite.scaleX = sprite.scaleY = 1;

  sprite.visible = false; sprite.alpha = 0.4;
  updateHeroHaste(scene, hero, 240);
  assert.equal(sheet.visible, false); assert.equal(sheet.alpha, 0.4, 'inherits invisibility styling');
  sprite.visible = true; sprite.alpha = 1;

  assert.equal(created.length, 1, 'reuse one graphics object each frame');
  assert.deepEqual(hero.effects, [{ id: 'haste', duration: 8 }], 'visuals cannot tick status effects');
  assert.equal(sprite.tint, 0xffffff, 'the hero tint (low health, hit flash) is left alone');

  // Direction follows actual travel: left, then down, then up. Sprite is at
  // (36, 50) with displayOriginY 10, so the box spans x 36..52, y 40..64.
  sprite.x -= 8;
  updateHeroHaste(scene, hero, 0);
  for (const [x] of sheet.rects) assert.ok(x >= 44, 'moving left streams the streaks off the right edge');
  sprite.y += 8;
  updateHeroHaste(scene, hero, 0);
  for (const [x, y, w, h] of sheet.rects) {
    assert.ok(y + h <= 48, 'moving down streams the streaks off the top');
    assert.ok(x >= 27 && x + w <= 45, 'vertical streaks stay within the silhouette width');
  }
  sprite.y -= 16;
  updateHeroHaste(scene, hero, 0);
  for (const [, y] of sheet.rects) assert.ok(y >= 56, 'moving up streams the streaks off the soles');

  hero.effects = [{ id: 'haste', duration: 1 }, { id: 'burning', duration: 2 }];
  updateHeroHaste(scene, hero, 300);
  assert.equal(sheet.destroyed, false, 'other effects keep the streaks alive while hasted');
  hero.effects = [{ id: 'burning', duration: 2 }];
  updateHeroHaste(scene, hero, 300);
  assert.equal(sheet.destroyed, true, 'the streaks disappear the moment haste expires');

  hero.effects = [{ id: 'haste', duration: 8 }];
  updateHeroHaste(scene, hero, 400);
  hero.healthPoints = 0;
  updateHeroHaste(scene, hero, 500);
  assert.equal(created[1].destroyed, true, 'death removes the streaks');
  hero.healthPoints = 30;
  updateHeroHaste(scene, hero, 600);
  clearHeroHaste(scene); clearHeroHaste(scene);
  assert.equal(created[2].destroyed, true, 'floor/shutdown cleanup is idempotent');
  // A recreated overlay resumes from the sprite's facing (flipX) at the
  // hero's current position (28, 42, bobbing origin 10): box x 28..44.
  sprite.flipX = true;
  updateHeroHaste(scene, hero, 700);
  assert.equal(created.length, 4, 'a still-hasted hero recreates the streaks after floor travel or load');
  for (const [x] of created[3].rects) assert.ok(x >= 44, 'recreated streaks trail the remembered facing');
  hero.sprite = undefined;
  updateHeroHaste(scene, hero, 800);
  assert.equal(created[3].destroyed, true, 'a hero without a sprite clears the streaks');
} finally { Math.random = random; }
console.log('Rogue0 hero haste: trailing gold streaks, streaming cycle, strength scaling, direction by travel, movement/bob/scale tracking, visibility, expiry, death and cleanup passed');
