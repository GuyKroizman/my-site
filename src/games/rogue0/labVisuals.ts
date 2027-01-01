import type Phaser from 'phaser';

// Eight frames per instrument. Keep the feet at the bottom of each frame so
// the lab uses the same depth sorting and fog as the rest of the dungeon.
export const LAB_FRAMES = 8;
const width = 16, height = 24;
const ink = '#171623', steel = '#748198', edge = '#bfcfdb';
const copper = '#ad5933', brass = '#ffbd61', glass = '#c1ffff';
const parts = ['cellBars', 'scientist', 'labTank', 'labClock', 'labStill'] as const;

export function generateLabTextures(scene: Phaser.Scene): void {
  for (const part of parts) {
    if (scene.textures.exists(part)) continue;
    const count = part === 'cellBars' ? 1 : LAB_FRAMES;
    const texture = scene.textures.createCanvas(part, count * width, height)!;
    const ctx = texture.context;
    for (let i = 0; i < count; i++) {
      const rect = (x: number, y: number, w: number, h: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(i * width + x, y, w, h);
      };
      const dot = (x: number, y: number, color: string) => rect(x, y, 1, 1, color);
      const band = (y: number) => {
        rect(0, y, 16, 4, ink);
        rect(1, y + 1, 14, 2, copper);
        rect(1, y + 1, 14, 1, brass);
        for (const x of [2, 13]) dot(x, y + 2, ink);
      };
      if (part === 'cellBars') {
        for (let x = 0; x < 16; x += 4) {
          rect(x, 2, 3, 21, ink);
          rect(x + 1, 2, 1, 21, edge);
        }
        for (const y of [2, 17]) {
          rect(0, y, 16, 4, ink);
          rect(0, y + 1, 16, 2, steel);
          rect(0, y + 1, 16, 1, edge);
          for (const x of [1, 13]) dot(x, y + 2, brass);
        }
      } else if (part === 'scientist') {
        const palette: Record<string, string> = {
          '#': ink, w: '#fffdf1', s: '#b9c9d6', h: '#e0e6e9',
          f: '#df9266', g: '#51e0e4', t: '#148698', r: '#d74337'
        };
        const portrait = [
          '    ##  ###    ',
          '  ##hh##wwh##  ',
          ' #hhwwwwwwwhh# ',
          '  #whhffffhh#  ',
          '  #hff####ff#  ',
          '  ####gg##gg## ',
          '  #hf#gw##gw## ',
          '  #sf###ff###  ',
          '   ##ffhhhff#  ',
          '    ##ffff##   ',
          '   #ww#tt#ww#  ',
          '  #wwswttwsww# ',
          '  #wswww#wrws# ',
          '  #wswww#wwws# ',
          '  #ffsw#t#sff# ',
          '   ##ww#t#w##  ',
          '   #wws###sww# ',
          '   ####s#s#### ',
          '   #ttt###ttt# ',
          '   ####   #### '
        ];
        portrait.forEach((row, y) => [...row].forEach((p, x) => {
          if (palette[p]) dot(x, y + 4 + Number(i >= 4 && y < 14), palette[p]);
        }));
      } else if (part === 'labTank') {
        rect(1, 3, 14, 20, ink);
        rect(3, 4, 10, 17, '#285165');
        rect(3, 8, 10, 12, '#07878a');
        rect(4, 9, 6, 10, '#14cfae');
        rect(3, 8, 10, 1, '#84ffcf');
        rect(4, 5, 1, 12, glass);
        for (const x of [6, 8, 11]) dot(x, 17 - (i + x * 2) % 8, glass);
        rect(0, 5, 2, 14, steel);
        rect(14, 5, 2, 14, steel);
        band(1); band(19);
      } else if (part === 'labClock') {
        rect(0, 2, 16, 21, ink);
        rect(1, 3, 14, 18, '#465063');
        for (const [cx, cy, r] of [[7, 8, 6], [4, 17, 3], [11, 17, 3]]) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            const radius = Math.hypot(dx, dy);
            if (radius <= r) dot(cx + dx, cy + dy, radius > r - 1 ? ink : radius > r - 2 ? brass : '#fff0c0');
          }
          const angle = r === 6 ? i * Math.PI / 4 : Math.sin(i + cx) * 0.9;
          for (let j = 0; j < r - 1; j++) {
            dot(cx + Math.round(Math.sin(angle) * j), cy - Math.round(Math.cos(angle) * j), '#922331');
          }
          if (r === 6) rect(cx - 2, cy, 3, 1, ink);
        }
        rect(1, 21, 14, 1, copper);
      } else {
        // A retort and a little receiving flask over a brass burner.
        rect(2, 10, 2, 9, steel);
        rect(1, 9, 6, 1, brass);
        rect(5, 5, 4, 8, glass);
        rect(6, 5, 2, 7, '#614c7d');
        rect(3, 11, 8, 6, glass);
        rect(4, 10, 6, 8, glass);
        rect(4, 12, 6, 5, '#9b2e98');
        rect(4, 12 + i % 2, 6, 2, '#ff77ca');
        dot(6, 16 - i % 4, '#ffd7ec');
        rect(13, 11, 2, 5, glass);
        rect(12, 14, 4, 5, glass);
        rect(13, 15, 2, 3, '#eb5151');
        rect(4, 18, 6, 3, '#e0401d');
        rect(6, 17 + i % 2, 2, 4, '#ffdf59');
        for (let j = 0; j < 3; j++) dot(6 + (i + j) % 3, (i + 2 * j) % 5, '#e1c1eb');
        band(20);
      }
      texture.add(String(i), 0, i * width, 0, width, height);
    }
    texture.refresh();
  }
}

export function labFrame(time: number, part: string): number {
  return part === 'cellBars' ? 0 : Math.floor(time / (part === 'labClock' ? 800 : 160)) % LAB_FRAMES;
}
