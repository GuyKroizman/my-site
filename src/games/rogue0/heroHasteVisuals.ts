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
// horizontal travel, and columns across it for vertical travel. Diagonal
// lanes are offsets along the perpendicular, as fractions of half the
// box's extent across that perpendicular.
const ROWS: ReadonlyArray<number> = [0.52, 0.68, 0.84];
const COLUMNS: ReadonlyArray<number> = [0.28, 0.5, 0.72];
const DIAGONAL_LANES: ReadonlyArray<number> = [-0.8, 0, 0.8];

/**
 * Golden speed streaks trailing behind a hasted hero while it walks.
 * Presentation only:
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
  // Follow the direction the sprite is actually travelling, keeping both
  // components so diagonal steps (both axes move together) streak along
  // the diagonal instead of snapping to the dominant axis. Keep the last
  // heading while idle so the streaks resume in the travel direction.
  const dx = sprite.x - visual.x;
  const dy = sprite.y - visual.y;
  visual.x = sprite.x;
  visual.y = sprite.y;
  // Diagonal steps move both axes equally; a shallow mixed nudge (the
  // walking bob's interpolated drift) still reads as its dominant axis.
  const diagonalStep = dx !== 0 && dy !== 0
    && Math.min(Math.abs(dx), Math.abs(dy)) > Math.max(Math.abs(dx), Math.abs(dy)) / 2;
  if (diagonalStep) {
    visual.dirX = dx < 0 ? -1 : 1;
    visual.dirY = dy < 0 ? -1 : 1;
  } else if (dx !== 0 && Math.abs(dx) >= Math.abs(dy)) {
    visual.dirX = dx < 0 ? -1 : 1;
    visual.dirY = 0;
  } else if (dy !== 0) {
    visual.dirX = 0;
    visual.dirY = dy < 0 ? -1 : 1;
  }

  // Streaks only while walking: a walk tween is running (hero.moving,
  // excluding attack lunges, which carry tweens) or the sprite travelled
  // this frame (knockback slides). A standing hasted hero keeps the buff
  // but shows nothing; the sheet stays alive, hidden, so its position and
  // heading tracking above survives until the next step.
  const travelling = dx !== 0 || dy !== 0;
  if (!((hero.moving || travelling) && !(hero.tweens > 0))) {
    visual.sheet.clear().setVisible(false).setAlpha(sprite.alpha);
    return;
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
  // streak starts at the trailing edge of the silhouette, lengthens (only
  // a few pixels: short lines read as speed without swamping the sprite)
  // and streams further behind the hero while fading out. Streaks are
  // drawn as lines along the travel direction, so diagonal steps trail
  // along the diagonal.
  const diagonal = visual.dirX !== 0 && visual.dirY !== 0;
  const lanes = diagonal ? DIAGONAL_LANES : visual.dirX !== 0 ? ROWS : COLUMNS;
  const ux = diagonal ? visual.dirX * Math.SQRT1_2 : visual.dirX;
  const uy = diagonal ? visual.dirY * Math.SQRT1_2 : visual.dirY;
  const moveScale = diagonal ? (sx + sy) / 2 : visual.dirX !== 0 ? sx : sy;
  const cx = left + w / 2;
  const cy = top + h / 2;
  // Half the box's extent across the perpendicular: the widest lane offset
  // still crosses the sprite box (its corner at the extreme).
  const perpX = -uy;
  const perpY = ux;
  const perpHalf = (Math.abs(perpX) * w + Math.abs(perpY) * h) / 2;
  lanes.forEach((lane, laneIndex) => {
    [0, 0.5].forEach(offset => {
      const phase = (cycle + offset + laneIndex / lanes.length / 2) % 1;
      const fade = 1 - phase;
      const travel = phase * TRAVEL * strength * moveScale;
      const length = Math.max(unit, Math.round((3 + 3 * phase) * strength * moveScale));
      let anchorX: number;
      let anchorY: number;
      if (diagonal) {
        // Lane line through the box centre, offset along the perpendicular;
        // the anchor is where that line enters the box against the travel
        // direction (the trailing top/left edges for a down-right step).
        const pointX = cx + perpX * lane * perpHalf;
        const pointY = cy + perpY * lane * perpHalf;
        const enterX = Math.min((left - pointX) / ux, (left + w - pointX) / ux);
        const enterY = Math.min((top - pointY) / uy, (top + h - pointY) / uy);
        const enter = Math.max(enterX, enterY);
        anchorX = pointX + ux * enter;
        anchorY = pointY + uy * enter;
      } else if (visual.dirX !== 0) {
        anchorX = visual.dirX > 0 ? left : left + w;
        anchorY = top + lane * h;
      } else {
        anchorX = left + lane * w;
        anchorY = visual.dirY > 0 ? top : top + h;
      }
      const nearX = Math.round(anchorX - ux * travel);
      const nearY = Math.round(anchorY - uy * travel);
      const farX = Math.round(anchorX - ux * (travel + length));
      const farY = Math.round(anchorY - uy * (travel + length));
      sheet.lineStyle(unit * 2, 0xf0d84a, 0.15 + 0.45 * fade).lineBetween(nearX, nearY, farX, farY);
      sheet.lineStyle(unit, 0xfff6b0, 0.25 + 0.65 * fade).lineBetween(nearX, nearY, farX, farY);
    });
  });
}

export function clearHeroHaste(scene: Phaser.Scene): void {
  streaks.get(scene)?.sheet.destroy();
  streaks.delete(scene);
}
