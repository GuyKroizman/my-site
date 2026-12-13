// HUD status icons.
//
// The artwork is a real image file, `assets/icons/status-icons.png`: a
// 24px-wide vertical sheet with one 24x24 frame per effect, top to bottom
// in STATUS_ICON_IDS order, plus the unknown-effect fallback frame last.
// It is loaded as a Phaser spritesheet in scene0.preload() under
// STATUS_ICON_TEXTURE. Edit the PNG itself (e.g. in LibreSprite) while
// keeping the sheet size and frame order; the status-icons test suite
// checks the sheet's dimensions, distinct non-empty frames, and that
// every effect id has a frame.
//
// frameWidth/frameHeight are 24, so each authored pixel is one game pixel
// at 1:1 and stays crisp under Phaser's pixelArt rendering.

export const STATUS_ICON_TEXTURE = 'status-icons';

/** Width/height of one icon frame in the sheet. */
export const STATUS_ICON_SIZE = 24;

/** Effects that get their own icon, in sheet frame order. */
export const STATUS_ICON_IDS = [
  'burning',
  'poisoned',
  'bleeding',
  'wounded',
  'regeneration',
  'potion-healing',
  'stunned',
  'frozen',
  'chilled',
  'weakened',
  'crippled',
  'strengthened',
  'cursed',
  'invisible',
  'haste',
  'levitating',
  'terrified',
  'charmed',
  'confused',
  'torch',
  'magical-sight',
  'mind-vision',
  'blinded',
  'rooted',
  'chalice-nourishment',
  'chalice-drain'
] as const;

/** The unknown-effect frame always sits last. */
export const STATUS_ICON_FRAME_COUNT = STATUS_ICON_IDS.length + 1;

/** Frame index for an effect id; unknown ids fall back to the '?' frame. */
export function statusIconFrame(id: string): number {
  const index = (STATUS_ICON_IDS as readonly string[]).indexOf(id);
  return index < 0 ? STATUS_ICON_IDS.length : index;
}
