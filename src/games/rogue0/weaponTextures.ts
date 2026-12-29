import type Phaser from "phaser";
import { WEAPON_TEXTURES } from "./items/tieredEquipment";

// Hand-placed 16px sprites for tiers 1-2: diagonal swords grow in length and
// blade width. No gradients or subpixel strokes, so edges stay crisp at the
// game's nearest-neighbor zoom. Tiers 3-5 (falchion, greatsword, greataxe) are
// real PNGs in assets/weapons/, loaded by scene0.ts under the same keys.
// . transparent, # outline, e edge, s steel, d bevel/fullers,
// g gold/brass, b dark metal, h leather, l leather wrap, j inset jewel,
// w oak, t shaded oak.
const PALETTE: Record<string, number> = {
  '#': 0x222334, e: 0xf0f5ee, s: 0xa9c4cf, d: 0x5a7b91,
  g: 0xe8bc68, b: 0x866044, h: 0x663e39, l: 0xb37654, j: 0x8ee5de,
  w: 0xcf8d50, t: 0x864826
};

const ART = [
  // Tier 1: plain dagger with a straight wooden handle and no guard.
  [
    '................',
    '...........###..',
    '..........#es#..',
    '.........#es#...',
    '........#esd#...',
    '.......#esd#....',
    '.......#sd#.....',
    '......#sd#......',
    '.....#wt#.......',
    '....#wt#........',
    '...#wt#.........',
    '..#th#..........',
    '...##...........',
    '................',
    '................',
    '................'
  ],
  // Tier 2: compact steel shortsword, brass crossguard, leather grip.
  [
    '................',
    '................',
    '................',
    '...........###..',
    '..........#es#..',
    '.........#esd#..',
    '........#esd#...',
    '.......#esd#....',
    '....##.#sd#.....',
    '....#gb#d#......',
    '.....#gg#.......',
    '....#lhbg#......',
    '...#lh#.##......',
    '..#gb#..........',
    '..###...........',
    '................'
  ],
] as const;

/** Transparent pixels are -1; all other values are opaque RGB. */
export function weaponPixels(tier: number): number[] {
  const rows = ART[tier - 1];
  if (!rows) throw new RangeError(`No dedicated weapon artwork for tier ${tier}`);
  return rows.flatMap(row => [...row].map(pixel => pixel === '.' ? -1 : PALETTE[pixel]));
}

function paint(scene: Phaser.Scene, key: string, pixels: number[], size = 16): void {
  if (scene.textures.exists(key)) return;
  const graphics = scene.make.graphics(undefined, false);
  pixels.forEach((color, index) => {
    if (color === -1) return;
    graphics.fillStyle(color, 1);
    graphics.fillRect(index % 16, Math.floor(index / 16), 1, 1);
  });
  graphics.generateTexture(key, size, 16);
  graphics.destroy();
}

export function generateWeaponTextures(scene: Phaser.Scene): void {
  // Tiers 1-2 only: tiers 3-5 (weapon-falchion, weapon-greatsword,
  // weapon-greataxe) are loaded from falchion.png / greatsword.png / greataxe.png.
  for (let tier = 1; tier <= 2; tier++) {
    paint(scene, WEAPON_TEXTURES[tier - 1]!, weaponPixels(tier));
  }
}
