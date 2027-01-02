import type { Entity } from './entity';

const poses = new WeakMap<object, { x: number; y: number; origin: number; distance: number }>();

/** Distance-driven footsteps. Attack tweens hold their aim during recoil. */
export function updateGoblinAnimation(entities: Entity[], hero?: Entity): void {
  for (const entity of entities) {
    const sprite = entity.sprite;
    if (entity.textureKey !== 'goblin' || !sprite || entity.healthPoints <= 0) continue;
    let pose = poses.get(sprite);
    if (!pose) {
      pose = { x: sprite.x, y: sprite.y, origin: sprite.displayOriginY, distance: 0 };
      poses.set(sprite, pose);
    }
    const dx = sprite.x - pose.x, dy = sprite.y - pose.y;
    pose.x = sprite.x;
    pose.y = sprite.y;
    let lift = 0;
    if (entity.tweens > 0) {
      pose.distance = 0;
      if (hero?.sprite && hero.sprite.x !== sprite.x) sprite.setFlipX(hero.sprite.x < sprite.x);
    } else if (entity.moving && Math.hypot(dx, dy) < 16) {
      pose.distance += Math.hypot(dx, dy);
      lift = Math.round(Math.abs(Math.sin(pose.distance / 16 * Math.PI)) * 2);
      if (dx) sprite.setFlipX(dx < 0);
    } else {
      pose.distance = 0;
    }
    sprite.setDisplayOrigin(sprite.displayOriginX, pose.origin + lift);
  }
}
