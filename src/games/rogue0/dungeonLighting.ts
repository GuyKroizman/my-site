import type Phaser from 'phaser';
import type { GameContext } from './context';
import { blocksSight, cellsAlongLine, type SightTerrain } from './fov.ts';
import { dungeonThemeName } from './dungeonTheme.ts';

const KEY = 'dungeon-lighting';
// Magical sight reaches 12 cells. Leave one extra cell for interpolated steps.
const SIZE = 27 * 16;
const colors: Record<string, string> = {
  stone: '255,157,65', crypt: '89,231,195', sandstone: '255,195,94',
  crystal: '132,157,255', volcanic: '255,89,32'
};
type Cell = { x: number; y: number; key: string; seed: number };
type Lamp = Cell & { lit: Set<string> };

// Only sample cells in the optical field. A wall can receive light on its face
// but must stop the ray before it reaches the next cell.
export function lightReaches(map: number[][], visible: Set<string>, terrain: SightTerrain,
  x: number, y: number, tx: number, ty: number): boolean {
  const path = cellsAlongLine(x, y, tx, ty);
  return path.every(([cx, cy], i) => visible.has(`${cx},${cy}`) &&
    (i === 0 || i === path.length - 1 || !blocksSight(map, cx, cy, terrain)));
}

export function lightingLayout(map: number[][], visible: Set<string>, terrain: SightTerrain, floor: number) {
  const cells: Cell[] = [];
  const lamps: Lamp[] = [];
  for (const key of visible) {
    const [x, y] = key.split(',').map(Number);
    const seed = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(floor, 83492791)) >>> 0;
    cells.push({ x, y, key, seed });
  }
  for (const cell of cells) {
    const { x, y } = cell;
    // South-facing masonry only. Secret doors share their wall's appearance.
    // Vary the offset per row, keeping six cells between fixtures.
    if ((x + y * 5 + floor * 3) % 6 || map[y]?.[x] !== 1 || !visible.has(`${x},${y + 1}`) || map[y + 1]?.[x] !== 0) continue;
    const lit = new Set<string>();
    for (const target of cells) {
      if (target.y < y || (target.x - x) ** 2 + (target.y - y) ** 2 > 16) continue;
      // The flame projects out over the floor in front of the wall. Tracing
      // from inside masonry cuts the halo into a narrow, stepped cone.
      if (lightReaches(map, visible, terrain, x, y + 1, target.x, target.y)) lit.add(target.key);
    }
    lamps.push({ ...cell, lit });
  }
  return { cells, lamps };
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, rgb: string, strength: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${rgb},${strength})`);
  gradient.addColorStop(0.45, `rgba(${rgb},${strength * 0.43})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function clipCells(ctx: CanvasRenderingContext2D, cells: Cell[], keys?: Set<string>) {
  ctx.beginPath();
  for (const cell of cells) {
    if (!keys || keys.has(cell.key)) ctx.rect(cell.x * 16, cell.y * 16, 16, 16);
  }
  ctx.clip();
}

/** One bounded floor overlay below loot, raised walls, actors and fog.
 * Canvas clipping works in both Phaser renderers without a WebGL mask. */
export function createDungeonLighting(scene: Phaser.Scene) {
  const texture = scene.textures.createCanvas(KEY, SIZE, SIZE);
  if (!texture) return;
  const image = scene.add.image(0, 0, KEY).setOrigin(0).setDepth(0.5).setVisible(false);
  const ctx = texture.getContext();
  let field: Set<string> | undefined;
  let layout: ReturnType<typeof lightingLayout>;
  let last = 0, age = 0, painted = -Infinity;
  return {
    hide() {
      field = undefined;
      image.setVisible(false);
    },
    destroy() {
      image.destroy();
      scene.textures.remove(KEY);
    },
    update(context: GameContext, map: number[][], terrain: SightTerrain, torch: boolean, paused: boolean) {
      const hero = context.player;
      const visible = context.visibleTiles;
      const now = scene.time.now;
      if (!paused) age += Math.min(100, Math.max(0, now - last));
      last = now;
      if (!hero?.sprite || hero.x === undefined || hero.y === undefined || !context.floor ||
          context.dogFetchActive || visible.size < 2) {
        this.hide();
        return;
      }
      if (field !== visible) {
        layout = lightingLayout(map, visible, terrain, context.floor);
        field = visible;
      } else if (age - painted < 1000 / 24) return;
      painted = age;
      const { cells, lamps } = layout;
      const left = (hero.x - 13) * 16, top = (hero.y - 13) * 16;
      image.setPosition(left, top).setVisible(true);
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.translate(-left, -top);
      clipCells(ctx, cells);
      const rgb = colors[dungeonThemeName(context.floor)];
      const hx = hero.sprite.x + 8, hy = hero.sprite.y + 8;
      const pulse = Math.sin(age / 135) * 0.04 + Math.sin(age / 57) * 0.025;
      ctx.fillStyle = 'rgba(9,12,35,0.12)';
      ctx.fillRect(left, top, SIZE, SIZE);
      glow(ctx, hx, hy, torch ? 93 : 54, torch ? '255,184,87' : '211,197,170', torch ? 0.31 + pulse : 0.115);
      for (const lamp of lamps) {
        ctx.save();
        clipCells(ctx, cells, lamp.lit);
        const x = lamp.x * 16 + 8, y = lamp.y * 16 + 9;
        const phase = age / 110 + lamp.seed % 71;
        glow(ctx, x, y, 54 + Math.sin(phase) * 3, rgb, 0.43 + pulse);
        ctx.fillStyle = '#231c29';
        ctx.fillRect(x - 2, y, 5, 5);
        ctx.fillStyle = '#c58a50';
        ctx.fillRect(x - 2, y + 1, 5, 1);
        ctx.fillStyle = `rgb(${rgb})`;
        ctx.fillRect(x - 1, y - 3, 3, 4);
        ctx.fillRect(x + Math.round(Math.sin(phase)), y - 5, 1, 3);
        ctx.fillStyle = '#fff2bd';
        ctx.fillRect(x, y - 2, 1, 3);
        ctx.restore();
      }
      // Occlusion along visible wall bases and a few slow, drifting motes.
      for (const { x, y, seed } of cells) {
        if (map[y]?.[x] !== 0) continue;
        if (visible.has(`${x},${y - 1}`) && map[y - 1]?.[x] === 1) {
          ctx.fillStyle = 'rgba(9,7,24,0.17)';
          ctx.fillRect(x * 16, y * 16, 16, 4);
          ctx.fillRect(x * 16, y * 16, 16, 2);
        }
        if (seed % 9) continue;
        const drift = ((age / 4000 + seed % 97 / 97) % 1);
        ctx.fillStyle = `rgba(${rgb},${Math.sin(drift * Math.PI) * 0.68})`;
        ctx.fillRect(x * 16 + 7 + Math.round(Math.sin(seed + drift * 5) * 5),
          y * 16 + 15 - Math.floor(drift * 15), 1, 1);
      }
      for (const actor of context.entities) {
        const s = actor.sprite;
        if (!s?.visible || !s.alpha || actor.type === 'item' || actor.isDormantMimic || actor.x === undefined || actor.y === undefined) continue;
        const key = `${actor.x},${actor.y}`;
        if (!visible.has(key)) continue;
        const x = s.x + 8, y = s.y + 14;
        let dx = 4, dy = 3, nearest = Infinity;
        if (actor !== hero && torch) {
          dx = x - hx;
          dy = y - hy;
          nearest = dx * dx + dy * dy;
        }
        for (const lamp of lamps) {
          if (!lamp.lit.has(key)) continue;
          const lx = x - lamp.x * 16 - 8, ly = y - lamp.y * 16 - 9;
          const distance = lx * lx + ly * ly;
          if (distance < nearest) { dx = lx; dy = ly; nearest = distance; }
        }
        const distance = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / distance, uy = dy / distance;
        // The floor is foreshortened. Keep the contact patch under the feet
        // and stretch a second, softer shadow away from the light.
        const reach = actor.isFlying ? 2 : 5;
        const width = Math.min(14, s.displayWidth * 0.38);
        ctx.fillStyle = `rgba(7,5,19,${s.alpha * (actor.isFlying ? 0.2 : 0.4)})`;
        ctx.beginPath();
        ctx.ellipse(x, y, width, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(7,5,19,${s.alpha * 0.22})`;
        ctx.beginPath();
        ctx.ellipse(x + ux * reach, y + uy * reach * 0.65, width + 1, 2.7, Math.atan2(uy * 0.5, ux), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      texture.refresh();
    }
  };
}
