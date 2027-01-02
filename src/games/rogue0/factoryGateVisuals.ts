import { paintRelief } from './pixelRelief.ts';
import type Phaser from 'phaser';
import type { GlyphKind } from './tiles.ts';

// Native-resolution pixel art for the Wand Factory north gate: the portcullis
// itself (one frame per raised step), the two glyph stones and Dwij's statue
// (stone and living frames). Pure pixel functions are shared with tests;
// generating textures is the only Phaser touch. No gameplay state lives here.
export const FACTORY_GATE_TEXTURE = 'factory-gate';
export const FACTORY_GLYPH_TEXTURE = 'factory-glyph';
export const FACTORY_STATUE_TEXTURE = 'factory-statue';
export const FACTORY_GATE_MAX_HEIGHT = 6;

const C = {
  outline: 0x181923, shadow: 0x302b32, iron: 0x41454b, steel: 0x727b7c,
  brass: 0xba8746, gold: 0xe3b969, light: 0xd8dde2,
  stoneDark: 0x4a4d55, stone: 0x7a7d84, stoneLight: 0xa9adb5,
  fire: 0xf4742c, hot: 0xffcd64, teal: 0x53c2b8,
  robe: 0x4c3a78, robeLight: 0x6d55a3, hat: 0x3a2d5e, skin: 0xe8b88a,
  wood: 0x805034, woodLight: 0xb78049
};

function blank(width = 16, height = 16): number[][] {
  return Array.from({ length: height }, () => Array<number>(width).fill(-1));
}

function rect(pixels: number[][], x: number, y: number, w: number, h: number, color: number): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (pixels[yy]?.[xx] !== undefined) pixels[yy][xx] = color;
    }
  }
}

/**
 * One portcullis panel at a given raised height (0 = shut, 6 = locked open).
 * The frame is 16x64 sprite pixels anchored on the gate tile's floor: four
 * tiles of headroom so the whole 36px-tall panel (over two tiles) is always
 * fully visible, brightly lit pale steel against the dark housing top. Each
 * step raises the panel four pixels (a quarter tile); even locked open the
 * entire panel still shows, raised clear above the passage.
 */
export function factoryGatePixels(height: number): number[][] {
  const raised = Math.max(0, Math.min(FACTORY_GATE_MAX_HEIGHT, Math.floor(height)));
  const pixels = blank(16, 64);
  const paleSteel = 0xaebbc4;
  // Lit housing the panel rises in front of, always fully drawn behind it.
  rect(pixels, 0, 0, 16, 8, C.outline);
  rect(pixels, 0, 0, 16, 6, C.iron);
  rect(pixels, 0, 6, 16, 1, C.gold);
  for (const x of [1, 8, 14]) rect(pixels, x, 2, 1, 1, C.gold);
  const bottom = 63 - raised * 4;
  const top = bottom - 35;
  // Chains from the housing down to the panel's top edge.
  for (const x of [4, 9]) for (let y = 8; y < top; y += 2) {
    rect(pixels, x, y, 1, 1, C.brass);
    rect(pixels, x, y, 1, 1, C.gold);
  }
  // Vertical bars: dark edges, bright lit faces, white-hot highlight edge.
  for (const x of [1, 6, 11]) {
    rect(pixels, x, top, 2, bottom - top, C.outline);
    rect(pixels, x + 1, top, 1, bottom - top, paleSteel);
    rect(pixels, x - 1 < 0 ? x : x - 1, top, 1, bottom - top, C.light);
  }
  // Horizontal bands across the bars, top, middle and foot.
  for (const bandY of [top, top + 12, top + 24, bottom - 3]) {
    rect(pixels, 0, bandY, 16, 2, C.outline);
    rect(pixels, 0, bandY, 16, 1, paleSteel);
  }
  // Spiked foot along the bottom edge.
  rect(pixels, 0, bottom - 1, 16, 1, C.outline);
  for (const x of [1, 6, 11]) {
    rect(pixels, x, bottom, 2, 1, C.light);
  }
  // Rivets catching the light on each band.
  for (const bandY of [top, top + 12, top + 24]) {
    for (const x of [2, 8, 13]) rect(pixels, x, bandY, 1, 1, C.gold);
  }
  return pixels;
}

/** A glyph standing stone. The gate glyph burns orange; the statue glyph glows teal. */
export function factoryGlyphPixels(kind: GlyphKind, glow = false): number[][] {
  const pixels = blank();
  rect(pixels, 2, 13, 12, 2, C.outline);
  rect(pixels, 3, 12, 10, 2, C.stoneDark);
  rect(pixels, 4, 4, 8, 9, C.outline);
  rect(pixels, 5, 5, 6, 7, C.stone);
  rect(pixels, 5, 5, 1, 7, C.stoneLight);
  rect(pixels, 6, 3, 4, 1, C.stoneDark);
  rect(pixels, 10, 6, 1, 3, C.stoneDark);
  rect(pixels, 6, 11, 1, 1, C.stoneDark);
  if (kind === 'gate') {
    // A chain-link rune down the middle, brightening as the gate rises.
    rect(pixels, 8, 6, 1, 6, glow ? C.hot : C.fire);
    rect(pixels, 7, 7, 3, 1, glow ? C.light : C.hot);
    rect(pixels, 7, 10, 3, 1, glow ? C.light : C.hot);
  } else {
    // A small flame-shaped rune, lit once Dwij has spoken.
    rect(pixels, 8, 6, 1, 2, glow ? C.light : C.teal);
    rect(pixels, 7, 8, 3, 2, glow ? C.teal : C.teal);
    rect(pixels, 8, 10, 1, 2, glow ? C.light : C.hot);
  }
  return pixels;
}

/** Dwij: robed wizard with staff. Stone-grey while petrified, living colours when awake. */
export function factoryStatuePixels(awakened: boolean, breath = false): number[][] {
  const pixels = blank();
  const main = awakened ? C.robe : C.stone;
  const light = awakened ? C.robeLight : C.stoneLight;
  const dark = awakened ? C.hat : C.stoneDark;
  const face = awakened ? C.skin : C.stoneLight;
  // Pointed hat and wide brim.
  rect(pixels, 7, 0, 2, 1, dark);
  rect(pixels, 5, 1, 6, 2, C.outline);
  rect(pixels, 6, 1, 4, 1, dark);
  rect(pixels, 3, 3, 10, 2, C.outline);
  rect(pixels, 4, 3, 8, 1, dark);
  // Face in shadow under the brim.
  rect(pixels, 6, 5, 4, 3, C.outline);
  rect(pixels, 7, 5, 2, 2, face);
  if (awakened) rect(pixels, 7, 7, 2, 1, C.skin);
  // Robed body, widening toward the hem.
  rect(pixels, 4, 8, 8, 3, C.outline);
  rect(pixels, 5, 8, 6, 3, main);
  rect(pixels, 3, 11, 10, 3, C.outline);
  rect(pixels, 4, 11, 8, 3, main);
  rect(pixels, 5, 11, 1, 3, light);
  rect(pixels, 3, 14, 10, 2, C.outline);
  rect(pixels, 4, 14, 8, 1, main);
  // Sleeves and a belt.
  rect(pixels, 3, 9, 2, 3, dark);
  rect(pixels, 11, 9, 2, 3, dark);
  rect(pixels, 5, 12, 6, 1, awakened ? C.gold : C.stoneDark);
  if (awakened && breath) rect(pixels, 5, 8, 6, 1, C.light);
  // Staff with a glowing orb, held to the right.
  rect(pixels, 13, 4, 1, 12, C.wood);
  rect(pixels, 13, 4, 1, 12, C.woodLight);
  rect(pixels, 12, 1, 3, 3, C.outline);
  rect(pixels, 13, 2, 1, 1, awakened ? C.hot : C.stoneLight);
  if (!awakened) {
    // Weathering cracks across the stone.
    rect(pixels, 6, 9, 1, 3, C.stoneDark);
    rect(pixels, 7, 11, 2, 1, C.stoneDark);
    rect(pixels, 9, 13, 1, 2, C.stoneDark);
  }
  return pixels;
}

export function generateFactoryGateTextures(scene: Phaser.Scene): void {
  const atlas = (key: string, frames: number[][][]) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics(undefined, false);
    const frameHeight = frames[0].length * 2;
    frames.forEach((pixels, frame) => {
      paintRelief(16, pixels.length, (x, y) => pixels[y][x], (x, y, color) => {
        g.fillStyle(color, 1);
        g.fillRect(frame * 32 + x, y, 1, 1);
      });
    });
    g.generateTexture(key, 32 * frames.length, frameHeight);
    g.destroy();
    const texture = scene.textures.get(key);
    for (let frame = 0; frame < frames.length; frame++) {
      texture.add(`${frame}`, 0, frame * 32, 0, 32, frameHeight);
    }
  };
  atlas(FACTORY_GATE_TEXTURE, Array.from({ length: FACTORY_GATE_MAX_HEIGHT + 1 }, (_, h) => factoryGatePixels(h)));
  // Glyph atlas: frames 0-6 are the gate glyph dim at each gate height,
  // frames 7-13 the same heights lit (the idle pulse alternates between
  // them); frame 14 is the statue glyph dim, frame 15 lit once Dwij has spoken.
  atlas(FACTORY_GLYPH_TEXTURE, [
    ...Array.from({ length: FACTORY_GATE_MAX_HEIGHT + 1 }, () => factoryGlyphPixels('gate', false)),
    ...Array.from({ length: FACTORY_GATE_MAX_HEIGHT + 1 }, () => factoryGlyphPixels('gate', true)),
    factoryGlyphPixels('statue', false),
    factoryGlyphPixels('statue', true)
  ]);
  atlas(FACTORY_STATUE_TEXTURE, [
    factoryStatuePixels(false),
    factoryStatuePixels(true, false),
    factoryStatuePixels(true, true)
  ]);
}
