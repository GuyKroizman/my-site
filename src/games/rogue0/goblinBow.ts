import type Phaser from 'phaser';

/** A short draw before the projectile launches. Scene shutdown owns cleanup. */
export function drawGoblinBow(scene: Phaser.Scene, archer: Phaser.GameObjects.Sprite,
  targetX: number, targetY: number): void {
  const art = scene.add.graphics().setDepth(archer.depth + 0.01);
  const aim = Math.atan2(targetY - archer.y, targetX - archer.x);
  const clock = { progress: 0 };
  let finished = false;
  const cleanup = () => {
    if (finished) return;
    finished = true;
    scene.events.off('shutdown', cleanup);
    art.destroy();
  };
  scene.events.once('shutdown', cleanup);
  const render = () => {
    if (!archer.active) { cleanup(); return; }
    if (finished) return;
    art.clear().setPosition(archer.x + 8, archer.y + 5).setRotation(aim)
      .setVisible(archer.visible).setAlpha(archer.alpha);
    const pull = Math.min(1, clock.progress / 0.65);
    const recoil = clock.progress < 0.65 ? pull : (1 - clock.progress) / 0.35;
    art.lineStyle(1.5, 0x985d32, 1);
    art.beginPath();
    art.moveTo(3, -6);
    art.lineTo(6, -3);
    art.lineTo(7, 0);
    art.lineTo(6, 3);
    art.lineTo(3, 6);
    art.strokePath();
    art.lineStyle(0.6, 0xffe2a3, 1);
    art.beginPath();
    art.moveTo(3, -6);
    art.lineTo(3 - recoil * 5, 0);
    art.lineTo(3, 6);
    art.strokePath();
    if (clock.progress < 0.65) {
      art.lineStyle(1, 0xcbb688, 1);
      art.lineBetween(3 - pull * 5, 0, 10 - pull * 5, 0);
    }
    art.fillStyle(0x77a33d, 1).fillRect(2 - recoil * 5, -1, 2, 2);
  };
  render();
  scene.tweens.add({ targets: clock, progress: 1, duration: 180,
    onUpdate: render, onComplete: cleanup });
}
