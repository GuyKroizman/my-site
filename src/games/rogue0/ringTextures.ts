// Runtime-generated ring textures.
//
// Every ring kind gets its own gem colour, and the ring-to-colour mapping is
// shuffled per run exactly like potion colours. The band stays gold so rings
// read as rings; only the gem changes. Keys are "ring-0" … "ring-7" and are
// assigned by entity.ts (RING_APPEARANCES), which must list the same count.
import type Phaser from "phaser";

export const RING_GEM_COLORS = [
  0xe04a3a, // red
  0x35c75f, // green
  0x3d8bff, // blue
  0xf0eee0, // pearl
  0x9b59ff, // purple
  0x28d9da, // cyan
  0xff8c32, // orange
  0xf276bb  // pink
] as const;

export function generateRingTextures(scene: Phaser.Scene): void {
  RING_GEM_COLORS.forEach((color, i) => {
    const key = `ring-${i}`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const g = scene.make.graphics(undefined, false);
    drawRing(g, color);
    g.generateTexture(key, 32, 32);
    g.destroy();
  });
}

// A cut stone with a broad face in the exact appearance colour. The same
// geometry and reflections apply to every shuffled or unidentified hue.
export function drawGem(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number): void {
  for (let dy = -5; dy <= 5; dy++) {
    const w = Math.min(5, 7 - Math.abs(dy));
    g.fillStyle(0x281b2d, 1);
    g.fillRect(x - w, y + dy, w * 2 + 1, 1);
    if (Math.abs(dy) === 5) continue;
    g.fillStyle(color, 1);
    g.fillRect(x - w + 1, y + dy, w * 2 - 1, 1);
    g.fillStyle(0xffffff, 0.38);
    g.fillRect(x - w + 1, y + dy, dy < -2 ? w * 2 - 2 : 1, 1);
    g.fillStyle(0x240e38, 0.4);
    g.fillRect(x + w - 2, y + dy, 2, 1);
    if (dy > 2) g.fillRect(x - w + 1, y + dy, w * 2 - 3, 1);
  }
  g.fillStyle(0xffffff, 1);
  g.fillRect(x - 2, y - 2, 2, 2);
  g.fillRect(x, y - 3, 1, 1);
}

export function drawRing(g: Phaser.GameObjects.Graphics, gem: number): void {
  // Leave the centre transparent so the floor shows through the band.
  for (let y = -11; y <= 11; y++) {
    for (let x = -12; x <= 12; x++) {
      const radius = Math.hypot(x, y * 1.08);
      if (radius > 12.3 || radius < 6.8) continue;
      const shine = x + y * 0.45;
      const color = radius > 11.5 || radius < 7.5 ? 0x372031
        : radius < 8.7 ? (y < 0 ? 0xffdb77 : 0x995020)
        : shine < -8 || (shine > 3 && shine < 6) ? 0xffeb99
        : shine > 9 ? 0xb26221 : 0xf3ae31;
      g.fillStyle(color, 1);
      g.fillRect(x + 16, y + 19, 1, 1);
    }
  }
  g.fillStyle(0x7e3b1b, 1);
  g.fillRect(8, 7, 17, 5);
  g.fillStyle(0xffd468, 1);
  g.fillRect(8, 7, 17, 2);
  drawGem(g, 16, 7, gem);
  for (const x of [11, 20]) {
    g.fillStyle(0xffdb70, 1);
    g.fillRect(x, 3, 2, 2);
    g.fillRect(x, 10, 2, 2);
  }
}
