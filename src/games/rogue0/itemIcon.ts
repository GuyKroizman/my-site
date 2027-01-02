import { itemTextureDensity } from './rendering.ts';
import type Phaser from "phaser";
import type { Entity } from "./entity";
import type { WeaponGlyph } from "./equipmentGlyphs";

// Artwork coordinates are relative to the centre of a 16px icon at inventory scale.
const ICON_SCALE = 2;
const BLADE_TEXTURES = new Set([
  "weapon-dagger", "weapon-shortsword", "weapon-falchion",
  "weapon-greatsword"
]);

const FIRE = {
  deep: 0xa63824,
  mid: 0xf58427,
  hot: 0xffd66d,
  core: 0xffe596
};

type Rect = (x: number, y: number, w: number, h: number, color: number, alpha?: number) => void;

// Glyphs, like their name suffixes, are visible even before identification.
// Add in draw order so both layers follow the sprite in scrolling containers too.
export function addItemIcon(
  scene: Phaser.Scene, parent: Phaser.GameObjects.Container | undefined,
  item: Entity, x: number, y: number, size?: number, maxScale = 3
): void {
  const key = item.spriteTextureKey;
  const blade = BLADE_TEXTURES.has(key);
  // Push also occurs on armor. Only fire has artwork for non-blades.
  const glyph = item.glyph === "thorns" || (!blade && item.glyph !== "fire") ? "" : item.glyph;
  const back = glyph ? scene.add.graphics?.() : undefined;
  const sprite = scene.add.sprite(x, y, key, item.spriteFrame);
  // Glyph coordinates remain in the original 16px icon space.
  const density = itemTextureDensity(key);
  const scale = size === undefined ? ICON_SCALE : Math.min(size * density / sprite.width, size * density / sprite.height, maxScale);
  sprite.setScale(scale / density);
  if (item.tint) sprite.tint = item.tint;
  if (back) parent?.add(back);
  parent?.add(sprite);
  if (!back || !glyph) return;

  const front = scene.add.graphics();
  parent?.add(front);
  const anchorY = blade ? y : y + 8 * scale;
  drawLayer(scene, back, glyph, blade, false, x, anchorY, scale / ICON_SCALE);
  drawLayer(scene, front, glyph, blade, true, x, anchorY, scale / ICON_SCALE);
}

function drawLayer(
  scene: Phaser.Scene, layer: Phaser.GameObjects.Graphics, glyph: WeaponGlyph,
  blade: boolean, front: boolean, x: number, y: number, scale: number
): void {
  layer.setPosition(x, y);
  const rect: Rect = (x, y, w, h, color, alpha = 1) => {
    layer.fillStyle(color, alpha).fillRect(x, y, w, h);
  };
  if (glyph === "fire") drawFire(rect, blade, front);
  else drawBladeGlyph(rect, glyph, front);

  // Two staggered pulses. Fire flickers fast; the other marks shimmer more slowly.
  const fire = glyph === "fire";
  layer.setAlpha(fire ? (front ? 0.85 : 0.6) : (front ? 0.65 : 0.45));
  // Reach extends diagonally from the tip; Push travels horizontally.
  const start = front && glyph === "range" ? 0.84 : 0.98;
  const startX = front && glyph === "push" ? 0.8 : start;
  layer.setScale(scale * (blade ? startX : 1.08), scale * (blade ? start : 0.82));
  const pulse = scene.tweens.add({
    targets: layer,
    alpha: 1,
    scaleX: scale * (blade ? 1.04 : 0.94),
    scaleY: scale * (blade ? 1.04 : 1.14),
    duration: fire ? (front ? 170 : 240) : (front ? 420 : 630),
    delay: front ? (fire ? 90 : 180) : 0,
    ease: "Sine.easeInOut",
    yoyo: true,
    repeat: -1
  });
  layer.once("destroy", () => pulse.remove());
}

function drawBladeGlyph(rect: Rect, glyph: Exclude<WeaponGlyph, "fire">, front: boolean): void {
  switch (glyph) {
    case "frost":
      // Faceted ice spikes on the cutting edge, with bright frozen flecks.
      for (const [x, y, height] of [[-4, -3, 6], [0, -7, 9], [5, -11, 6]]) {
        if (front) {
          rect(x, y - height, 2, height - 2, 0xb6faff);
          rect(x + 2, y - 4, 2, 3, 0x5edbff);
        } else {
          rect(x - 1, y - height + 2, 4, height - 1, 0x318bef);
          rect(x + 2, y - 4, 4, 5, 0x46caff, 0.7);
        }
      }
      if (front) {
        for (const [x, y] of [[-6, -13], [4, -6], [10, -9]]) rect(x, y, 2, 2, 0xe5ffff);
      }
      break;
    case "luck":
      // Four-point gold glints on alternating sides of the blade.
      for (const [x, y, r] of [[-4, -7, 4], [3, -13, 3], [11, -2, 3]]) {
        if (!front) {
          rect(x - r, y - r, 2 * r, 2 * r, 0xffad16, 0.25);
          rect(x - 2, y - 2, 4, 4, 0xffaa19);
        } else {
          rect(x - r, y - 1, 2 * r, 2, 0xffda36);
          rect(x - 1, y - r, 2, 2 * r, 0xffda36);
          rect(x - 1, y - 1, 2, 2, 0xfffee0);
        }
      }
      break;
    case "range":
      // Violet trails converge on an arrowhead extending beyond the point.
      if (!front) {
        for (let i = 0; i < 6; i++) {
          rect(-5 + 2 * i, -6 - 2 * i, 4, 3, 0xa156ff, 0.75);
          rect(3 + 2 * i, 2 - 2 * i, 4, 3, 0xa156ff, 0.75);
        }
      } else {
        rect(8, -17, 9, 3, 0xc681ff);
        rect(14, -14, 3, 6, 0xc681ff);
        for (let i = 0; i < 3; i++) rect(14 - 2 * i, -16 + 2 * i, 2, 2, 0xf7dfff);
      }
      break;
    case "push":
      // A pair of outward-moving mint chevrons and short wind streaks.
      if (!front) {
        for (const [x, y] of [[-7, -8], [-3, -4], [0, 0]]) rect(x, y, 13, 2, 0x2be6a1, 0.8);
      } else {
        for (const x of [5, 11]) {
          for (let i = 0; i < 2; i++) {
            rect(x + 2 * i, -9 + 2 * i, 3, 2, 0x69ffb4);
            rect(x + 2 * i, 1 - 2 * i, 3, 2, 0x69ffb4);
          }
          rect(x + 4, -5, 2, 4, 0xd6fff0);
        }
      }
      break;
  }
}

// Blade flames hug the upper-left cutting edge. Other weapons keep their
// flames rising from the foot of the icon.
function drawFire(rect: Rect, blade: boolean, front: boolean): void {
  if (blade) {
    // Points along the blade axis, from just above the guard to the tip.
    const anchors = [
      { x: 1, y: -2 }, { x: 3, y: -5 }, { x: 4, y: -7 },
      { x: 6, y: -9 }, { x: 7, y: -11 }, { x: 9, y: -13 }
    ];
    if (!front) {
      // Slim halo behind the cutting edge only, tapering at the tip so
      // it does not square off past the point.
      anchors.forEach(({ x, y }, index) => {
        const tip = index === anchors.length - 1;
        rect(x - (tip ? 4 : 5), y - (tip ? 3 : 4), tip ? 5 : 7, tip ? 5 : 7, FIRE.deep, 0.3);
        rect(x - (tip ? 3 : 4), y - (tip ? 2 : 3), tip ? 3 : 5, tip ? 3 : 5, FIRE.mid, 0.3);
      });
      // Small tongues stepping away from the cutting edge.
      for (const { x, y } of anchors.slice(1)) {
        rect(x - 5, y - 2, 3, 2, FIRE.deep, 0.9);
        rect(x - 7, y - 3, 2, 2, FIRE.hot, 0.9);
      }
      // Small flame curling off the tip.
      rect(8, -16, 3, 2, FIRE.mid, 0.95);
      rect(9, -18, 2, 2, FIRE.core, 0.95);
      for (const [x, y] of [[-3, -11], [0, -16]]) rect(x, y, 2, 2, FIRE.core, 0.9);
    } else {
      // Short licks over the cutting (upper-left) edge of the blade.
      for (const { x, y } of [anchors[1], anchors[3], anchors[5]]) {
        rect(x - 4, y - 2, 3, 2, FIRE.mid, 0.95);
        rect(x - 6, y - 3, 2, 2, FIRE.hot, 0.95);
      }
      for (const [x, y] of [[-3, -8], [4, -14]]) rect(x, y, 2, 2, FIRE.core, 0.9);
    }
  } else {
    const tongues = front
      ? [
          { dx: -9, height: 7, lean: -1 },
          { dx: -2, height: 9, lean: 0 },
          { dx: 5, height: 8, lean: 1 },
          { dx: 11, height: 6, lean: 1 }
        ]
      : [
          { dx: -12, height: 12, lean: -1 },
          { dx: -5, height: 16, lean: -1 },
          { dx: 2, height: 13, lean: 0 },
          { dx: 9, height: 17, lean: 1 },
          { dx: 14, height: 11, lean: 1 }
        ];
    // Glowing base the tongues rise from.
    rect(-15, -2, 30, 2, FIRE.mid, front ? 0.35 : 0.5);
    for (const { dx, height, lean } of tongues) {
      const alpha = front ? 0.95 : 0.85;
      rect(dx - 2, -height + 3, 5, height - 3, FIRE.deep, alpha);
      rect(dx - 3, -Math.floor(height * 0.55), 7, Math.floor(height * 0.55), FIRE.mid, alpha);
      rect(dx + lean, -height, 3, 4, FIRE.mid, alpha);
      rect(dx - 1, -Math.max(2, Math.floor(height * 0.45)), 2, Math.max(2, Math.floor(height * 0.45)), FIRE.hot, alpha);
    }
    const embers = front
      ? [{ dx: -11, dy: -12 }, { dx: 7, dy: -14 }, { dx: 1, dy: -11 }]
      : [{ dx: -8, dy: -20 }, { dx: 12, dy: -21 }];
    for (const { dx, dy } of embers) rect(dx, dy, 2, 2, FIRE.core, 0.9);
  }
}
