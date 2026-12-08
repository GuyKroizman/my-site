// Armor texture for tier 5: a distinct runtime-drawn cuirass so Plate Armor
// reads correctly both on the floor and in the inventory. Tiers 1-4 (Cloth,
// Leather, Mail, Scale) are real PNGs loaded by scene0.ts from
// public/rogue0/items/ under the same texture keys.
import Phaser from "phaser";
import { ARMOR_TEXTURES } from "./items/tieredEquipment";

export function generateArmorTextures(scene: Phaser.Scene): void {
  // Tiers 1-4 (armor-cloth/leather/mail/scale) are loaded PNGs; tier 5 generated.
  if (!scene.textures.exists(ARMOR_TEXTURES[4])) drawPlate(scene);
}

// Shared torso silhouette: shoulders, a tapering cuirass, and a neck opening.
// Keeping the same outline across tiers makes the material differences read as
// variations of one item class rather than five unrelated icons.
function drawCuirass(
  g: Phaser.GameObjects.Graphics,
  base: number,
  dark: number,
  light: number
): void {
  // Pauldrons.
  g.fillStyle(base, 1);
  g.fillRect(2, 1, 3, 2);
  g.fillRect(11, 1, 3, 2);

  // Torso tapers from the shoulders down to the waist.
  g.fillTriangle(4, 2, 11, 2, 13, 13);
  g.fillTriangle(4, 2, 13, 13, 3, 13);

  // Neck opening.
  g.fillStyle(dark, 1);
  g.fillRect(6, 1, 4, 2);

  // Simple dark outline for the pauldrons (the torso fill is already a clean
  // silhouette, and stroking its two triangles would draw an interior seam).
  g.lineStyle(1, dark, 1);
  g.strokeRect(2, 1, 3, 2);
  g.strokeRect(11, 1, 3, 2);

  // Soft highlight down the left side of the torso.
  g.fillStyle(light, 0.35);
  g.fillRect(4, 3, 1, 9);
}

function drawPlate(scene: Phaser.Scene): void {
  const key = ARMOR_TEXTURES[4];
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const g = scene.make.graphics(undefined, false);
  const base = 0xd3dae0;
  const dark = 0x5f6b74;
  const light = 0xf4f8fb;
  drawCuirass(g, base, dark, light);
  // Chest plate seam.
  g.lineStyle(1, dark, 0.8);
  g.lineBetween(8, 3, 8, 9);
  // Rivets along the seam and shoulders.
  g.fillStyle(light, 1);
  g.fillRect(7, 3, 1, 1);
  g.fillRect(7, 6, 1, 1);
  g.fillRect(7, 9, 1, 1);
  g.fillRect(3, 2, 1, 1);
  g.fillRect(12, 2, 1, 1);
  // Waist belt.
  g.fillStyle(dark, 1);
  g.fillRect(4, 11, 8, 1);
  g.fillStyle(0xe8b23a, 1);
  g.fillRect(7, 11, 2, 1);
  g.generateTexture(key, 16, 16);
  g.destroy();
}
