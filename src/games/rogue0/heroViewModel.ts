import type BasicHero from './classes/basicHero';

type HeroStats = Pick<BasicHero, 'level' | 'xp' | 'strength' | 'healthPoints' |
  'maxHealthPoints' | 'hunger' | 'maxHunger' | 'hungerState' | 'gold' |
  'xpForNextLevel'>;

// Property names are replaced with icons; values read in a two-column grid.
export const STAT_ICONS = {
  strength: '⚔',
  level: '★',
  xp: '✦',
  hp: '♥',
  food: '☕',
  gold: '$',
} as const;

export type HeroStatCell = { icon: string; value: string };

/** Three rows of two cells: (Str | Hp), (Lv | Xp), (Food | Gold). */
export function heroStatRows(hero: HeroStats): HeroStatCell[][] {
  return [
    [
      { icon: STAT_ICONS.strength, value: `${hero.strength}` },
      { icon: STAT_ICONS.hp, value: `${hero.healthPoints}/${hero.maxHealthPoints}` },
    ],
    [
      { icon: STAT_ICONS.level, value: `${hero.level}` },
      { icon: STAT_ICONS.xp, value: `${hero.xp}/${hero.xpForNextLevel()}` },
    ],
    [
      { icon: STAT_ICONS.food, value: `${Math.ceil(hero.hunger)}/${hero.maxHunger} (${hero.hungerState})` },
      { icon: STAT_ICONS.gold, value: `${hero.gold}` },
    ],
  ];
}

// Read-only presentation: no Phaser objects or simulation mutations on heroes.
export function heroStatsText(hero: HeroStats): string {
  const rows = heroStatRows(hero);
  const leftWidth = Math.max(...rows.map(([left]) => left.icon.length + 1 + left.value.length));
  const format = (cell: HeroStatCell) => `${cell.icon} ${cell.value}`;
  return rows
    .map(([left, right]) => `${format(left).padEnd(leftWidth + 2)}${format(right)}`)
    .join('\n');
}

export function heroHudView(hero: Pick<HeroStats, 'healthPoints' | 'maxHealthPoints' | 'level' | 'hunger' | 'hungerState'>, floor: number) {
  return {
    healthFraction: Math.max(0, Math.min(1, hero.healthPoints / Math.max(1, hero.maxHealthPoints))),
    healthText: `${hero.healthPoints}/${hero.maxHealthPoints}`,
    heroStatus: `Lv ${hero.level} · Food ${Math.ceil(hero.hunger)} · ${hero.hungerState}`,
    floorStatus: `Floor ${floor}`,
  };
}

// One label for every place a remaining time is shown (status icon badge,
// icon tooltip, character modal). Curses and artifact auras never expire, so
// they read as ∞ instead of a misleading huge number.
export function statusDurationLabel(effect: { duration: number; manualExpiry?: boolean }): string {
  const infinite = effect.manualExpiry || effect.duration === Number.POSITIVE_INFINITY;
  return infinite ? "∞" : `${effect.duration}`;
}

// The HUD portrait shows the hero's own sprite, so it uses the same
// `spriteTextureKey`/`spriteFrame` the actor renders. With no hero yet it draws
// the base hero art rather than an unrelated atlas character.
type HeroSprite = Pick<BasicHero, 'spriteTextureKey' | 'spriteFrame'>;

export function heroPortrait(hero: HeroSprite | undefined): { textureKey: string; frame: number } {
  return {
    textureKey: hero?.spriteTextureKey ?? 'hero-color',
    frame: hero?.spriteFrame ?? 0,
  };
}
