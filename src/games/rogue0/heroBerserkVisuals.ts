import type Phaser from 'phaser';
import type { Entity } from './entity';

const halos = new WeakMap<Phaser.Scene, Phaser.GameObjects.Graphics>();

// Number of dashes making up the bright inner ring.
const DASHES = 12;
// How much of each dash's slice is drawn (the rest is the gap between dashes).
const DASH_SPAN = 0.6;
// Polyline points per dash; enough to read as an arc of the ellipse.
const DASH_STEPS = 6;

/**
 * A halo around a strengthened hero: a soft pulsing glow ring with brighter
 * dashes slowly revolving around the sprite. Presentation only: it reads
 * `effects` and never ticks, adds or removes them, and it draws a separate
 * Graphics object so the hero sprite's own tint (low-health red, white hit
 * flash) and alpha (invisibility) are left alone. Fixed phases on purpose:
 * presentation must never consume gameplay RNG.
 *
 * The Scroll of Rage glows amber. The Berserk Potion's crit bonus turns
 * the halo red, even if a scroll subsequently refreshes the effect.
 */
export function updateHeroBerserk(scene: Phaser.Scene, hero: Entity | undefined, now: number): void {
  const sprite = hero?.sprite;
  const strengthened = hero?.effects.find(effect => effect.id === 'strengthened');
  if (!hero || !sprite || hero.healthPoints <= 0 || !strengthened) {
    clearHeroBerserk(scene);
    return;
  }
  const berserk = (strengthened.critBonus ?? 0) > 0;
  let halo = halos.get(scene);
  if (!halo) {
    halo = scene.add.graphics();
    halos.set(scene, halo);
  }
  const sx = Math.abs(sprite.scaleX);
  const sy = Math.abs(sprite.scaleY);
  const left = sprite.x - sprite.displayOriginX * sx;
  const top = sprite.y - sprite.displayOriginY * sy;
  const w = sprite.width * sx;
  const h = sprite.height * sy;
  const unit = Math.max(1, Math.round(Math.min(sx, sy)));
  const cx = left + w / 2;
  const cy = top + h / 2;
  // Breathing pulse: the ring swells and brightens, then settles back.
  const pulse = 0.5 + 0.5 * Math.sin(now / 240);
  const breathe = (2 + 1.5 * pulse) * unit;
  const rx = w / 2 + breathe;
  const ry = h / 2 + breathe;

  halo.clear().setVisible(sprite.visible).setAlpha(sprite.alpha);
  halo.setDepth(Math.min(99, sprite.depth + 0.05));

  // Soft full glow hugging the silhouette just outside the bright dashes.
  halo.lineStyle(3 * unit, berserk ? 0xff2a18 : 0xff820e, 0.18 + 0.22 * pulse);
  halo.strokeEllipse(cx, cy, (rx + 2 * unit) * 2, (ry + 2 * unit) * 2);

  // Bright dashes revolving slowly around the hero.
  halo.lineStyle(unit, berserk ? 0xff5a36 : 0xffcc55, 0.75 + 0.25 * pulse);
  const rotation = now / 700;
  const slice = (Math.PI * 2) / DASHES;
  for (let dash = 0; dash < DASHES; dash++) {
    const start = rotation + dash * slice;
    halo.beginPath();
    for (let step = 0; step <= DASH_STEPS; step++) {
      const angle = start + (step / DASH_STEPS) * slice * DASH_SPAN;
      const x = cx + Math.cos(angle) * rx;
      const y = cy + Math.sin(angle) * ry;
      if (step === 0) halo.moveTo(x, y);
      else halo.lineTo(x, y);
    }
    halo.strokePath();
  }
}

export function clearHeroBerserk(scene: Phaser.Scene): void {
  halos.get(scene)?.destroy();
  halos.delete(scene);
}
