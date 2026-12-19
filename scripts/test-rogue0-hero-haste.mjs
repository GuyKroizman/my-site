import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('hero-haste');
import assert from 'node:assert/strict';
import { updateHeroHaste, clearHeroHaste } from '../src/games/rogue0/heroHasteVisuals.ts';
const created = [];
const scene = { add: { graphics() {
  const sheet = { lines: [], destroyed: false, style: null,
    clear() { this.lines = []; this.style = null; return this; },
    setVisible(v) { this.visible = v; return this; }, setAlpha(a) { this.alpha = a; return this; },
    setDepth(d) { this.depth = d; return this; },
    lineStyle(width, color, alpha) { this.style = { width, color, alpha }; return this; },
    lineBetween(x1, y1, x2, y2) { this.lines.push({ x1, y1, x2, y2, ...this.style }); return this; },
    destroy() { this.destroyed = true; },
  };
  created.push(sheet); return sheet;
} } };
const lineLength = line => Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
// 16x24 hero art anchored at the cell bottom, matching rendering.actorOriginY.
const sprite = { x: 32, y: 48, width: 16, height: 24, displayOriginX: 0, displayOriginY: 8,
  scaleX: 1, scaleY: 1, depth: 5, alpha: 1, visible: true, tint: 0xffffff, flipX: false };
const hero = { sprite, effects: [], healthPoints: 30, moving: true, tweens: 0 };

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
  assert.equal(sheet.lines.length, 12, 'three lanes, two streaks each, halo plus core');
  assert.equal(sheet.depth, 5.05, 'sits just above the hero sprite');
  // Default facing is right, so the streaks trail off the left edge (x=32),
  // down the lower body of the art (top=40, bottom=64), as short lines.
  assert.deepEqual([sheet.lines[0].x1, sheet.lines[0].y1, sheet.lines[0].x2, sheet.lines[0].y2],
    [32, 52, 29, 52], 'first halo hugs the trailing edge');
  assert.equal(sheet.lines[0].width, 2, 'halo is the wider line');
  assert.equal(sheet.lines[0].color, 0xf0d84a, 'gold halo, matching the haste icon');
  assert.deepEqual([sheet.lines[1].x1, sheet.lines[1].y1, sheet.lines[1].x2, sheet.lines[1].y2],
    [32, 52, 29, 52], 'core sits on the same line inside its halo');
  assert.equal(sheet.lines[1].width, 1, 'core is the thinner line');
  assert.equal(sheet.lines[1].color, 0xfff6b0, 'pale core, matching the haste icon');
  for (const line of sheet.lines) {
    assert.ok(Math.max(line.x1, line.x2) <= 32, 'every streak trails behind rightward facing');
    assert.ok(Math.min(line.x1, line.x2) >= 32 - 16, 'streaks stay close behind the hero, not a wake across the map');
    assert.ok(line.y1 >= 50 && line.y1 <= 61 && line.y1 === line.y2, 'streaks stream over the legs and feet, not the face');
    assert.ok(lineLength(line) > 0 && lineLength(line) <= 6, 'lines stay short');
    assert.ok(line.alpha > 0 && line.alpha <= 1, 'alpha stays in range');
  }
  sheet.lines.forEach((line, index) => {
    assert.equal(line.width, index % 2 ? 1 : 2, 'halo plus core widths');
    assert.equal(line.color, index % 2 ? 0xfff6b0 : 0xf0d84a, 'gold halo with a pale core');
  });

  // Streaming: streaks travel and fade, then the cycle repeats exactly.
  const initial = structuredClone(sheet.lines);
  updateHeroHaste(scene, hero, 210);
  assert.notDeepEqual(sheet.lines, initial, 'the streaks stream backwards');
  updateHeroHaste(scene, hero, 420);
  assert.deepEqual(sheet.lines, initial, 'the cycle repeats deterministically');

  // Standing still shows no streaks, even while hasted; the sheet is kept
  // (hidden) rather than destroyed so movement resumes on the same object.
  hero.moving = false;
  updateHeroHaste(scene, hero, 300);
  assert.equal(sheet.lines.length, 0, 'a standing hasted hero gets no streaks');
  assert.equal(sheet.visible, false, 'the streaks hide while standing');
  assert.equal(sheet.destroyed, false, 'standing keeps the sheet alive');
  assert.equal(created.length, 1, 'standing creates no new graphics object');
  hero.moving = true;
  updateHeroHaste(scene, hero, 300);
  assert.equal(sheet.lines.length, 12, 'the streaks return the moment the hero walks again');

  // The walking bob raises y and displayOriginY together, so the drawn art
  // does not move and neither should the streaks.
  sprite.x += 4; sprite.y += 2; sprite.displayOriginY += 2;
  updateHeroHaste(scene, hero, 0);
  for (let i = 0; i < initial.length; i++) {
    assert.equal(sheet.lines[i].x1, initial[i].x1 + 4, 'follows interpolated movement');
    assert.equal(sheet.lines[i].x2, initial[i].x2 + 4, 'follows interpolated movement');
    assert.equal(sheet.lines[i].y1, initial[i].y1, 'stays glued to the drawn silhouette during the bob');
  }

  // The 4x Potion of Haste reads stronger than the ordinary 2x buff.
  const ordinaryReach = Math.min(...sheet.lines.flatMap(line => [line.x1, line.x2]));
  const ordinaryLength = Math.max(...sheet.lines.map(lineLength));
  hero.effects = [{ id: 'haste', duration: 40, speedMultiplier: 4 }];
  updateHeroHaste(scene, hero, 0);
  assert.ok(Math.max(...sheet.lines.map(lineLength)) > ordinaryLength, 'stronger haste stretches the streaks');
  assert.ok(Math.max(...sheet.lines.map(lineLength)) <= 12, 'even stronger haste keeps the lines short');
  assert.ok(Math.min(...sheet.lines.flatMap(line => [line.x1, line.x2])) < ordinaryReach, 'stronger haste reaches further behind');
  hero.effects = [{ id: 'haste', duration: 8 }];

  sprite.scaleX = sprite.scaleY = 2;
  updateHeroHaste(scene, hero, 0);
  assert.equal(sheet.lines[0].width, 4, 'halo thickness scales with the art');
  assert.equal(lineLength(sheet.lines[1]), 6, 'streak length scales with the art');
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
  for (const line of sheet.lines) assert.ok(Math.min(line.x1, line.x2) >= 44, 'moving left streams the streaks off the right edge');
  sprite.y += 8;
  updateHeroHaste(scene, hero, 0);
  for (const line of sheet.lines) {
    assert.ok(Math.max(line.y1, line.y2) <= 48, 'moving down streams the streaks off the top');
    assert.ok(line.x1 >= 27 && line.x1 <= 45 && line.x1 === line.x2, 'vertical streaks stay within the silhouette width');
  }
  sprite.y -= 16;
  updateHeroHaste(scene, hero, 0);
  for (const line of sheet.lines) assert.ok(Math.min(line.y1, line.y2) >= 56, 'moving up streams the streaks off the soles');

  // Diagonal travel streaks along the diagonal, trailing up-left for a
  // down-right step (box now x 36..52, y 40..64) and down-right for an
  // up-left step back to x 28..44, y 32..56.
  sprite.x += 8; sprite.y += 8;
  updateHeroHaste(scene, hero, 0);
  for (const line of sheet.lines) {
    const run = Math.abs(line.x2 - line.x1);
    const rise = Math.abs(line.y2 - line.y1);
    assert.ok(run > 0 && rise > 0, 'diagonal streaks move on both axes');
    assert.ok(Math.abs(run - rise) <= 1, 'diagonal streaks run at 45 degrees');
    assert.ok(line.x2 < line.x1 && line.y2 < line.y1, 'moving down-right trails up-left');
    assert.ok(line.x1 <= 36 || line.y1 <= 40, 'the near end starts at or behind the trailing edges');
    assert.ok(lineLength(line) <= 6, 'diagonal lines stay short');
  }
  sprite.x -= 8; sprite.y -= 8;
  updateHeroHaste(scene, hero, 0);
  for (const line of sheet.lines) {
    const run = Math.abs(line.x2 - line.x1);
    const rise = Math.abs(line.y2 - line.y1);
    assert.ok(run > 0 && rise > 0 && Math.abs(run - rise) <= 1, 'diagonal streaks run at 45 degrees');
    assert.ok(line.x2 > line.x1 && line.y2 > line.y1, 'moving up-left trails down-right');
    assert.ok(line.x1 >= 44 || line.y1 >= 56, 'the near end starts at or behind the trailing edges');
  }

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
  for (const line of created[3].lines) assert.ok(Math.min(line.x1, line.x2) >= 44, 'recreated streaks trail the remembered facing');
  hero.sprite = undefined;
  updateHeroHaste(scene, hero, 800);
  assert.equal(created[3].destroyed, true, 'a hero without a sprite clears the streaks');
} finally { Math.random = random; }
console.log('Rogue0 hero haste: short trailing lines, diagonal streaks, streaming cycle, strength scaling, direction by travel, movement/bob/scale tracking, visibility, expiry, death and cleanup passed');
