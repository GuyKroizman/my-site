import type { Entity } from './entity';

// Presentation clock only: never consume gameplay RNG or schedule world actions.
const poses = new WeakMap<
  object,
  {
    x: number;
    y: number;
    idleSince: number;
    distance: number;
    foot: number;
    walk?: Phaser.Tweens.Tween;
    facingLeft: boolean;
    direction: 'front' | 'back' | 'side';
    originX: number;
    originY: number;
  }
>();

export function updateHeroAnimation(hero: Entity | undefined, now: number): number {
  const sprite = hero?.sprite;
  if (!hero || !sprite || hero.healthPoints <= 0) return 0;
  let pose = poses.get(sprite);
  if (!pose) {
    pose = {
      x: sprite.x,
      y: sprite.y,
      idleSince: now,
      distance: 0,
      foot: -1,
      facingLeft: sprite.flipX,
      direction: 'front',
      originX: sprite.displayOriginX,
      originY: sprite.displayOriginY,
    };
    poses.set(sprite, pose);
  }
  const dx = sprite.x - pose.x;
  const dy = sprite.y - pose.y;
  pose.x = sprite.x;
  pose.y = sprite.y;
  let lift = 0;
  let stride = 0;
  if (!hero.walkTween) pose.walk = undefined;
  const direction = (vx: number, vy: number) =>
    Math.abs(vx) > Math.abs(vy) ? 'side' : vy < 0 ? 'back' : 'front';
  if (hero.meleePose) {
    pose.direction = direction(hero.meleePose.dx, hero.meleePose.dy);
    if (hero.meleePose.dx) pose.facingLeft = hero.meleePose.dx < 0;
    pose.distance = 0;
    pose.idleSince = now;
    sprite.setFlipX(pose.facingLeft);
  } else if (hero.moving) {
    if (dx !== 0 || dy !== 0) pose.direction = direction(dx, dy);
    if (dx !== 0) pose.facingLeft = dx < 0;
    // One small, pixel-snapped footfall per tile. Offset the drawing origin,
    // not position: movement tweens and camera tracking stay untouched.
    if (hero.walkTween) {
      // A diagonal move takes the same time as a cardinal move. Alternate
      // feet by completed tiles, even when input pauses between turns.
      if (pose.walk !== hero.walkTween) {
        pose.walk = hero.walkTween;
        pose.foot *= -1;
      }
      pose.distance = 16 * hero.walkTween.totalProgress;
    } else {
      pose.distance += Math.hypot(dx, dy);
    }
    lift = Math.round(Math.abs(Math.sin((pose.distance / 16) * Math.PI)) * 2);
    if (hero.walkTween) stride = pose.foot * lift;
    pose.idleSince = now;
    sprite.setFlipX(pose.facingLeft);
  } else if (hero.tweens > 0 || dx !== 0 || dy !== 0) {
    // Attack lunges and teleports are not walking; reset to a neutral pose.
    pose.idleSince = now;
    pose.distance = 0;
    sprite.setFlipX(pose.facingLeft);
  } else {
    pose.distance = 0;
    const idle = (now - pose.idleSince) % 6200;
    // A brief glance away, then back; long holds avoid nervous flickering.
    sprite.setFlipX(idle >= 2600 && idle < 3900 ? !pose.facingLeft : pose.facingLeft);
  }
  hero.direction = pose.direction;
  sprite.setDisplayOrigin(pose.originX, pose.originY + lift);
  return stride;
}
