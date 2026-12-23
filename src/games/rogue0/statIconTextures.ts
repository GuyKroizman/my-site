// Hero character-modal stat icons.
//
// The artwork is a real image file, `assets/icons/stat-icons.png`: a
// 24px-wide vertical sheet with one 24x24 frame per stat, top to bottom
// in STAT_ICON_IDS order (the food frame is the ration artwork and the
// gold frame is a pile of coins). It is loaded as a Phaser spritesheet in
// scene0.preload() under STAT_ICON_TEXTURE. Edit the PNG itself (e.g. in
// LibreSprite) while keeping the sheet size and frame order.
//
// A popup (see ui.ts stat popup) explains what each icon means.

export const STAT_ICON_TEXTURE = 'stat-icons';

/** One frame per hero stat, in frame order. */
export const STAT_ICON_IDS = ['strength', 'level', 'xp', 'hp', 'food', 'gold'] as const;
export type StatIconId = typeof STAT_ICON_IDS[number];

export const STAT_ICON_SIZE = 24;

/** Frame index for a stat id. */
export function statIconFrame(id: StatIconId): number {
  return STAT_ICON_IDS.indexOf(id);
}

/** Short name shown in the popup title. */
export const STAT_LABELS: Record<StatIconId, string> = {
  strength: 'Strength',
  level: 'Level',
  xp: 'Experience',
  hp: 'Health',
  food: 'Food',
  gold: 'Gold',
};

/** One-line explanation shown in the popup. */
export const STAT_EXPLANATIONS: Record<StatIconId, string> = {
  strength:
    'Strength (Str). Meets armor and weapon strength requirements. Each missing ' +
    'point slows weapons and movement and weakens accuracy and evasion.',
  level:
    'Level (Lv). Rising in level grants +5 max HP, +1 attack, and one talent ' +
    'point per level from level 2.',
  xp:
    'Experience (Xp). Current XP toward the next level; the number after the ' +
    'slash is what is needed to level up.',
  hp:
    'Health (Hp). Current HP out of maximum HP. At 0 you die; Fed heroes ' +
    'naturally regenerate health over time.',
  food:
    'Food. Hunger out of maximum. Fed (30–100) regenerates HP, Hungry (above ' +
    '0, below 30) stops natural healing, Starving (0) drains HP and stops ' +
    'passive healing. Eat rations.',
  gold:
    'Gold. Currency earned from loot and used to buy from shops.',
};
