// Floating combat text: a number that pops above an entity and fades away,
// Shattered-Pixel-Dungeon style ("-1" on damage, "+N" on healing).
import type Phaser from "phaser";
import type { Entity } from "./entity";
import { announceHit, isEnemyVisible } from './combatFeedback.ts';

export function showFireAbsorption(entity: Entity, healed: number): void {
  if (healed > 0) spawnEntityFloatingText(entity, `+${healed}`, '#6aff6a');
  announceHit(entity.context, entity, healed > 0
    ? `${entity.name} absorbs the fire and recovers ${healed} HP.`
    : `${entity.name} absorbs the fire.`);
}

export function spawnFloatingText(
  scene: Phaser.Scene,
  wx: number,
  wy: number,
  text: string,
  color = "#ff6a6a"
): void {
  const label = scene.add
    .text(wx, wy, text, {
      fontFamily: '"VT323", monospace',
      fontSize: 20,
      color,
      stroke: "#000000",
      strokeThickness: 2
    })
    .setOrigin(0.5)
    .setDepth(500);

  scene.tweens.add({
    targets: label,
    y: wy - 20,
    alpha: 0,
    duration: 900,
    ease: "Cubic.easeOut",
    onComplete: () => label.destroy()
  });
}

// Convenience wrapper that resolves an entity's tile to world coordinates.
export function spawnEntityFloatingText(
  entity: Entity,
  text: string,
  color?: string
): void {
  const context = entity.context;
  if (!context?.scene || !context?.map) return;
  if (entity.x === undefined || entity.y === undefined) return;
  // Never pop exact damage numbers over a monster the hero cannot see.
  if (!isEnemyVisible(context, entity)) return;

  spawnFloatingText(
    context.scene,
    context.map.tileToWorldX(entity.x)! + 8,
    context.map.tileToWorldY(entity.y)! + 2,
    text,
    color
  );
}
