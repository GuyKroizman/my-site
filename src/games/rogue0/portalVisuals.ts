// Free-standing door seen from the front or back. The hero can walk around it
// and stand behind it, so the back has its own closed panel; the open vortex is
// visible from both sides.
export const PORTAL_TEXTURE = 'store-portal';
const FRAME_COUNT = 18;

export function portalFrame(open: boolean, time: number, back = false): number {
  const phase = Math.floor(time / 110) % 8;
  if (!open) return back ? 9 : 0;
  return (back ? 10 : 1) + phase;
}

const WIDTH = 32, HEIGHT = 48;
const VORTEX = ['#180f35', '#311857', '#542793', '#8750cc', '#bd89ff', '#57d5d9', '#acfff3'];

export function generatePortalTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(PORTAL_TEXTURE)) return;
  const texture = scene.textures.createCanvas(PORTAL_TEXTURE, WIDTH * FRAME_COUNT, HEIGHT);
  if (!texture) return;
  const ctx = texture.getContext();
  for (let frame = 0; frame < FRAME_COUNT; frame++) {
    const back = frame >= 9;
    const phase = frame % 9;
    const left = frame * WIDTH;
    const rect = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(left + x, y, w, h);
    };
    const outline = '#181426';
    const stone = back ? '#544361' : '#75628a';
    const bevel = back ? '#887590' : '#bdabc8';
    const brass = back ? '#937555' : '#e5ae62';

    // A stepped arch of violet stone. Keep every animated pixel inside
    // the opening, including the two upper corners of the arch.
    for (let y = 2; y < 44; y++) {
      const inset = Math.max(2, 12 - Math.floor((y - 2) * 1.25));
      rect(inset, y, WIDTH - 2 * inset, 1, outline);
      rect(inset + 1, y, WIDTH - 2 * inset - 2, 1, stone);
      rect(inset + 1, y, 1, 1, bevel);
      if (y < 9) continue;
      const edge = Math.max(7, 14 - (y - 9));
      rect(edge - 1, y, WIDTH - 2 * edge + 2, 1, phase ? '#c6a0ff' : outline);
      if (!phase) {
        rect(edge, y, WIDTH - 2 * edge, 1, back ? '#443344' : '#643952');
        for (let x = edge; x < WIDTH - edge; x++) {
          if (x % 5 === 0) rect(x, y, 1, 1, '#321d35');
          else if (x % 5 === 1) rect(x, y, 1, 1, back ? '#573f55' : '#925167');
        }
        continue;
      }
      for (let x = edge; x < WIDTH - edge; x++) {
        const dx = (x - 15.5) / 9, dy = (y - 27) / 17;
        const radius = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx) + radius * 6 - (phase - 1) * Math.PI / 4;
        const wave = Math.sin(angle * 2) * 0.4 + Math.sin(angle) * 0.6;
        const shade = Math.round(2.5 + wave * 3 + radius - (radius < 0.2 ? 3 : 0));
        rect(x, y, 1, 1, VORTEX[Math.max(0, Math.min(6, shade))]);
      }
    }
    // Capstone and paired brass bindings.
    for (const x of [2, 26]) {
      for (const y of [14, 26, 38]) {
        rect(x - 1, y, 6, 4, outline);
        rect(x, y, 4, 2, brass);
        rect(x + 1, y, 1, 1, '#ffebaf');
      }
    }
    for (let y = -4; y <= 4; y++) {
      const w = 4 - Math.abs(y);
      rect(15 - w, y + 5, 2 + w * 2, 1, brass);
      if (w) rect(16 - w, y + 5, w * 2, 1, phase ? '#76fff4' : '#6a3a91');
    }
    if (!phase) {
      for (const y of [18, 36]) {
        rect(7, y, 18, 3, outline);
        rect(7, y, 18, 1, brass);
      }
      if (back) {
        rect(9, 24, 3, 7, outline);
        rect(10, 25, 1, 5, brass);
      } else {
        rect(11, 23, 10, 10, outline);
        rect(12, 24, 8, 8, brass);
        rect(13, 25, 6, 6, '#793abb');
        rect(14, 26, 4, 4, '#ce99ff');
        rect(15, 26, 2, 3, '#fff2ff');
      }
    }
    rect(0, 43, WIDTH, 5, outline);
    rect(1, 44, WIDTH - 2, 2, bevel);
    rect(2, 46, WIDTH - 4, 1, stone);
    if (phase) rect(7, 44, 18, 1, '#93eeec');
    texture.add(frame, 0, left, 0, WIDTH, HEIGHT);
  }
  texture.refresh();
}
