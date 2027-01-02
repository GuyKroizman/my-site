import type BasicHero from './classes/basicHero';

type Loadout = Pick<BasicHero, 'armor' | 'weapon'>;
const columns = 6;
const width = 32,
  height = 44;

export function heroFrame(hero: Loadout): number {
  const hand = hero.weapon?.tier ?? 0;
  return (hero.armor?.tier ?? 0) * columns + hand;
}

export function syncHeroFrame(sprite: Phaser.GameObjects.Sprite | undefined, hero?: Loadout) {
  if (!sprite || !hero) return;
  const frame = heroFrame(hero);
  // Keep the walking animation's foot anchor and the portrait's fitted size.
  if (sprite.frame.name !== String(frame)) sprite.setFrame(String(frame), false, false);
}

// Shadow, midtone and sunlit edge for linen, dyed cloth, hide and three metals.
const fabrics = [
  [0x826146, 0xc8a678, 0xffe7b0],
  [0x274159, 0x39788a, 0x81c8c0],
  [0x582b27, 0x9d502b, 0xef9950],
  [0x384059, 0x697f98, 0xc8dfeb],
  [0x164151, 0x257780, 0x7dd6bb],
  [0x34385c, 0x617db2, 0xe2f5ff],
];

export function heroPixels(armor: number, hand: number) {
  const pixels = Array<number>(width * height).fill(-1);
  const ink = 0x191423,
    skin = 0xe78d56,
    light = 0xffc27d,
    shade = 0x983f31;
  const [dark, mid, bright] = fabrics[armor];
  const gold = 0xf6b344;
  function box(x: number, y: number, w: number, h: number, color: number) {
    for (let row = y; row < y + h; row++) pixels.fill(color, row * width + x, row * width + x + w);
  }
  function bevel(x: number, y: number, w: number, h: number, low: number, base: number, high: number) {
    box(x, y, w, h, low);
    box(x + 1, y, w - 1, h - 2, base);
    box(x + 2, y, w - 3, 1, high);
    box(x + 1, y + 1, 1, h - 3, high);
  }
  // Spread stance, ragged hem and tied waist.
  for (const x of [8, 17]) {
    bevel(x, 32, 6, 9, 0x372235, 0x664039, 0x996046);
    bevel(x, 39, 8, 4, 0x31202b, armor >= 2 ? 0x81452a : skin, armor >= 2 ? 0xd28147 : light);
  }
  bevel(8, 19, 15, 16, dark, mid, bright);
  box(7, 31, 17, 4, dark);
  box(9, 31, 6, 4, mid);
  box(10, 32, 2, 3, bright);
  box(17, 31, 5, 3, mid);
  if (armor === 3 || armor === 4) {
    const step = armor === 3 ? 3 : 4;
    for (let y = 21; y < 29; y += 2) {
      for (let x = 9 + (y % 4) / 2; x < 22; x += step) {
        box(x, y, step - 1, 1, dark);
        box(x, y + 1, step - 2, 1, bright);
      }
    }
  } else if (armor === 5) {
    bevel(9, 20, 14, 8, dark, mid, bright);
    box(16, 21, 2, 6, bright);
    box(10, 26, 12, 1, gold);
  } else {
    for (let i = 0; i < 6; i++) box(11 + i, 20 + i, 3, 1, dark);
    box(17, 20, 2, 4, bright);
  }
  box(8, 28, 15, 3, 0x472531);
  box(9, 28, 13, 1, 0x985635);
  box(15, 28, 4, 3, armor ? gold : bright);
  box(16, 29, 2, 1, dark);
  if (!armor) box(14, 30, 2, 5, bright);
  for (const x of [4, 21]) {
    bevel(x, 23, 6, 9, shade, skin, light);
    bevel(x, 20, 6, armor ? 7 : 5, dark, mid, bright);
    if (armor >= 2) {
      bevel(x - 1, 19, 8, 6, dark, mid, bright);
      box(x, 24, 6, 1, armor >= 4 ? gold : dark);
      bevel(x, 26, 6, 5, dark, mid, bright);
    }
  }
  // Face and tousled dark hair remain visible under open helmets.
  box(10, 7, 13, 12, shade);
  box(12, 9, 12, 8, skin);
  box(14, 10, 9, 7, light);
  box(14, 17, 8, 2, skin);
  box(16, 17, 4, 1, shade);
  bevel(7, 12, 5, 5, shade, skin, light);
  for (const x of [14, 21]) {
    box(x - 1, 11, 4, 1, ink);
    box(x, 12, 2, 3, ink);
    box(x, 12, 1, 1, 0xffffff);
  }
  box(19, 14, 1, 2, shade);
  if (armor < 3) {
    const hair = 0x432134;
    box(7, 6, 17, 5, hair);
    box(9, 4, 12, 5, hair);
    box(12, 3, 6, 2, hair);
    box(6, 8, 6, 5, hair);
    box(10, 11, 2, 4, hair);
    box(14, 8, 3, 3, hair);
    box(22, 7, 3, 3, hair);
    box(10, 5, 9, 2, 0x864034);
    box(8, 7, 5, 2, 0x864034);
    box(11, 5, 4, 1, 0xcf7040);
    box(8, 8, 2, 1, 0xcf7040);
    if (armor) {
      box(7, 9, 17, 2, mid);
      box(8, 9, 13, 1, bright);
    }
  } else {
    bevel(6, 5, 19, 7, dark, mid, bright);
    bevel(9, 3, 13, 6, dark, mid, bright);
    bevel(6, 10, 6, 9, dark, mid, bright);
    box(7, 9, 18, 2, armor === 3 ? bright : gold);
    if (armor >= 4) box(17, 3, 2, 12, gold);
    if (armor === 5) {
      box(12, 1, 7, 2, 0xf64339);
      box(8, 2, 7, 2, 0xb32039);
      box(12, 16, 12, 3, mid);
      for (let x = 15; x < 23; x += 3) box(x, 16, 1, 3, ink);
    }
  }
  // Give raised weapons some clearance beside the face.
  if (hand >= 2 && hand <= 5) {
    for (let y = 1; y < 19; y++) {
      const start = y * width;
      pixels.copyWithin(start, start + 2, start + width);
    }
  }
  if (hand) {
    const top = [0, 20, 13, 11, 4, 7][hand];
    box(26, top + 2, 2, 34 - top, 0x743825);
    box(26, 34, 2, 2, gold);
    if (hand === 5) {
      box(21, 8, 10, 7, ink);
      bevel(22, 9, 9, 6, 0x485377, 0x8ba1ba, 0xeafaff);
      box(22, 7, 2, 9, 0x7199ba);
      box(28, 7, 2, 9, 0x7199ba);
      box(21, 6, 1, 11, 0xeafaff);
      box(30, 6, 1, 11, 0xeafaff);
      box(26, 7, 2, 9, gold);
    } else {
      const size = [0, 2, 3, 4, 5][hand];
      for (let y = top; y < 27; y++) {
        const x = 27 - Math.floor(size / 2) + (hand === 3 && y < 17 ? 1 : 0);
        box(x - 1, y, 1, 1, ink);
        box(x, y, Math.min(size, y - top + 1), 1, 0x89b6dc);
        box(x, y, 1, 1, 0xf1ffff);
      }
      box(23, 27, 8, 2, 0x8a4525);
      box(24, 27, 6, 1, gold);
    }
  }
  for (const x of [4, hand ? 24 : 21]) bevel(x, 30, 6, 5, shade, skin, light);
  // A one-pixel silhouette separates the sprite from lit and dark tiles.
  const result = pixels.slice();
  pixels.forEach((color, i) => {
    if (color < 0) return;
    for (const j of [i - 1, i + 1, i - width, i + width]) if (pixels[j] === -1) result[j] = ink;
  });
  return result;
}

export function generateHeroTexture(scene: Phaser.Scene) {
  if (scene.textures.exists('hero-color')) return;
  const texture = scene.textures.createCanvas('hero-color', width * columns, height * fabrics.length);
  if (!texture) return;
  const ctx = texture.getContext();
  for (let row = 0; row < fabrics.length; row++) {
    for (let col = 0; col < columns; col++) {
      const image = ctx.createImageData(width, height);
      heroPixels(row, col).forEach((color, i) => {
        if (color < 0) return;
        image.data.set([color >> 16, (color >> 8) & 255, color & 255, 255], i * 4);
      });
      ctx.putImageData(image, col * width, row * height);
      texture.add(String(row * columns + col), 0, col * width, row * height, width, height);
    }
  }
  texture.refresh();
}
