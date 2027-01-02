// Runtime-generated potion flask textures.
//
// The Kenney tilesheet only has a green potion flask (and a heart that reads
// as an apple), so we draw crisp, colored flasks ourselves and store them as
// named single-frame textures. Potion items point at these via `textureKey`.
import type Phaser from "phaser";
import { drawGem, drawRing } from './ringTextures.ts';
import { doorTextureKeys, type DoorStyle } from "./dungeonTheme.ts";

export const POTION_COLORS = {
  red: 0xe04a3a,
  green: 0x35c75f,
  blue: 0x3d8bff,
  gold: 0xf0b429,
  purple: 0x9b59ff
} as const;

export function generatePotionTextures(scene: Phaser.Scene): void {
  // Enough distinct colors for every potion name, including legacy potions.
  // Entity assigns these randomly without replacement for each run.
  const colors = [
    POTION_COLORS.red, POTION_COLORS.green, POTION_COLORS.blue,
    POTION_COLORS.gold, POTION_COLORS.purple, 0x28d9da,
    0xff8c32, 0xf276bb, 0xb7e342, 0xf0eee0, 0x82502e, 0x686878
  ];

  colors.forEach((color, i) => {
    const key = `potion-${i}`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const g = scene.make.graphics(undefined, false);
    drawFlask(g, color);
    g.generateTexture(key, 32, 32);
    g.destroy();
  });
}

// Generic "unidentified" icons — one per item category, so the inventory can
// tell a potion from a scroll (etc.) without revealing what it actually is.
export function generateUnknownItemTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists("unknown-potion")) {
    const g = scene.make.graphics(undefined, false);
    drawFlask(g, 0x9a9a9a);
    g.generateTexture("unknown-potion", 32, 32);
    g.destroy();
  }
  if (!scene.textures.exists("unknown-scroll")) {
    const g = scene.make.graphics(undefined, false);
    g.fillStyle(0xd8d0c0, 1);
    g.fillRect(3, 3, 10, 10);
    g.fillStyle(0x8a8274, 1);
    g.fillRect(3, 3, 10, 2);
    g.fillRect(3, 11, 10, 2);
    g.generateTexture("unknown-scroll", 16, 16);
    g.destroy();
  }
  // Keep the same wand silhouette before and after identification.
  const wandColors: Record<string, number> = {
    "unknown-wand": 0x9a9a9a,
    "wand-fire": 0xff793f,
    "wand-ice": 0x80dfff,
    "wand-shock": 0xffe36b,
    "wand-magic": 0xdac8ff
  };
  for (const [key, color] of Object.entries(wandColors)) {
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics(undefined, false);
    drawWand(g, color);
    g.generateTexture(key, 32, 32);
    g.destroy();
  }
  if (!scene.textures.exists("unknown-ring")) {
    const g = scene.make.graphics(undefined, false);
    drawRing(g, 0x9a9a9a);
    g.generateTexture("unknown-ring", 32, 32);
    g.destroy();
  }
  if (!scene.textures.exists("unknown-artifact")) {
    const g = scene.make.graphics(undefined, false);
    g.fillStyle(0x8b6fae, 1);
    g.fillTriangle(8, 1, 15, 8, 8, 15);
    g.fillTriangle(8, 1, 1, 8, 8, 15);
    g.generateTexture("unknown-artifact", 16, 16);
    g.destroy();
  }
  if (!scene.textures.exists("unknown-item")) {
    const g = scene.make.graphics(undefined, false);
    g.fillStyle(0x6a6a6a, 1);
    g.fillRect(5, 3, 6, 10);
    g.generateTexture("unknown-item", 16, 16);
    g.destroy();
  }
}

// Doors keep their regional silhouettes, but use contrasting colors rather
// than copying the walls: amber / copper / teal / gold / icy cyan. Panels are
// 42px tall (21 world units including a 5-unit rise); open doors leave
// a matching doorstep. All five sets are generated once and cached.
export function generateDoorThresholdTexture(scene: Phaser.Scene): void {
  for (const style of DOOR_STYLES) {
    const keys = doorTextureKeys(style);
    // Front face (north–south passage) and narrow side panel (east–west
    // passage). The side art is drawn narrow rather than rotated, which would
    // put the handle and planks sideways.
    generateCachedTexture(scene, keys.front, 32, 42, g => drawDoorPanel(g, style, false));
    generateCachedTexture(scene, keys.side, 32, 42, g => drawDoorPanel(g, style, true));
    generateCachedTexture(scene, keys.threshold, 32, 32, g => drawDoorThreshold(g, style, false));
    generateCachedTexture(scene, keys.thresholdSide, 32, 32, g => drawDoorThreshold(g, style, true));
  }
}

const DOOR_STYLES: DoorStyle[] = ['wood', 'iron', 'stone-slab', 'crystal', 'basalt'];

// One palette feeds front panels, side panels and open thresholds so the
// doorway stays recognizable in either orientation/state. Dark outlines keep
// the bright faces readable even against the lightest wall highlights.
const DOOR_PALETTES = {
  wood: {
    frame: 0x382517, panel: 0xc18335, highlight: 0xefb95b, seam: 0x795022,
    band: 0x634326, glint: 0xffe2a0, handle: 0xffe2a0, accent: 0xefb95b,
    facet: 0xffd485, crack: 0xefb95b
  },
  iron: {
    frame: 0x40241c, panel: 0xc8794d, highlight: 0xefa673, seam: 0x81462f,
    band: 0xe9a16b, glint: 0xffdfac, handle: 0xffdfac, accent: 0xefa673,
    facet: 0xffdfac, crack: 0xefa673
  },
  'stone-slab': {
    frame: 0x123b3c, panel: 0x389f9f, highlight: 0x7ee0ce, seam: 0x216463,
    band: 0x226b70, glint: 0xc4fff0, handle: 0xc4fff0, accent: 0x62ccbf,
    facet: 0x7ee0ce, crack: 0x7ee0ce
  },
  crystal: {
    frame: 0x44321a, panel: 0xd5ad45, highlight: 0xf5d778, seam: 0x8b682c,
    band: 0x8b682c, glint: 0xfff4c5, handle: 0xfff4c5, accent: 0xf5d778,
    facet: 0xffe9a3, crack: 0xf5d778
  },
  basalt: {
    frame: 0x173743, panel: 0x68b6c9, highlight: 0xa1e2eb, seam: 0x366f84,
    band: 0x3e7e91, glint: 0xe2ffff, handle: 0xe2ffff, accent: 0xa1e2eb,
    facet: 0xa1e2eb, crack: 0xb7f6ff
  }
} satisfies Record<DoorStyle, Record<'frame' | 'panel' | 'highlight' | 'seam' | 'band' | 'glint' | 'handle' | 'accent' | 'facet' | 'crack', number>>;

function generateCachedTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (g: Phaser.GameObjects.Graphics) => void
): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics(undefined, false);
  draw(g);
  g.generateTexture(key, width, height);
  g.destroy();
}

function drawDoorPanel(g: Phaser.GameObjects.Graphics, style: DoorStyle, side: boolean): void {
  const p = DOOR_PALETTES[style];
  const left = side ? 10 : 2, right = 31 - left;
  const width = right - left + 1;
  const rect = (color: number, x: number, y: number, w = 1, h = 1) => {
    g.fillStyle(color, 1);
    g.fillRect(x, y, w, h);
  };

  // A recessed face under a stepped lintel, with light on the left jamb.
  rect(p.frame, left, 2, width, 40);
  rect(p.frame, left + 2, 0, width - 4, 2);
  rect(p.panel, left + 2, 2, width - 4, 38);
  rect(p.highlight, left + 2, 2, width - 4, 2);
  rect(p.glint, left + 3, 2, width - 7);
  rect(p.highlight, left + 1, 4, 1, 35);
  rect(p.seam, right - 1, 4, 1, 36);
  rect(p.seam, left + 2, 39, width - 4);

  if (style === 'wood' || style === 'iron') {
    for (let x = left + 2; x < right - 1; x += 8) {
      rect(p.highlight, x + 1, 5, 2, 33);
      if (x > left + 2) rect(p.seam, x, 4, 1, 35);
      if (style === 'wood') {
        // Short staggered grain marks and a dark knot on each plank.
        const y = 16 + (x * 3) % 9;
        rect(p.seam, x + 5, y, 1, 3);
        rect(p.highlight, x + 4, y + 2, 1, 5);
        rect(p.highlight, x + 5, 6, 1, 2);
      } else {
        rect(p.glint, x + 1, 5, 1, 6);
        rect(p.seam, x + 6, 15, 1, 14);
      }
    }
  } else if (style === 'stone-slab') {
    // Inlaid stepped lozenge carved into the turquoise slab.
    for (let y = 0; y < 17; y++) {
      const radius = Math.round((8 - Math.abs(8 - y)) * (side ? 0.35 : 0.95));
      rect(p.band, 15 - radius, 12 + y, radius * 2 + 2);
      rect(p.highlight, 15 - radius, 12 + y, 2);
      if (radius > 2) rect(p.accent, 17 - radius, 12 + y, radius * 2 - 3);
    }
    rect(p.glint, 15, 17, 2, 7);
  } else if (style === 'crystal') {
    for (let x = left + 2; x < right - 1; x += 8) {
      for (let y = 4; y < 39; y++) {
        const facet = Math.floor((y - 4) / 6);
        rect(p.highlight, x + 1, y, 6 - facet);
        rect(p.facet, x + 6 - facet, y);
      }
      rect(p.glint, x + 2, 6, 1, 4);
    }
  } else {
    // Frost-filled fractures run between the darker basalt ribs.
    for (let x = left + 2; x < right - 1; x += 8) {
      rect(p.highlight, x, 4, 1, 35);
      for (let y = 5; y < 38; y++) {
        const vein = x + 3 + Math.round(Math.sin((y + x) * 0.47) * 2);
        rect(p.crack, vein, y, 2);
        if (y % 7 === 0) rect(p.glint, vein - 1, y, 2);
      }
    }
  }

  for (const y of [9, 30]) {
    rect(p.seam, left + 1, y, width - 2, 5);
    rect(p.band, left + 1, y, width - 2, 4);
    rect(p.highlight, left + 1, y, width - 2);
    for (let x = left + 3; x < right - 1; x += 7) {
      rect(p.frame, x, y + 1, 2, 2);
      rect(p.glint, x, y + 1);
    }
  }
  // A ring pull with a dark centre stays legible even on the narrow edge.
  const x = right - 6;
  rect(p.frame, x - 2, 18, 6, 7);
  rect(p.handle, x, 18, 2, 2);
  rect(p.handle, x - 1, 20, 4, 4);
  rect(p.frame, x, 21, 2, 2);
  rect(p.glint, x - 1, 20, 2);
}

function drawDoorThreshold(g: Phaser.GameObjects.Graphics, style: DoorStyle, side: boolean): void {
  const p = DOOR_PALETTES[style];
  // Rotate only the flat sill. Keep the centre open to signal passage.
  const strip = (color: number, along: number, across: number, length: number, thickness: number) => {
    g.fillStyle(color, 1);
    if (side) g.fillRect(12 + across, along, thickness, length);
    else g.fillRect(along, 22 + across, length, thickness);
  };
  strip(p.seam, 2, 1, 28, 6);
  strip(p.accent, 2, 1, 28, 4);
  strip(p.highlight, 3, 1, 26, 1);
  for (let x = 4; x <= 26; x += 11) {
    strip(p.panel, x, 2, 2, 3);
    strip(p.glint, x, 2, 1, 1);
  }
}

// Layer glass, a curved meniscus and tiny reflected highlights. Keep a wide
// unshaded area of the run's colour legible even on an eight-unit floor drop.
export function drawFlask(g: Phaser.GameObjects.Graphics, liquid: number): void {
  const rect = (color: number, x: number, y: number, w: number, h: number, alpha = 1) => {
    g.fillStyle(color, alpha);
    g.fillRect(x, y, w, h);
  };
  const edge = 0x202035;
  rect(edge, 11, 1, 10, 11);
  rect(0xa36132, 12, 2, 8, 4);
  rect(0xebae68, 12, 2, 7, 1);
  rect(0x703419, 17, 3, 1, 2);
  rect(edge, 9, 5, 14, 4);
  rect(0x8aa8be, 10, 6, 12, 2);
  rect(0xe4fcff, 11, 6, 7, 1);
  rect(0x7792a9, 12, 9, 8, 4);
  rect(0xd4f4ff, 13, 9, 2, 4);
  for (let y = 10; y <= 30; y++) {
    const width = Math.round(Math.sqrt(121 - (y - 20) ** 2));
    rect(edge, 16 - width, y, width * 2, 1);
    if (y === 30) continue;
    rect(0x7896b3, 17 - width, y, width * 2 - 2, 1);
    rect(0xc6e9f6, 17 - width, y, width * 2 - 4, 1);
    if (y < 16 || y > 28) continue;
    rect(liquid, 18 - width, y, width * 2 - 4, 1);
    rect(0x271336, 16 + width - 4, y, 2, 1, 0.36);
    if (y >= 26) rect(0x24123c, 18 - width, y, width * 2 - 4, 1, 0.33);
  }
  rect(0xc6e9f6, 13, 10, 5, 2);
  rect(0xffffff, 9, 16, 13, 1, 0.55);
  rect(0xffffff, 11, 13, 3, 2);
  rect(0xffffff, 9, 15, 2, 5);
  rect(0xffffff, 9, 21, 2, 2, 0.7);
  rect(0xffffff, 19, 19, 2, 2, 0.52);
  rect(0xffffff, 16, 23, 1, 1, 0.78);
  rect(0xffffff, 12, 27, 5, 1, 0.32);
}

function drawWand(g: Phaser.GameObjects.Graphics, color: number): void {
  // Complete each layer before starting the next, so overlapping pixels
  // along the diagonal never erase the grain.
  for (const [color, offset, width] of [[0x221528, -2, 5], [0x945538, -1, 3], [0xe6a35e, -1, 1]]) {
    g.fillStyle(color, 1);
    for (let x = 3; x <= 23; x++) g.fillRect(x + offset, 31 - x + offset, width, width);
  }
  // Brass wraps, heel cap and forked setting.
  for (const x of [4, 8, 11, 18, 20]) {
    for (let d = -2; d <= 2; d++) {
      g.fillStyle(d < 0 ? 0xffeb98 : 0xc67823, 1);
      g.fillRect(x + d, 31 - x + d, 2, 2);
    }
  }
  g.fillStyle(0xf1b549, 1);
  g.fillRect(17, 6, 2, 7);
  g.fillRect(19, 12, 7, 2);
  drawGem(g, 24, 7, color);
}
