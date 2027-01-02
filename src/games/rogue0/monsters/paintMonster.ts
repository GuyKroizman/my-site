import { paintRelief } from '../pixelRelief.ts';
import type Phaser from 'phaser';

/** Render a palette grid at double density. At each corner follow matching
 * neighbours around diagonal edges, then light the exposed material rims. */
export function paintMonster(
  g: Phaser.GameObjects.Graphics, rows: readonly string[], palette: Record<string, number>,
  offsetX = 0, offsetY = 0
): void {
  paintRelief(rows[0].length, rows.length, (x, y) => palette[rows[y][x]] ?? -1, (x, y, color) => {
    g.fillStyle(color, 1);
    g.fillRect(offsetX * 2 + x, offsetY * 2 + y, 1, 1);
  });
}
