import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('hero-animation');
import assert from 'node:assert/strict';
import { updateHeroAnimation as update } from '../src/games/rogue0/heroAnimation.ts';
import { drawWarrior, heroFrame, heroPixels, strikePose, syncHeroFrame } from "../src/games/rogue0/heroAppearance.ts";
function sprite() {
  return { x: 32, y: 48, flipX: false, displayOriginX: 0, displayOriginY: 0,
    setFlipX(v) { this.flipX = v; },
    setDisplayOrigin(x, y) { this.displayOriginX = x; this.displayOriginY = y; } };
}
const hero = { sprite: sprite(), healthPoints: 10, moving: false, tweens: 0 };
update(hero, 0);
update(hero, 2700);
assert.equal(hero.sprite.flipX, true);
update(hero, 4000);
assert.equal(hero.sprite.flipX, false);
assert.deepEqual([hero.sprite.x, hero.sprite.y], [32, 48]);
hero.moving = true;
hero.sprite.x -= 8;
update(hero, 4016);
assert.equal(hero.sprite.flipX, true);
assert.equal(hero.sprite.displayOriginY, 2);
hero.sprite.x -= 8;
update(hero, 4032);
assert.equal(hero.sprite.displayOriginY, 0);
hero.moving = false;
update(hero, 4048);
assert.equal(hero.sprite.flipX, true);
update(hero, 6800);
assert.equal(hero.sprite.flipX, false);
hero.tweens = 1;
update(hero, 6816);
assert.equal(hero.sprite.flipX, true);
assert.equal(hero.sprite.displayOriginY, 0);
hero.tweens = 0;
hero.sprite.x = 200;
update(hero, 6832);
assert.equal(hero.sprite.displayOriginY, 0);
hero.sprite = sprite();
update(hero, 7000);
assert.equal(hero.sprite.flipX, false);
update(undefined, 7100);
hero.healthPoints = 0;
update(hero, 9800);
assert.equal(hero.sprite.flipX, false);

const frames = new Set();
const art = new Set();
for (let armor = 0; armor <= 5; armor++) {
  for (let hand = 0; hand < 6; hand++) {
    const loadout = {
      armor: armor ? { tier: armor } : undefined,
      weapon: hand ? { tier: hand } : undefined,
    };
    const frame = heroFrame(loadout);
    assert.equal(frame, armor * 6 + hand);
    frames.add(frame);
    const pixels = heroPixels(armor, hand);
    assert.equal(pixels.length, 32 * 44);
    art.add(JSON.stringify(pixels));
  }
}
assert.equal(frames.size, 36);
assert.equal(art.size, 36);
const changes = [];
const actor = { frame: { name: '0' }, setFrame(name, resize, origin) {
  changes.push([name, resize, origin]);
  this.frame.name = name;
} };
syncHeroFrame(actor, {});
syncHeroFrame(actor, { weapon: { tier: 1 } });
syncHeroFrame(actor, { armor: { tier: 5 }, weapon: { tier: 1 } });
syncHeroFrame(actor, { armor: { tier: 5 }, weapon: { tier: 1 } });
syncHeroFrame(actor, {});
assert.deepEqual(changes, [['1', false, false], ['31', false, false], ['0', false, false]]);

// A lunge must keep facing the target during recoil, without a walking bounce.
const fighter = { ...hero, sprite: sprite(), moving: true, healthPoints: 10,
  armor: { tier: 3 }, weapon: { tier: 5 }, meleePose: { dx: -1, dy: 0, tween: { totalProgress: 0.59 } } };
Object.assign(fighter.sprite, { ...actor, scaleX: 0.5, scaleY: 0.5, depth: 3, alpha: 1, visible: true });
update(fighter, 0);
fighter.sprite.x += 2;
update(fighter, 80);
assert.equal(fighter.sprite.flipX, true);
assert.equal(fighter.sprite.displayOriginY, 0);
const grip = {
  setFrame(key) { this.key = key; return this; },
  setScale(x) { this.scaleX = x; return this; },
  setRotation(angle) { this.angle = angle; return this; },
  setPosition(x, y) { this.x = x; this.y = y; return this; },
  setDepth() { return this; }, setAlpha() { return this; },
  setVisible(value) { this.visible = value; return this; }
};
drawWarrior(fighter, grip);
assert.equal(grip.key, 'grip-5');
assert.equal(grip.scaleX, -0.5);
assert.equal(grip.angle, -Math.PI / 2);
assert.equal(fighter.sprite.frame.name, 'body-3');
delete fighter.meleePose;
drawWarrior(fighter, grip);
assert.equal(grip.visible, false);
assert.equal(fighter.sprite.frame.name, '23');
assert.equal(strikePose(1, 1, 0, 0.37).angle, Math.PI / 2);
assert.ok(strikePose(1, 1, 0, 0.37).x > strikePose(1, 1, 0, 0).x);
assert.ok(strikePose(5, 1, 0, 0).y < strikePose(5, 1, 0, 0.59).y);
for (let tier = 0; tier <= 5; tier++) {
  const impact = [0.45, 0.37, 0.46, 0.49, 0.54, 0.59][tier];
  assert.equal(strikePose(tier, 0, -1, impact).angle, 0);
  assert.equal(strikePose(tier, 0, 1, impact).angle, Math.PI);
  assert.ok(heroPixels(0, tier, 'grip').some(pixel => pixel >= 0));
}

// A diagonal step and a cardinal step take one footfall each. Idle turns
// between commands must preserve which foot comes next.
const walker = { ...fighter, sprite: { ...sprite(), frame: { name: '23' }, setFrame: actor.setFrame } };
update(walker, 0);
for (const side of [1, -1]) {
  const startX = walker.sprite.x, startY = walker.sprite.y;
  walker.moving = true;
  walker.walkTween = { totalProgress: 0 };
  for (const [progress, lift] of [[0.15, 1], [0.5, 2], [0.85, 1]]) {
    walker.walkTween.totalProgress = progress;
    walker.sprite.x = startX + 16 * progress;
    walker.sprite.y = startY + (side === 1 ? 16 * progress : 0);
    const stride = update(walker, 100 * progress + (side === 1 ? 0 : 500));
    assert.equal(stride, side * lift);
    drawWarrior(walker, grip, stride);
    assert.equal(walker.sprite.frame.name, 'walk-23:' + stride);
    assert.equal(grip.visible, false);
  }
  delete walker.walkTween;
  walker.moving = false;
  drawWarrior(walker, grip, update(walker, side === 1 ? 100 : 600));
  assert.equal(walker.sprite.frame.name, '23');
  assert.equal(walker.sprite.displayOriginY, 0);
}
walker.moving = true;
walker.sprite.x += 8;
assert.equal(update(walker, 700), 0, 'forced movement does not take a step');
for (let armor = 0; armor < 6; armor++) {
  for (let hand = 0; hand < 6; hand++) {
    const cycle = new Set();
    for (const stride of [-2, -1, 0, 1, 2]) {
      const pixels = heroPixels(armor, hand, 'idle', stride);
      assert.equal(pixels.length, 32 * 44);
      cycle.add(JSON.stringify(pixels));
    }
    assert.equal(cycle.size, 5);
  }
}
console.log('Warrior alternating steps, 36 loadouts, melee direction, grip, recoil and recovery passed');


// The Warrior's face stays visible regardless of movement or attack direction.
for (const direction of ['front', 'back', 'side']) {
  fighter.direction = direction;
  drawWarrior(fighter, grip, 1);
  assert.equal(fighter.sprite.frame.name, 'walk-23:1');
  drawWarrior(fighter, grip);
  assert.equal(fighter.sprite.frame.name, '23');
  fighter.meleePose = { dx: 0, dy: -1, tween: { totalProgress: 0.5 } };
  drawWarrior(fighter, grip);
  assert.equal(fighter.sprite.frame.name, 'body-3');
  delete fighter.meleePose;
}
