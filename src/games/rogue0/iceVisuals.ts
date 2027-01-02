import type Phaser from 'phaser';

export const ICE_TEXTURE = 'ice-surface';
export const ICE_VARIANTS = 8;
// One atlas block per melt stage: 0 is solid ice, 1-4 are the four melt
// turns (see iceMelt.ts), when water eats in from the exposed edges.
export const ICE_MELT_STAGE_COUNT = 5;
const SIZE = 32;
const MELT_WATER = [0x174453, 0x1b5260, 0x246573, 0x327b85];

/** Clockwise exposed edges: north, east, south, west. Water is not ice. */
export function iceShoreMask(x: number, y: number, isIce: (x: number, y: number) => boolean): number {
  return (isIce(x, y - 1) ? 0 : 1) | (isIce(x + 1, y) ? 0 : 2) |
    (isIce(x, y + 1) ? 0 : 4) | (isIce(x - 1, y) ? 0 : 8);
}

export function iceFrame(mask: number, x: number, y: number, meltStage = 0): number {
  // Stable even at negative coordinates; no gameplay RNG or animation of cracks.
  let hash = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  const variant = (hash ^ (hash >>> 16)) >>> 0;
  const stage = Math.max(0, Math.min(ICE_MELT_STAGE_COUNT - 1, Math.floor(meltStage) || 0));
  return stage * 16 * ICE_VARIANTS + (mask & 15) * ICE_VARIANTS + variant % ICE_VARIANTS;
}

/** Opaque blue glass with submerged facets, fine fractures and a frosted lip. */
export function icePixels(mask: number, variant: number, meltStage = 0): number[] {
  const pixels: number[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // Broad diagonal planes, rather than water's noisy moving ripple bands.
      const plane = (x + y * 2 + variant * 10) % 58;
      let color = plane < 10 ? 0x6a9eaf : plane < 28 ? 0x6094a8 : 0x578b9f;
      if ((x * 13 + y * 7 + variant * 11) % 53 === 0) color = 0x80b2bf;
      const distance = Math.min(mask & 1 ? y : 99, mask & 2 ? 31 - x : 99,
        mask & 4 ? 31 - y : 99, mask & 8 ? x : 99);
      if (distance === 0) {
        // Top/left catches light; bottom/right shows the darker thickness.
        color = ((mask & 1) && y === 0) || ((mask & 8) && x === 0) ? 0xb5dce0 : 0x365e79;
      } else if (distance === 1) color = 0x91bfcb;
      else if (distance === 2 && (x + y * 3) % 5 < 2) color = 0x80b2bf;
      const corner = ((mask & 9) === 9 && x + y < 6) ||
        ((mask & 3) === 3 && 31 - x + y < 6) ||
        ((mask & 6) === 6 && 62 - x - y < 6) ||
        ((mask & 12) === 12 && x + 31 - y < 6);
      pixels.push(corner ? -1 : color);
    }
  }
  // Short, branching hairline fractures stop inside the tile, never making
  // disconnected lines at tile seams. A pale lower lip suggests depth.
  const mirror = (variant & 1) !== 0;
  const put = (x: number, y: number, color: number) => {
    if (mirror) x = 31 - x;
    if (x >= 6 && x <= 25 && y >= 6 && y <= 25) pixels[y * SIZE + x] = color;
  };
  // Some panes are unbroken. Different fracture silhouettes keep a large
  // frozen pool from reading as a repeated stamped icon.
  const cracks = [
    [[3, 5], [6, 7], [8, 11]],
    [[4, 10], [7, 8], [10, 8], [12, 5]],
    [],
    [[5, 3], [6, 6], [4, 9]],
    [[3, 8], [7, 6], [11, 7]],
    [],
    [[8, 4], [7, 7], [10, 10]],
    [[4, 11], [6, 8], [9, 6], [12, 6]],
  ][variant % ICE_VARIANTS];
  for (let segment = 1; segment < cracks.length; segment++) {
    const [ax, ay] = cracks[segment - 1].map(n => n * 2);
    const [bx, by] = cracks[segment].map(n => n * 2);
    const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(ax + (bx - ax) * i / steps);
      const y = Math.round(ay + (by - ay) * i / steps);
      put(x, y + 1, 0x83b2c2);
      put(x, y, 0x477e96);
    }
  }
  // A restrained, fixed specular streak; ice stays still when water freezes.
  const glintX = 8 + (variant * 6) % 12;
  const glintY = 8 + (variant * 10) % 16;
  for (let i = 0; i < 6; i++) put(glintX + i, glintY - Math.floor(i / 2), 0xb5dce0);
  // Melting (stages 1-4): water eats in from exposed edges and coarse
  // blotches, a pale wet fringe runs one step ahead of the melt front, and
  // the remaining ice pales. Scores are stage-independent, so each stage
  // melts a superset of the previous one. Transparent corners stay cut.
  const stage = Math.max(0, Math.min(ICE_MELT_STAGE_COUNT - 1, Math.floor(meltStage) || 0));
  if (stage > 0) {
    const blend = (color: number, target: number, t: number): number => {
      const mix = (from: number, to: number) => Math.round(from + (to - from) * t);
      return (mix(color >> 16 & 255, target >> 16 & 255) << 16) |
        (mix(color >> 8 & 255, target >> 8 & 255) << 8) | mix(color & 255, target & 255);
    };
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const index = y * SIZE + x;
        const color = pixels[index];
        if (color < 0) continue;
        const distance = mask === 0
          ? Math.min(x, SIZE - 1 - x, y, SIZE - 1 - y) + 6
          : Math.min(mask & 1 ? y : 99, mask & 2 ? SIZE - 1 - x : 99,
              mask & 4 ? SIZE - 1 - y : 99, mask & 8 ? x : 99);
        let blotch = Math.imul(Math.floor(x / 8), 374761393) ^
          Math.imul(Math.floor(y / 8), 668265263) ^ Math.imul(variant + 1, 974634211);
        blotch = Math.imul(blotch ^ (blotch >>> 13), 1274126177);
        const score = distance / 2 + ((blotch >>> 0) % 1000) / 1000 * 2.5;
        if (score < stage) {
          const grain = (x * 17 + y * 23 + x * y * 3) % 19;
          pixels[index] = grain < 3 ? MELT_WATER[0] : grain < 10 ? MELT_WATER[1] :
            grain < 16 ? MELT_WATER[2] : MELT_WATER[3];
        } else if (score < stage + 1.5) {
          pixels[index] = blend(color, 0xcfe8ee, 0.45);
        }
      }
    }
    // Untouched ice pales slightly each stage so even a solid interior
    // tile reads thinner before it finally gives way to water.
    if (stage >= 3) {
      for (let i = 0; i < pixels.length; i++) {
        if (pixels[i] >= 0 && !MELT_WATER.includes(pixels[i])) {
          pixels[i] = blend(pixels[i], 0xbfe0ea, stage === 4 ? 0.25 : 0.12);
        }
      }
    }
  }
  return pixels;
}

export function generateIceTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(ICE_TEXTURE)) return;
  // Pack two shoreline masks per row to keep both dimensions below 2048.
  const columns = ICE_VARIANTS * 2;
  const texture = scene.textures.createCanvas(ICE_TEXTURE, SIZE * columns, SIZE * 8 * ICE_MELT_STAGE_COUNT);
  if (!texture) return;
  const context = texture.getContext();
  for (let stage = 0; stage < ICE_MELT_STAGE_COUNT; stage++) {
    for (let mask = 0; mask < 16; mask++) {
      for (let variant = 0; variant < ICE_VARIANTS; variant++) {
        const image = context.createImageData(SIZE, SIZE);
        icePixels(mask, variant, stage).forEach((color, i) => {
          image.data[i * 4] = color >> 16;
          image.data[i * 4 + 1] = (color >> 8) & 255;
          image.data[i * 4 + 2] = color & 255;
          image.data[i * 4 + 3] = color < 0 ? 0 : 255;
        });
        const frame = stage * 16 * ICE_VARIANTS + mask * ICE_VARIANTS + variant;
        const left = (frame % columns) * SIZE, top = Math.floor(frame / columns) * SIZE;
        context.putImageData(image, left, top);
        texture.add(frame, 0, left, top, SIZE, SIZE);
      }
    }
  }
  texture.refresh();
}
