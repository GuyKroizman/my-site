// Geometry for Dwij's speech bubble.
//
// The bubble is world art anchored to the statue's tile, so its size is in
// world units — but how much of the world is on screen depends on the camera
// zoom. On a phone in portrait at the default zoom the visible world is only
// ~180 units wide, narrower than the bubble's natural 232, so the bubble must
// shrink to the visible width (and the text re-wrap to match) instead of
// running off the edge. Pure arithmetic: no Phaser, no game state.

/** Widest the bubble ever gets, however much world is on screen. */
export const DIALOG_BUBBLE_MAX_WIDTH = 232;
/** Padding between the bubble edge and the text, on every side. */
export const DIALOG_BUBBLE_PADDING = 8;
/** Gap kept between the bubble and the edge of the visible world. */
export const DIALOG_BUBBLE_MARGIN = 4;

/** The visible world rectangle the bubble must stay inside. */
export type DialogBubbleView = { x: number; y: number; width: number; height: number };

export type DialogBubbleLayout = {
  /** Top-left corner of the bubble, in world coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** True when the bubble sits above its anchor and the tail points down. */
  tailBelow: boolean;
  /** Tail position relative to the bubble's left edge, kept inside the bubble. */
  tailX: number;
  /** Text wrap width that keeps the text inside a bubble of width `w`. */
  wrapWidth: number;
};

/**
 * Widest bubble that fits the visible world width (with the margin kept on
 * both sides), never wider than the natural maximum.
 */
export function dialogBubbleMaxWidth(viewWidth: number): number {
  const fitting = Math.max(DIALOG_BUBBLE_PADDING * 2 + 1, viewWidth - DIALOG_BUBBLE_MARGIN * 2);
  return Math.min(DIALOG_BUBBLE_MAX_WIDTH, fitting);
}

/**
 * Word-wrap width for the bubble text at the given visible world width. The
 * scene sets this on the text before measuring it, so a narrow portrait
 * viewport wraps the dialogue onto more, shorter lines instead of clipping.
 */
export function dialogBubbleWrapWidth(viewWidth: number): number {
  return dialogBubbleMaxWidth(viewWidth) - DIALOG_BUBBLE_PADDING * 2;
}

function clamp(value: number, lo: number, hi: number): number {
  // When hi < lo (content wider than the view) collapse to lo: pinned to the
  // near edge rather than pushed off the far one.
  return Math.min(Math.max(value, lo), Math.max(lo, hi));
}

/**
 * Lay out the bubble beside its anchor (the statue tile's centre), clamped
 * inside the visible world. `textWidth`/`textHeight` are the measured text
 * after wrapping at {@link dialogBubbleWrapWidth} for the same view width.
 */
export function layoutDialogBubble(options: {
  view: DialogBubbleView;
  anchorX: number;
  anchorY: number;
  textWidth: number;
  textHeight: number;
}): DialogBubbleLayout {
  const { view, anchorX, anchorY } = options;
  const wrapWidth = dialogBubbleWrapWidth(view.width);
  const w = Math.min(
    dialogBubbleMaxWidth(view.width),
    Math.max(0, options.textWidth) + DIALOG_BUBBLE_PADDING * 2
  );
  const h = Math.max(0, options.textHeight) + DIALOG_BUBBLE_PADDING * 2;
  const x = clamp(
    anchorX - w / 2,
    view.x + DIALOG_BUBBLE_MARGIN,
    view.x + view.width - w - DIALOG_BUBBLE_MARGIN
  );
  const aboveY = anchorY - h - 10;
  const tailBelow = aboveY >= view.y + DIALOG_BUBBLE_MARGIN;
  const y = clamp(
    tailBelow ? aboveY : anchorY + 18,
    view.y + DIALOG_BUBBLE_MARGIN,
    view.y + view.height - h - DIALOG_BUBBLE_MARGIN
  );
  const tailX = clamp(anchorX - x, DIALOG_BUBBLE_PADDING, w - DIALOG_BUBBLE_PADDING);
  return { x, y, w, h, tailBelow, tailX, wrapWidth };
}
