import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('hero-animation');
import assert from 'node:assert/strict';
import { updateHeroAnimation as update } from '../src/games/rogue0/heroAnimation.ts';
import { heroFrame, heroPixels, syncHeroFrame } from "../src/games/rogue0/heroAppearance.ts";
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
console.log('Hero poses, movement, sprite lifecycle and all 36 equipment appearances passed');
