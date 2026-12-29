import { isModalOpen, type GameContext } from './context.ts';

const inset = (value: number, available: number) => Math.max(4, Math.min(value, available - 4));

/** Non-interactive hover help, kept inside the canvas at every screen size. */
export function attachTooltip(
  scene: Phaser.Scene,
  context: GameContext,
  target: Phaser.GameObjects.Rectangle,
  label: string | (() => string),
  enabled: () => boolean = () => !isModalOpen(context)
): void {
  const text = scene.add.text(0, 0, '', {
    fontFamily: 'VT323, monospace', fontSize: 18,
    color: '#e8e1d5', backgroundColor: '#1f1926',
    padding: { x: 8, y: 5 }
  }).setDepth(900).setVisible(false);
  let hoverTimer: Phaser.Time.TimerEvent | undefined;
  const hide = () => {
    hoverTimer?.remove();
    hoverTimer = undefined;
    text.setVisible(false);
  };
  const show = () => {
    hoverTimer = undefined;
    if (!enabled()) return;
    text.setWordWrapWidth(Math.max(40, scene.scale.width - 32));
    text.setText(typeof label === 'function' ? label() : label);
    const bounds = target.getBounds();
    const x = inset(bounds.centerX - text.width / 2, scene.scale.width - text.width);
    const above = bounds.top - text.height - 6;
    const y = above >= 4 ? above : bounds.bottom + 6;
    text.setPosition(x, inset(y, scene.scale.height - text.height)).setVisible(true);
  };
  target.on('pointerover', () => {
    hide();
    if (enabled()) hoverTimer = scene.time.delayedCall(1000, show);
  });
  target.on('pointerout', hide);
  target.on('pointerdown', hide);
  const update = () => { if (!enabled()) hide(); };
  scene.events.on('update', update);
  scene.scale.on('resize', hide);
  const cleanup = () => {
    hide();
    scene.events.off('update', update);
    scene.scale.off('resize', hide);
    scene.events.off('shutdown', cleanup);
    target.off('destroy', cleanup);
    text.destroy();
  };
  target.once('destroy', cleanup);
  scene.events.once('shutdown', cleanup);
}
