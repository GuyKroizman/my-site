import type Phaser from 'phaser';

// Dedicated treasure-chest art. The floor tilesheet only carries a flat,
// two-colour chest, so chests and the mimics that disguise themselves as one
// share a generated sprite instead: banded wood, iron corner straps and a gold
// clasp read as treasure at 16px.
//
// A dormant mimic uses CHEST_TEXTURE unchanged — the disguise is the whole
// point of the monster. Once provoked it swaps to MIMIC_TEXTURE, the same
// chest silhouette opened into a fanged mouth.
export const CHEST_TEXTURE = 'chest-closed';
export const MIMIC_TEXTURE = 'mimic-revealed';

const SIZE = 32;

// Palette taken from the dungeon tilesheet (stone/iron/gold) with warmer,
// browner wood tones than the tilesheet's salmon, plus one darker-than-outline
// maw colour so the open mouth still separates from the sprite's own dark edge.
export const CHEST_PALETTE: Record<string, number> = {
  o: 0x24161f, // outline
  w: 0x92602f, // wood
  h: 0xb37f4a, // lit wood
  d: 0x533517, // shaded wood / plinth
  i: 0xcfc6b8, // iron band
  j: 0x8c8374, // iron shadow
  g: 0xf4b41b, // gold clasp
  k: 0x96680c, // gold shadow
  l: 0xffe496, // gold glint
  x: 0x0e080c, // open maw
  r: 0xe6482e // tongue
};

// Both forms share the same curved lid, timber joints, straps and feet.
// The music preview and the in-game renderer consume these same grids.
function chestRows(revealed: boolean): string[] {
  const pixels = Array.from({ length: SIZE }, () => Array<string>(SIZE).fill('.'));
  function rect(color: string, x: number, y: number, w = 1, h = 1) {
    for (let row = y; row < y + h; row++) pixels[row].fill(color, x, x + w);
  }

  // Two feet, with a narrow gap under the chest.
  for (const x of [3, 23]) {
    rect('o', x, 28, 6, 4);
    rect('d', x + 1, 30, 4);
  }
  for (let y = 2; y < 30; y++) {
    const inset = y === 2 ? 5 : y === 3 ? 3 : y < 6 ? 2 : 1;
    rect('o', inset, y, SIZE - inset * 2);
    if (y === 2 || y === 29) continue;
    rect(y < 6 ? 'h' : y > 26 ? 'd' : 'w', inset + 1, y, SIZE - inset * 2 - 2);
  }
  rect('l', 6, 3, 17);
  for (const y of [8, 13, 22, 27]) {
    rect('d', 2, y, 28);
    rect('h', 3, y + 1, 24);
  }
  for (const [x, y] of [[10, 6], [17, 11], [7, 20], [19, 24], [12, 25]]) {
    rect('d', x, y, 4);
    rect('h', x + 1, y - 1, 2);
  }
  for (const x of [4, 24]) {
    rect('o', x, 4, 4, 25);
    rect('j', x + 1, 4, 2, 24);
    rect('i', x + 1, 4, 1, 22);
    for (const y of [6, 11, 24]) {
      rect('o', x + 1, y, 2, 2);
      rect('l', x + 1, y);
    }
  }

  if (revealed) {
    // Slit eyes and interlocking teeth against a recessed mouth.
    for (const x of [8, 18]) {
      rect('o', x, 6, 6, 6);
      rect('g', x, 7, 6, 4);
      rect('l', x + 1, 7, 4);
      rect('x', x + 2, 7, 2, 4);
    }
    rect('o', 1, 12, 30, 11);
    rect('x', 2, 13, 28, 9);
    rect('r', 12, 18, 8, 5);
    rect('r', 13, 21, 6, 5);
    rect('o', 16, 18, 1, 4);
    for (const x of [3, 8, 13, 16, 21, 26]) {
      rect('i', x, 13, 3, 2);
      rect('l', x, 13, 1, 2);
      rect('i', x + 1, 15, 1, x === 3 || x === 26 ? 4 : 2);
    }
    for (const x of [5, 9, 20, 24]) {
      rect('i', x, 20, 3, 2);
      rect('l', x + 1, 18, 1, 2);
    }
  } else {
    rect('o', 1, 14, 30, 5);
    rect('i', 2, 15, 28);
    rect('j', 2, 16, 28, 2);
    rect('o', 11, 11, 10, 11);
    rect('k', 12, 12, 8, 9);
    rect('g', 12, 12, 7, 8);
    rect('l', 12, 12, 7);
    rect('l', 12, 13, 1, 6);
    rect('o', 14, 14, 4, 3);
    rect('o', 15, 17, 2, 2);
  }
  return pixels.map(row => row.join(''));
}

export const CHEST_ROWS = chestRows(false);
export const MIMIC_ROWS = chestRows(true);

function paint(scene: Phaser.Scene, key: string, rows: readonly string[]): void {
  if (scene.textures.exists(key)) return;
  const graphics = scene.make.graphics(undefined, false);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = CHEST_PALETTE[row[x]];
      if (color === undefined) continue;
      graphics.fillStyle(color, 1);
      graphics.fillRect(x, y, 1, 1);
    }
  });
  graphics.generateTexture(key, SIZE, SIZE);
  graphics.destroy();
}

export function generateChestTextures(scene: Phaser.Scene): void {
  paint(scene, CHEST_TEXTURE, CHEST_ROWS);
  paint(scene, MIMIC_TEXTURE, MIMIC_ROWS);
}
