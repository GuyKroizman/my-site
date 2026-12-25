import StoneOfBlink from "./items/stoneOfBlink";
import StoneOfDetectCurse from "./items/stoneOfDetectCurse";
import StoneOfInfusion from "./items/stoneOfInfusion";
import StoneOfSwap from "./items/stoneOfSwap";
import type { Entity } from "./entity";
import type { GameContext } from "./context";

// Each tall-grass tile the hero tramples has one independent roll. Twelve
// percent keeps glyph stones a discovery rather than a supply, while a floor's
// several grass patches still give the mechanic a chance to appear.
export const GLYPH_STONE_TRAMPLE_CHANCE = 0.12;

// The infuse stone is much rarer than Blink or Detect Curse. It shares the
// 12% trample roll, but takes only this share (0.24% per grass tile).
export const INFUSE_STONE_SHARE = 0.02;

// Swap is a strong escape-and-reposition trick, so it is rarer than the two
// everyday utility stones: the tail share of finds (1.2% per grass tile),
// while Detect Curse takes 39% of what is found.
export const SWAP_STONE_SHARE = 0.1;

// Blink was the commonest find (49% of finds, 5.88% per grass tile). It is now
// cut to the same 10% share as Swap (1.2% per tile), an ~80% reduction. The
// freed share finds nothing rather than being handed to the other stones:
// Detect Curse keeps its former 39% share in its former slice of the kind
// roll, so its per-tile chance (4.68%) — like Infuse's and Swap's — is
// unchanged. Rolls between Blink's shrunken slice and Detect Curse's find
// nothing, so a passed trample roll now yields a stone only 61% of the time.
export const BLINK_STONE_SHARE = 0.1;
export const DETECT_CURSE_STONE_SHARE = 0.39;

export type GlyphStoneKind = "blink" | "detect-curse" | "infuse" | "swap";

// Two random draws: first whether grass hides anything, then which rune. Kept
// separate from Entity construction so the odds are testable without Phaser.
export function rollGlyphStoneKind(
  random: () => number = Math.random
): GlyphStoneKind | undefined {
  if (random() >= GLYPH_STONE_TRAMPLE_CHANCE) return undefined;
  const kindRoll = random();
  if (kindRoll < INFUSE_STONE_SHARE) return "infuse";
  if (kindRoll < INFUSE_STONE_SHARE + BLINK_STONE_SHARE) return "blink";
  if (kindRoll >= 1 - SWAP_STONE_SHARE) return "swap";
  // Detect Curse keeps its former slice below Swap; rolls between Blink's
  // shrunken slice and that slice find nothing.
  return kindRoll >= 1 - SWAP_STONE_SHARE - DETECT_CURSE_STONE_SHARE
    ? "detect-curse"
    : undefined;
}

export function createGlyphStone(
  context: GameContext,
  kind: GlyphStoneKind,
  x?: number,
  y?: number
): Entity {
  if (kind === "blink") return new StoneOfBlink(context, x, y);
  if (kind === "infuse") return new StoneOfInfusion(context, x, y);
  if (kind === "swap") return new StoneOfSwap(context, x, y);
  return new StoneOfDetectCurse(context, x, y);
}

// The find stays on the trampled tile instead of jumping into the backpack. The
// hero is standing on that tile, so the normal walk-onto-item pickup applies
// once they step off and back; a full backpack needs no special case.
export function dropTrampledGlyphStone(
  context: GameContext,
  x: number,
  y: number,
  random: () => number = Math.random
): Entity | undefined {
  const kind = rollGlyphStoneKind(random);
  if (!kind) return undefined;
  const stone = createGlyphStone(context, kind, x, y);
  context.entities.push(stone);
  return stone;
}
