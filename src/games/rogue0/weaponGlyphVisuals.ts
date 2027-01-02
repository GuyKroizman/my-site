import type BasicHero from './classes/basicHero';
import type Phaser from 'phaser';
import type { WeaponGlyph } from './equipmentGlyphs';

const colors: Record<WeaponGlyph, number> = {
  fire: 0xff9852, frost: 0x9feaff, luck: 0xffdf75, range: 0xc7a4ff, push: 0x87e5ce,
};

/** One small mark travels with the held weapon, including its attack pivot. */
export function drawWeaponGlyph(art: Phaser.GameObjects.Graphics, hero: BasicHero | undefined,
  grip: Phaser.GameObjects.Image | undefined, time: number): void {
  art.clear();
  const sprite = hero?.sprite, weapon = hero?.weapon;
  const glyph = weapon?.glyph as WeaponGlyph | undefined;
  if (!sprite || !sprite.visible || !weapon || !glyph || !(glyph in colors) || hero!.healthPoints <= 0) return;
  const attacking = !!hero!.meleePose && !!grip?.visible;
  const side = sprite.flipX ? -1 : 1;
  const tier = weapon.tier;
  const top = [0, 20, 13, 11, 4, 7][tier] ?? 20;
  // Source pixel positions in the 32 by 44 character sheet.
  const bladeY = top + 4;
  let x: number, y: number, depth: number;
  if (attacking) {
    const offsetY = (bladeY - 32) * grip!.scaleY;
    x = grip!.x - Math.sin(grip!.rotation) * offsetY;
    y = grip!.y + Math.cos(grip!.rotation) * offsetY;
    depth = grip!.depth + 0.001;
  } else {
    const localX = sprite.flipX ? 32 - 27 : 27;
    x = sprite.x + (localX - sprite.displayOriginX) * Math.abs(sprite.scaleX);
    y = sprite.y + (bladeY - sprite.displayOriginY) * Math.abs(sprite.scaleY);
    depth = sprite.depth + 0.001;
  }
  art.setPosition(Math.round(x), Math.round(y)).setDepth(depth).setAlpha(sprite.alpha);
  const pulse = 0.45 + 0.2 * Math.sin(time / 420);
  const color = colors[glyph];
  art.lineStyle(0.7, color, pulse);
  art.fillStyle(color, pulse);
  if (glyph === 'fire') {
    art.fillRect(0, -1, 1, 2);
    art.fillRect(side, -2 - Math.floor(time / 240) % 2, 1, 1);
  } else if (glyph === 'frost') {
    art.lineBetween(-1.5, 0, 1.5, 0);
    art.lineBetween(0, -1.5, 0, 1.5);
  } else if (glyph === 'luck') {
    art.strokeRect(-1, -1, 2, 2);
    art.fillRect(0, 0, 0.7, 0.7);
  } else if (glyph === 'range') {
    art.lineBetween(-1, 1, 0, -1);
    art.lineBetween(0, -1, 1, 1);
    art.lineBetween(-1, -1, 0, -3);
    art.lineBetween(0, -3, 1, -1);
  } else {
    art.strokeCircle(0, 0, 1.5);
    art.lineBetween(-2, 0, 2, 0);
  }
}
