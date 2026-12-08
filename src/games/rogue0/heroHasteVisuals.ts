import type Phaser from 'phaser';
import type { Entity } from './entity';

type HasteVisual = {
  sheet: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
};

const streaks = new WeakMap<Phaser.Scene, HasteVisual>();

// One full streaming cycle in milliseconds; lanes and streaks are
// phase-shifted inside it so the flow reads as continuous speed.
const CYCLE_MS = 420;
// How far a streak travels behind the hero at full strength and scale.
const TRAVEL = 10;
// Streak rows down the lower body (fractions of the sprite box) for
// horizontal travel, and columns across it for vertical travel.
const ROWS: ReadonlyArray<number> = [0.52, 0.68, 0.84];
const COLUMNS: ReadonlyArray<number> = [0.28, 0.5, 0.72];

/**
 * Golden speed streaks trailing behind a hasted hero. Presentation only:
 * it reads `effects` and never ticks, adds or removes them, and it draws a
 * separate Graphics object so the hero sprite's own tint (low-health red,
 * white hit flash) and alpha (invisibility) are left alone. Fixed phases
 * on purpose: presentation must never consume gameplay RNG.
 */
export function updateHeroHaste(scene: Phaser.Scene, hero: Entity | undefined, now: number): void {
  const sprite = hero?.sprite;
  const haste = hero?.effects.filter(effect => effect.id === 'haste');
  if (!hero || !sprite || hero.healthPoints <= 0 || !haste?.length) {
    clearHeroHaste(scene);
    return;
  }
  let visual = streaks.get(scene);
  if (!visual) {
    visual = {
      sheet: scene.add.graphics(),
      x: sprite.x,
      y: sprite.y,
      dirX: sprite.flipX ? -1 : 1,
      dirY: 0
    };
    streaks.set(scene, visual);
  }
  // Follow the direction the sprite is actually travelling (grid movement
  // is axis-aligned, so the dominant axis is the facing), and keep the last
  // heading while idle so the streaks still stream behind a standing hero.
  const dx = sprite.x - visual.x;
  const dy = sprite.y - visual.y;
  visual.x = sprite.x;
  visual.y = sprite.y;
  if (dx !== 0 || dy !== 0) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      visual.dirX = dx < 0 ? -1 : 1;
      visual.dirY = 0;
    } else {
      visual.dirY = dy < 0 ? -1 : 1;
      visual.dirX = 0;
    }
  }

  // The ordinary buff is 2x; the Potion of Haste is 4x and reads stronger:
  // longer streaks travelling further behind the hero.
  const multiplier = Math.max(...haste.map(effect => effect.speedMultiplier ?? 2));
  const strength = Math.min(2, Math.max(0.75, multiplier / 2));

  const sx = Math.abs(sprite.scaleX);
  const sy = Math.abs(sprite.scaleY);
  const left = sprite.x - sprite.displayOriginX * sx;
  const top = sprite.y - sprite.displayOriginY * sy;
  const w = sprite.width * sx;
  const h = sprite.height * sy;
  const unit = Math.max(1, Math.round(Math.min(sx, sy)));
  const cycle = (now % CYCLE_MS) / CYCLE_MS;

  const sheet = visual.sheet;
  sheet.clear().setVisible(sprite.visible).setAlpha(sprite.alpha);
  sheet.setDepth(Math.min(99, sprite.depth + 0.05));

  // Two streaks per lane, half a cycle apart, phase-shifted per lane. Each
  // streak starts at the trailing edge of the silhouette, lengthens and
  // streams further behind the hero while fading out.
  const lanes = visual.dirX !== 0 ? ROWS : COLUMNS;
  lanes.forEach((lane, laneIndex) => {
    [0, 0.5].forEach(offset => {
      const phase = (cycle + offset + laneIndex / lanes.length / 2) % 1;
      const fade = 1 - phase;
      if (visual.dirX !== 0) {
        const travel = Math.round(phase * TRAVEL * strength * sx);
        const length = Math.max(unit, Math.round((4 + 6 * phase) * strength * sx));
        const edge = visual.dirX > 0 ? left : left + w;
        const near = edge - visual.dirX * travel;
        const x = Math.round(Math.min(near, near - visual.dirX * length));
        const y = Math.round(top + lane * h);
        sheet.fillStyle(0xf0d84a, 0.15 + 0.45 * fade).fillRect(x, y - unit, length, unit * 2);
        sheet.fillStyle(0xfff6b0, 0.25 + 0.65 * fade).fillRect(x, y, length, unit);
      } else {
        const travel = Math.round(phase * TRAVEL * strength * sy);
        const length = Math.max(unit, Math.round((4 + 6 * phase) * strength * sy));
        const edge = visual.dirY > 0 ? top : top + h;
        const near = edge - visual.dirY * travel;
        const y = Math.round(Math.min(near, near - visual.dirY * length));
        const x = Math.round(left + lane * w);
        sheet.fillStyle(0xf0d84a, 0.15 + 0.45 * fade).fillRect(x - unit, y, unit * 2, length);
        sheet.fillStyle(0xfff6b0, 0.25 + 0.65 * fade).fillRect(x, y, unit, length);
      }
    });
  });
}

export function clearHeroHaste(scene: Phaser.Scene): void {
  streaks.get(scene)?.sheet.destroy();
  streaks.delete(scene);
}
