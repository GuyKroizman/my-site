import type Phaser from 'phaser';

/** Render a palette grid at double density. At each corner follow matching
 * neighbours around diagonal edges, then light the exposed material rims. */
export function paintMonster(
  g: Phaser.GameObjects.Graphics, rows: readonly string[], palette: Record<string, number>,
  offsetX = 0, offsetY = 0
): void {
  const at = (x: number, y: number) => rows[y]?.[x] ?? '.';
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const centre = at(x, y);
      for (const dy of [-1, 1]) {
        for (const dx of [-1, 1]) {
          const side = at(x + dx, y), end = at(x, y + dy);
          const corner = side === end && side !== at(x - dx, y) && end !== at(x, y - dy);
          const material = corner ? side : centre;
          const color = palette[material];
          if (color === undefined) continue;
          const light = (side !== material ? -dx * 10 : 0) + (end !== material ? -dy * 18 : 0);
          const channel = (shift: number) => Math.max(0, Math.min(255, ((color >> shift) & 255) + light));
          g.fillStyle((channel(16) << 16) | (channel(8) << 8) | channel(0), 1);
          g.fillRect((offsetX + x) * 2 + (dx > 0 ? 1 : 0), (offsetY + y) * 2 + (dy > 0 ? 1 : 0), 1, 1);
        }
      }
    }
  }
}
