/** Texture keys shared by the ground tilemap and raised wall faces. */
export function dungeonThemeName(floor: number): string {
  // Shared boundaries belong to the new region: 5, 10, 15, and 20.
  let theme = 'stone';
  if (floor >= 20 && floor <= 25) theme = 'volcanic';
  else if (floor >= 15 && floor < 20) theme = 'crystal';
  else if (floor >= 10 && floor < 15) theme = 'sandstone';
  else if (floor >= 5 && floor < 10) theme = 'crypt';
  return theme;
}

/** Tile index of the wall face inside a theme sheet. Sheets have square frames with 1px spacing: floor at 0, wall face at 1. The
 * same grid feeds the spritesheet frames, so the frame index matches the
 * tilemap index and one image per theme serves both the tilemap layer and the
 * raised wall sprites. */
export const THEME_TILE_SIZE = 32;

export function floorVariantFrame(x: number, y: number): number {
  // Stable across revisits without consuming gameplay randomness.
  const hash = Math.imul(x + 31, 73856093) ^ Math.imul(y + 17, 19349663);
  const variant = (hash >>> 8) % 10;
  return variant < 3 ? variant + 2 : 0;
}

export const WALL_TILE = 1;

export function dungeonTheme(floor: number): { tiles: string; wallFrame: number } {
  return { tiles: `${dungeonThemeName(floor)}-tiles`, wallFrame: WALL_TILE };
}

/** Door artwork per region: amber oak on floors 1-4, copper-clad iron on
 * 5-9, teal stone on 10-14, golden crystal on 15-19, frost-blue basalt on
 * 20-25. Each palette contrasts with its region's walls; all floors within
 * a region share the same artwork, including the incoming boundary floor. */
export type DoorStyle = 'wood' | 'iron' | 'stone-slab' | 'crystal' | 'basalt';

export function doorStyleName(floor: number): DoorStyle {
  switch (dungeonThemeName(floor)) {
    case 'crypt': return 'iron';
    case 'sandstone': return 'stone-slab';
    case 'crystal': return 'crystal';
    case 'volcanic': return 'basalt';
    default: return 'wood';
  }
}

/** Texture keys for one door style. The oak doors keep the original
 * unqualified names so existing saves and art assumptions stay valid. */
export function doorTextureKeys(style: DoorStyle): {
  front: string;
  side: string;
  threshold: string;
  thresholdSide: string;
} {
  const suffix = style === 'wood' ? '' : `-${style}`;
  return {
    front: `door-front${suffix}`,
    side: `door-side${suffix}`,
    threshold: `door-threshold${suffix}`,
    thresholdSide: `door-threshold-side${suffix}`
  };
}
