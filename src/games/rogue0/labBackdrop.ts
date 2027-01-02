import type Phaser from 'phaser';
import { LAB_FRAMES } from './labVisuals';

// Authored in world pixels for the fixed 15 × 15 laboratory. Both layers
// sit below items and actors so the hero can step out of the open cradle.
const size = 15 * 16;
const width = 64, height = 46;

function drawLabFloor(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#06081caa';
  ctx.fillRect(0, 0, size, size);
  const glow = (x: number, y: number, radius: number, color: string) => {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, 'transparent');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  };
  glow(120, 66, 55, '#dc324477');
  for (const x of [72, 168]) glow(x, 140, 39, '#06bdae50');
  glow(120, 161, 45, '#bc643728');

  // Discarded trial notes and cut specimen wrappings beside the apparatus.
  for (const [x, y] of [[54, 151], [176, 111], [61, 119]]) {
    ctx.fillStyle = '#171b25';
    ctx.fillRect(x + 1, y + 1, 7, 5);
    ctx.fillStyle = '#b7a885';
    ctx.fillRect(x, y, 6, 4);
    ctx.fillStyle = '#625b50';
    ctx.fillRect(x + 1, y + 1, 4, 0.5);
    ctx.fillRect(x + 1, y + 2, 3, 0.5);
    ctx.fillStyle = '#6c3038';
    ctx.fillRect(x + 4, y + 2, 1, 1);
  }
  ctx.fillStyle = '#75665b';
  ctx.fillRect(174, 153, 9, 3);
  ctx.fillStyle = '#b2a08b';
  for (let x = 175; x < 182; x += 2) ctx.fillRect(x, 152.5, 0.5, 4);
  // Small glass fragments and an old reagent spill stay clear of the route.
  ctx.fillStyle = '#22483e';
  ctx.fillRect(52, 137, 7, 3);
  ctx.fillRect(54, 135, 3, 6);
  ctx.fillStyle = '#759a99';
  for (const [x, y] of [[51, 135], [59, 139], [56, 142]]) {
    ctx.fillRect(x, y, 2, 0.5);
    ctx.fillRect(x + 0.5, y - 1, 0.5, 1);
  }

  // A body dragged up the steps, past the scientist's left side and
  // through the open bars. Break the edges into streaks and satellite drops.
  let seed = 42;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const route = [[120, 170], [119, 159], [105, 147], [102, 136],
    [105, 126], [119, 112], [120, 100], [116, 90], [120, 77]];
  for (let i = 1; i < route.length; i++) {
    const [x0, y0] = route[i - 1], [x1, y1] = route[i];
    for (let y = y0; y > y1; y--) {
      const x = Math.round(x0 + (x1 - x0) * (y - y0) / (y1 - y0));
      const spread = 3 + Math.sin(y / 4) + random() * 1.5;
      for (let dx = -11; dx <= 11; dx++) {
        const d = Math.abs(dx);
        if (d > spread && random() > (d < spread + 2 ? 0.25 : 0.045)) continue;
        ctx.fillStyle = d > spread ? '#80132b' : random() < 0.4 ? '#5e0d1e' : '#400a19';
        ctx.fillRect(x + dx, y, 1, 1);
        if (random() < 0.07 || (dx === -2 && y % 13 < 8)) {
          ctx.fillStyle = random() < 0.15 ? '#e44547' : '#a5142b';
          ctx.fillRect(x + dx, y, 1, 2);
        }
      }
    }
  }
}

type Point = [number, number];

function drawCradle(ctx: CanvasRenderingContext2D, frame: number) {
  const ink = '#100c18', patina = '#522737', bronze = '#a75732', gold = '#ffc36a';
  const beat = [0, 1, 2, 1, 0, 1, 0, 0][frame];
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const oval = (cx: number, cy: number, rx: number, ry: number, color: string) => {
    for (let y = -ry; y <= ry; y += 0.5) {
      const r = Math.round(2 * rx * Math.sqrt(1 - (y / ry) ** 2)) / 2;
      rect(cx - r, cy + y, 2 * r + 1, 0.5, color);
    }
  };
  // Stamp half-unit pixels along each bend, keeping the specular edge
  // continuous through elbows and vertical runs.
  const tube = (path: Point[], radius: number, colors: string[]) => {
    colors.forEach((color, layer) => {
      const r = Math.max(0, radius - layer);
      const offset = layer === 3 ? -1 : 0;
      for (let i = 1; i < path.length; i++) {
        const [x, y] = path[i - 1], [u, v] = path[i];
        const steps = 2 * Math.max(Math.abs(u - x), Math.abs(v - y));
        for (let j = 0; j <= steps; j++) {
          rect(x + Math.round(2 * (u - x) * j / steps) / 2 - r + offset,
            y + Math.round(2 * (v - y) * j / steps) / 2 - r + offset, 2 * r + 1, 2 * r + 1, color);
        }
      }
    });
  };
  const metal = [ink, patina, bronze, gold];
  const tissue = ['#460e29', '#a22040', '#e9535a', '#ff9384'];
  oval(32, 40, 27, 5, '#090713a0');
  oval(32, 24, 21, 20, ink);
  oval(32, 24, 19, 19, patina);
  oval(32, 24, 17, 18, bronze);
  oval(32, 24, 16, 17, ink);
  oval(32, 25, 14, 16, '#510d29');
  oval(32, 25, 11, 15, '#240d21');
  for (const side of [1, -1]) {
    ctx.save();
    if (side === -1) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    tube([[23, 13], [18, 7], [11, 7], [6, 12], [6, 29], [11, 34], [17, 34]], 3, metal);
    tube([[27, 6], [19, 6], [14, 11], [14, 21]], 3, metal);
    for (const y of [14, 25]) {
      rect(1, y, 11, 5, ink);
      rect(2, y + 1, 9, 3, bronze);
      rect(3, y + 1, 3, 3, gold);
      rect(8, y + 1, 2, 3, patina);
    }
    // Copper collar screws and a thin reflection along each riser.
    rect(4, 15, 0.5, 14, '#ffe3a2');
    for (const y of [15, 26]) {
      rect(9, y, 1.5, 1.5, ink);
      rect(9, y, 1, 1, gold);
    }
    // A pair of perfusion chambers with rising bubbles.
    rect(9, 18, 8, 15, ink);
    rect(10, 19, 6, 12, '#13525e');
    rect(11, 21, 4, 9, '#16ac9c');
    rect(11, 20, 1, 8, '#96ffda');
    rect(13, 29 - frame, 1, 1, '#defff2');
    rect(10, 32, 6, 2, gold);
    for (let j = 0; j < 4; j++) {
      const y = 13 + j * 6;
      const x = [22, 18, 18, 20][j];
      tube([[x, y + 1], [x + 3, y - 1], [x + 7 + beat, y + (j === 2 ? 0 : 2)]], 3, tissue);
      tube([[x - 1, y + 3], [x + 3, y + 2], [x + 5, y + 4]], 1, ['#640e31', '#ce3553']);
    }
    // Thin branching vessels over the muscle folds.
    tube([[17, 31], [20, 27], [19, 23], [23, 19], [23, 16]], 0, ['#600e37']);
    tube([[20, 27], [23, 26], [25, 27]], 0, ['#750f32']);
    tube([[13, 35], [17, 40], [22, 41], [25, 39]], 3, metal);
    oval(17, 38, 4, 4, ink);
    oval(17, 38, 3, 3, bronze);
    oval(17, 38, 2, 2, '#60152a');
    rect(16, 37, 2, 2, beat ? '#fff5c0' : '#fa4144');
    ctx.restore();
  }
  // Recessed heart monitor above the headrest.
  rect(23, 0, 18, 11, ink);
  rect(24, 1, 16, 9, bronze);
  rect(25, 2, 14, 7, '#09202a');
  [5, 5, 5, 5, 4, 3, 5, 7, 6, 5, 5, 5].forEach((y, i) =>
    rect(26 + i, y, 1, i === 5 || i === 6 ? 2 : 1, beat && i >= 4 && i <= 8 ? '#ffffff' : '#42ffcc'));
}

export function createLabBackdrop(scene: Phaser.Scene) {
  if (!scene.textures.exists('labFloor')) {
    const floor = scene.textures.createCanvas('labFloor', size * 2, size * 2)!;
    floor.context.scale(2, 2);
    drawLabFloor(floor.context);
    floor.refresh();
    const cradle = scene.textures.createCanvas('labCradle', width * LAB_FRAMES * 2, height * 2)!;
    cradle.context.scale(2, 2);
    for (let i = 0; i < LAB_FRAMES; i++) {
      drawCradle(cradle.context, i);
      cradle.add(String(i), 0, i * width * 2, 0, width * 2, height * 2);
      cradle.context.translate(width, 0);
    }
    cradle.refresh();
  }
  const floor = scene.add.image(0, 0, 'labFloor').setOrigin(0).setDepth(0.35);
  const cradle = scene.add.sprite(120, 82, 'labCradle', 0).setOrigin(0.5, 1).setDepth(0.4);
  floor.scale = cradle.scale = 0.5;
  return { floor, cradle };
}
