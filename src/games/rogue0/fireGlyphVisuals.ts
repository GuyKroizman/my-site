// Flickering fire-glyph flames shared by the inventory window and the store
// sell screen. A fire glyph is visible before identification (like its [Fire]
// name suffix), so its flames show on unknown gear too.
//
// Kept out of the Phaser scene modules so the same artwork, colours, positions
// and tween phases draw identically wherever a fire-glyph icon appears.
import type Phaser from "phaser";

// Diagonal-blade sword/dagger artwork (see weaponTextures.ts): their fire
// follows the blade instead of rising from the foot of the icon.
export const BLADE_TEXTURES = new Set([
  "weapon-dagger", "weapon-shortsword", "weapon-falchion",
  "weapon-greatsword"
]);

const FIRE = {
  deep: 0xa63824,
  mid: 0xf58427,
  hot: 0xffd66d,
  core: 0xffe596
};

export function isFireGlyph(item: { glyph?: string } | undefined): boolean {
  return !!item && item.glyph === "fire";
}

export function isBladeFire(
  item: { glyph?: string; spriteTextureKey?: string } | undefined
): boolean {
  return isFireGlyph(item) && BLADE_TEXTURES.has(item!.spriteTextureKey!);
}

// Flickering flames around a fire-glyph weapon's icon. Blade artwork gets
// small flames along one side of the diagonal blade (the upper-left
// cutting edge; guard near the icon centre, tip at the upper-right in
// weaponTextures.ts): a slim halo and tongues behind the icon, shorter
// licks over that edge in front. Other weapons keep flames rising from
// the foot of the icon. The two layers run out of phase; scaling grows
// the flames from their anchor instead of moving them.
//
// `parent` is the container to re-parent the Graphics into (the inventory
// windows). Pass undefined when the scene's own display list is the target,
// as in the store, where scene.add.graphics() already added the flames.
// `scale` is a uniform multiplier over the inventory baseline (a 16px icon
// at ICON_SCALE 2 => scale 1); `footOffsetY` is how far below centre the
// non-blade flames rise from (the inventory icon half-height).
export function addFireGlyphFlames(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container | undefined,
  centerX: number,
  centerY: number,
  front: boolean,
  blade: boolean,
  scale = 1,
  footOffsetY = 16
): void {
  // Fake scenes in logic tests may not offer Graphics; plain icons remain.
  if (!scene.add.graphics) return;
  const fire = scene.add.graphics();
  fire.setPosition(centerX, blade ? centerY : centerY + footOffsetY);
  const rect = (x: number, y: number, w: number, h: number, color: number, alpha: number) => {
    fire.fillStyle(color, alpha).fillRect(x, y, w, h);
  };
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

  if (parent) parent.add(fire);
  fire.setAlpha(front ? 0.85 : 0.6);
  const baseX = blade ? 0.98 : 1.08;
  const baseY = blade ? 0.98 : 0.82;
  fire.setScale(scale * baseX, scale * baseY);
  const flicker = scene.tweens.add({
    targets: fire,
    alpha: 1,
    scaleX: scale * (blade ? 1.04 : 0.94),
    scaleY: scale * (blade ? 1.04 : 1.14),
    duration: front ? 170 : 240,
    delay: front ? 90 : 0,
    ease: "Sine.easeInOut",
    yoyo: true,
    repeat: -1
  });
  fire.once("destroy", () => flicker.remove());
}
