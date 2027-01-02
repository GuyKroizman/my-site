import type Phaser from 'phaser';
import type { GameContext, WandZap } from './context';

type Bolt = WandZap & { age: number; duration: number; impacted?: boolean; onImpact?: () => void; secondary?: boolean };

// Distance-scaled flight time; the bolt's onImpact callback fires at exactly
// this age, so a wand's damage lands when the bolt head reaches its target.
export function wandZapDuration(zap: WandZap): number {
  const distance = Math.hypot(zap.toX - zap.fromX, zap.toY - zap.fromY);
  return Math.min(420, 160 + distance * 18);
}
type State = { bolts: Bolt[]; graphic: Phaser.GameObjects.Graphics; lastTime: number; updating?: boolean };
const states = new WeakMap<Phaser.Scene, State>();

export function showWandZap(scene: Phaser.Scene, context: GameContext, zap: WandZap, onImpact?: () => void): void {
  enqueueBolt(scene, context, zap, false, onImpact);
}

export function showShockArc(scene: Phaser.Scene, context: GameContext, zap: WandZap): void {
  enqueueBolt(scene, context, zap, true);
}

function enqueueBolt(scene: Phaser.Scene, context: GameContext, zap: WandZap, secondary: boolean, onImpact?: () => void): void {
  let state = states.get(scene);
  if (!state) {
    state = { bolts: [], graphic: scene.add.graphics().setDepth(98), lastTime: scene.time.now };
    states.set(scene, state);
  }
  // Presentation only: no RNG, damage, actor readiness or simulation deadlines.
  state.bolts.push({ ...zap, age: 0, duration: wandZapDuration(zap), impacted: false, onImpact, secondary });
  // Impact callbacks can enqueue many arcs. Do not recursively update or drop
  // a primary bolt (and its pending damage callback) to make room for them.
  if (!state.updating) updateWandZaps(scene, context, scene.time.now, false);
}

export function updateWandZaps(scene: Phaser.Scene, context: GameContext, now: number, paused: boolean): void {
  const state = states.get(scene);
  if (!state || state.updating) return;
  const elapsed = Math.max(0, now - state.lastTime);
  state.lastTime = now;
  const g = state.graphic;
  g.clear();
  state.updating = true;
  const current = state.bolts;
  state.bolts = [];
  const remaining = current.filter(bolt => {
    if (!paused) bolt.age += elapsed;
    if (!bolt.impacted && bolt.age >= bolt.duration) {
      bolt.impacted = true;
      bolt.onImpact?.();
    }
    if (bolt.age >= bolt.duration + 180) return false;
    const ice = bolt.damageType === 'ice', shock = bolt.damageType === 'shock';
    const blast = bolt.damageType === 'magic';
    const color = ice ? 0x69cce6 : shock ? 0xb1a4ff : blast ? 0xdac8ff : 0xf68a30;
    const core = ice ? 0xe5ffff : shock ? 0xf8f2ff : blast ? 0xffffff : 0xffed9d;
    const sx = bolt.fromX * 16 + 8, sy = bolt.fromY * 16 + 8;
    const dx = (bolt.toX - bolt.fromX) * 16, dy = (bolt.toY - bolt.fromY) * 16;
    const length = Math.max(1, Math.hypot(dx, dy));
    const px = -dy / length, py = dx / length;
    const pixel = (x: number, y: number, size: number, tint: number, alpha: number) => {
      x = Math.round(x * 2) / 2; y = Math.round(y * 2) / 2;
      // Bolts fired past the edge of sight stay visible but dimmed: the
      // projectile reveals no terrain, and the player still sees the shot.
      const inSight = context.visibleTiles.has(`${Math.floor(x / 16)},${Math.floor(y / 16)}`) &&
        context.visibleTiles.has(`${Math.floor((x + size - 0.5) / 16)},${Math.floor((y + size - 0.5) / 16)}`);
      // Unlike an aimed projectile, splash must not reveal unseen victims.
      if (bolt.secondary && !inSight) return;
      g.fillStyle(tint, alpha * (inSight ? 1 : 0.35)).fillRect(x, y, size, size);
    };
    if (bolt.age < bolt.duration) {
      const progress = bolt.age / bolt.duration;
      const head = progress * length;
      const tail = Math.min(head, bolt.secondary ? length : shock ? 38 : 24);
      for (let offset = tail; offset >= 0; offset -= 2) {
        const fraction = (head - offset) / length;
        const zig = shock ? Math.sin((head - offset) * 0.8 + Math.floor(bolt.age / 45)) * 2 : 0;
        const x = sx + dx * fraction + px * zig, y = sy + dy * fraction + py * zig;
        pixel(x - 1, y - 1, 3, color, 0.25 + 0.65 * (1 - offset / Math.max(1, tail)));
        pixel(x, y, 1, core, 0.9);
      }
      const x = sx + dx * progress, y = sy + dy * progress;
      // Layered halo and a pair of fine orbiting sparks, using the same
      // visibility checks as the projectile core.
      pixel(x - 4, y - 4, 9, color, 0.09);
      pixel(x - 3, y - 3, 7, color, 0.16);
      pixel(x - 2, y - 2, 5, color, 0.3);
      for (const sign of [-1, 1]) {
        const phase = bolt.age / 55;
        pixel(x + sign * Math.cos(phase) * 4, y + sign * Math.sin(phase) * 4, 0.5, core, 0.95);
      }
      pixel(x - 1, y - 1, 3, core, 1);
      if (ice) {
        pixel(x - px * 4, y - py * 4, 1, core, 0.85);
        pixel(x + px * 4, y + py * 4, 1, core, 0.85);
      }
    } else {
      const age = (bolt.age - bolt.duration) / 180;
      pixel(sx + dx - 5, sy + dy - 5, 11, color, 0.22 * (1 - age));
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const radius = 2 + age * 8;
        pixel(sx + dx + Math.cos(angle) * radius, sy + dy + Math.sin(angle) * radius,
          2, i % 2 ? color : core, 1 - age);
      }
    }
    return true;
  });
  state.bolts.unshift(...remaining);
  state.updating = false;
  if (!state.bolts.length) clearWandZaps(scene);
}

export function clearWandZaps(scene: Phaser.Scene): void {
  states.get(scene)?.graphic.destroy();
  states.delete(scene);
}
