import type Phaser from "phaser";
import { WEAPON_TEXTURES } from "./items/tieredEquipment";

// Hand-placed 16px sprites for tiers 1-4: diagonal swords grow in length and
// blade width. No gradients or subpixel strokes, so edges stay crisp at the
// game's nearest-neighbor zoom. Tier 5 (the greataxe) is a real PNG loaded by
// scene0.ts as public/rogue0/items/greataxe.png under the same texture key.
// . transparent, # outline, e edge, s steel, d bevel/fullers,
// g gold/brass, b dark metal, h leather, l leather wrap, j inset jewel.
const PALETTE: Record<string, number> = {
  '#': 0x222334, e: 0xf0f5ee, s: 0xa9c4cf, d: 0x5a7b91,
  g: 0xe8bc68, b: 0x866044, h: 0x663e39, l: 0xb37654, j: 0x8ee5de
};

const ART = [
  // Tier 1: plain dagger.
  [
    '................',
    '...........###..',
    '..........#es#..',
    '.........#es#...',
    '........#esd#...',
    '.......#esd#....',
    '....##.#sd#.....',
    '....#gb#d#......',
    '.....#gg#.......',
    '....#lhbg#......',
    '...#lh#.##......',
    '..##h#..........',
    '....#...........',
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
  // Tier 3: broad diamond-ground blade with a dark fuller and bronze hilt.
  [
    '................',
    '...........###..',
    '..........#es#..',
    '.........#esd#..',
    '........#esdd#..',
    '.......#esdd#...',
    '......#esdd#....',
    '...##.#sdd#.....',
    '...#gb#dd#......',
    '....#ggd#.......',
    '.....#ggb#......',
    '....#lh#bg#.....',
    '...#lh#.###.....',
    '..#gb#..........',
    '..###...........',
    '................'
  ],
  // Tier 4: long ice-steel greatsword, gilded swept guard and teal inset.
  [
    '............###.',
    '...........#es#.',
    '..........#esd#.',
    '.........#esdd#.',
    '........#esdd#..',
    '.......#esdd#...',
    '..##..#esdd#....',
    '..#g#.#sdd#.....',
    '...#gb#dd#......',
    '....#gjg#.......',
    '....#lhbg#......',
    '...#lh#.#g#.....',
    '..#lh#...##.....',
    '.#gj#...........',
    '.###............',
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
  // Tiers 1-4 only: tier 5 (weapon-greataxe) is loaded from greataxe.png.
  for (let tier = 1; tier <= 4; tier++) {
    paint(scene, WEAPON_TEXTURES[tier - 1]!, weaponPixels(tier));
  }
}
