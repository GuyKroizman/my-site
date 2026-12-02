import type Phaser from 'phaser';

// Hero character-modal stat icons.
//
// Replaces the old text labels (Str / Lv / Xp / Hp / Food / Gold) with small
// drawn pixel icons, in the same style as the status-effect icons. Every icon
// is authored on a 12x12 grid and rendered as 2x2 blocks into a 24x24 frame,
// so art is crisp at 1:1. Pure visuals: no gameplay reads, no Math.random.
//
// A popup (see ui.ts stat popup) explains what each icon means.

export const STAT_ICON_TEXTURE = 'stat-icons';

/** One frame per hero stat, in frame order. */
export const STAT_ICON_IDS = ['strength', 'level', 'xp', 'hp', 'food', 'gold'] as const;
export type StatIconId = typeof STAT_ICON_IDS[number];

export const STAT_ICON_SIZE = 24;
const GRID = 12;
const BLOCK = 2;

export type StatIconPalette = {
  /** Main ink ('#'). */
  ink: number;
  /** Highlight ('+'). */
  light: number;
  /** Shade ('-'). */
  dark: number;
};

export const STAT_ICON_PALETTES: Record<StatIconId, StatIconPalette> = {
  // orange-red dumbbell
  strength: { ink: 0xd06a4a, light: 0xffb08a, dark: 0x8a3420 },
  // gold star
  level: { ink: 0xf0d84a, light: 0xfff6b0, dark: 0x8a7410 },
  // blue four-point sparkle
  xp: { ink: 0x62c8ff, light: 0xd6f2ff, dark: 0x1f5f9c },
  // red heart
  hp: { ink: 0xd8353f, light: 0xff9aa0, dark: 0x7d1420 },
  // green apple
  food: { ink: 0x57d977, light: 0xd6ffdf, dark: 0x1f7a3a },
  // gold coin
  gold: { ink: 0xf0b429, light: 0xffe9a8, dark: 0x8a5c0a },
};

// '#' main ink, '+' highlight, '-' shade, '.' transparent. Every row is
// exactly twelve characters.
const GLYPHS: Record<StatIconId, readonly string[]> = {
  // Flexed arm: bicep bulging, fist up.
  strength: [
    '....##......',
    '...####.....',
    '...####.....',
    '..######....',
    '..######....',
    '.########...',
    '.########...',
    '.########...',
    '..######....',
    '..##..##....',
    '.##....##...',
    '.##....##...',
  ],
  // Five-point star.
  level: [
    '....#.......',
    '...###......',
    '...###......',
    '.#######....',
    '###########.',
    '.#########..',
    '..#######...',
    '...#####....',
    '..##...##...',
    '.##.....##..',
    '##.......##.',
    '............',
  ],
  // Four-point sparkle.
  xp: [
    '....#.......',
    '....#.......',
    '...###......',
    '...###......',
    '.##.#.##....',
    '############',
    '.##.#.##....',
    '...###......',
    '...###......',
    '....#.......',
    '....#.......',
    '............',
  ],
  // Heart.
  hp: [
    '..##...##...',
    '.####.####..',
    '###########.',
    '###########.',
    '.#########..',
    '..#######...',
    '...#####....',
    '....###.....',
    '.....#......',
    '............',
    '............',
    '............',
  ],
  // Apple.
  food: [
    '.....#......',
    '....##......',
    '...####.....',
    '..######....',
    '.########...',
    '.########...',
    '.########...',
    '..######....',
    '...####.....',
    '............',
    '............',
    '............',
  ],
  // Coin.
  gold: [
    '....####....',
    '..##....##..',
    '.##......##.',
    '##........##',
    '##........##',
    '##........##',
    '##........##',
    '.##......##.',
    '..##....##..',
    '....####....',
    '............',
    '............',
  ],
};

// Lighten shade marks are not needed for these solid glyphs, but keep the
// three-tone contract with the status icons.
function colorFor(symbol: string, palette: StatIconPalette): number | undefined {
  if (symbol === '#') return palette.ink;
  if (symbol === '+') return palette.light;
  if (symbol === '-') return palette.dark;
  return undefined;
}

function put(pixels: number[], x: number, y: number, color: number): void {
  if (x < 0 || y < 0 || x >= STAT_ICON_SIZE || y >= STAT_ICON_SIZE) return;
  pixels[y * STAT_ICON_SIZE + x] = color;
}

/** Frame index for a stat id. */
export function statIconFrame(id: StatIconId): number {
  return STAT_ICON_IDS.indexOf(id);
}

/** Pure pixels for one icon: 24x24, -1 for transparent. */
export function statIconPixels(id: StatIconId): number[] {
  const pixels = new Array<number>(STAT_ICON_SIZE * STAT_ICON_SIZE).fill(-1);
  const glyph = GLYPHS[id];
  const palette = STAT_ICON_PALETTES[id];
  for (let row = 0; row < GRID; row++) {
    const line = glyph[row] ?? '';
    for (let col = 0; col < GRID; col++) {
      const color = colorFor(line[col] ?? '.', palette);
      if (color === undefined) continue;
      for (let by = 0; by < BLOCK; by++) {
        for (let bx = 0; bx < BLOCK; bx++) {
          put(pixels, col * BLOCK + bx, row * BLOCK + by, color);
        }
      }
    }
  }
  return pixels;
}

/** Builds the one stat-icon sheet the hero modal slices by frame. */
export function generateStatIconTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(STAT_ICON_TEXTURE)) return;
  const texture = scene.textures.createCanvas(
    STAT_ICON_TEXTURE,
    STAT_ICON_SIZE,
    STAT_ICON_SIZE * STAT_ICON_IDS.length
  );
  if (!texture) return;
  const context = texture.getContext();
  for (let frame = 0; frame < STAT_ICON_IDS.length; frame++) {
    const pixels = statIconPixels(STAT_ICON_IDS[frame]!);
    const image = context.createImageData(STAT_ICON_SIZE, STAT_ICON_SIZE);
    pixels.forEach((color, i) => {
      image.data[i * 4] = color < 0 ? 0 : color >> 16;
      image.data[i * 4 + 1] = color < 0 ? 0 : (color >> 8) & 255;
      image.data[i * 4 + 2] = color < 0 ? 0 : color & 255;
      image.data[i * 4 + 3] = color < 0 ? 0 : 255;
    });
    const y = frame * STAT_ICON_SIZE;
    context.putImageData(image, 0, y);
    texture.add(frame, 0, 0, y, STAT_ICON_SIZE, STAT_ICON_SIZE);
  }
  texture.refresh();
}

/** Short name shown in the popup title. */
export const STAT_LABELS: Record<StatIconId, string> = {
  strength: 'Strength',
  level: 'Level',
  xp: 'Experience',
  hp: 'Health',
  food: 'Food',
  gold: 'Gold',
};

/** One-line explanation shown in the popup. */
export const STAT_EXPLANATIONS: Record<StatIconId, string> = {
  strength:
    'Strength (Str). Meets armor and weapon strength requirements. Each missing ' +
    'point slows weapons and movement and weakens accuracy and evasion.',
  level:
    'Level (Lv). Rising in level grants +5 max HP, +1 attack, and one talent ' +
    'point per level from level 2.',
  xp:
    'Experience (Xp). Current XP toward the next level; the number after the ' +
    'slash is what is needed to level up.',
  hp:
    'Health (Hp). Current HP out of maximum HP. At 0 you die; Fed heroes ' +
    'naturally regenerate health over time.',
  food:
    'Food. Hunger out of maximum. Fed (30–100) regenerates HP, Hungry (above ' +
    '0, below 30) stops natural healing, Starving (0) drains HP. Eat rations.',
  gold:
    'Gold. Currency earned from loot and used to buy from shops.',
};
