import type BasicHero from './classes/basicHero';
import type { StatIconId } from './statIconTextures';

type SuppressionBonusHero = { suppressionDamageBonus?: () => number };

type HeroStats = Pick<BasicHero, 'level' | 'xp' | 'strength' | 'healthPoints' |
  'maxHealthPoints' | 'suppression' | 'maxSuppression' | 'suppressionState' | 'gold' |
  'xpForNextLevel'> & SuppressionBonusHero;

function suppressionDamageSuffix(hero: SuppressionBonusHero): string {
  const bonus = hero.suppressionDamageBonus?.() ?? 0;
  return bonus > 0 ? ` · +${bonus} dmg` : '';
}

// Property names are replaced with icons; values read in a two-column grid.
// The hero modal draws pixel icons (see statIconTextures); this Unicode map is
// for the plain-string form used by statsText().
export const STAT_ICONS: Record<StatIconId, string> = {
  strength: '⚔',
  level: '★',
  xp: '✦',
  hp: '♥',
  suppression: '🧪',
  gold: '$',
};

export type HeroStatCell = { icon: StatIconId; label: string; value: string };

/** Short property name shown next to each icon. */
export const STAT_CELL_LABELS: Record<StatIconId, string> = {
  strength: 'Str',
  level: 'Lv',
  xp: 'Xp',
  hp: 'Hp',
  suppression: 'Suppression',
  gold: 'Gold',
};

/** Three rows of two cells: (Str | Hp), (Lv | Xp), (Suppression | Gold). */
export function heroStatRows(hero: HeroStats): HeroStatCell[][] {
  const cell = (icon: StatIconId, value: string): HeroStatCell =>
    ({ icon, label: STAT_CELL_LABELS[icon], value });
  return [
    [
      cell('strength', `${hero.strength}`),
      cell('hp', `${hero.healthPoints}/${hero.maxHealthPoints}`),
    ],
    [
      cell('level', `${hero.level}`),
      cell('xp', `${hero.xp}/${hero.xpForNextLevel()}`),
    ],
    [
      cell('suppression', `${Math.ceil(hero.suppression)}/${hero.maxSuppression} (${hero.suppressionState})${suppressionDamageSuffix(hero)}`),
      cell('gold', `${hero.gold}`),
    ],
  ];
}

// Read-only presentation: no Phaser objects or simulation mutations on heroes.
export function heroStatsText(hero: HeroStats): string {
  const rows = heroStatRows(hero);
  const glyph = (cell: HeroStatCell) => `${STAT_ICONS[cell.icon]} ${cell.label} ${cell.value}`;
  const leftWidth = Math.max(...rows.map(([left]) => glyph(left).length));
  return rows
    .map(([left, right]) => `${glyph(left).padEnd(leftWidth + 2)}${glyph(right)}`)
    .join('\n');
}

export function heroHudView(hero: Pick<HeroStats, 'healthPoints' | 'maxHealthPoints' | 'level' | 'suppression' | 'suppressionState'> & SuppressionBonusHero, floor: number) {
  return {
    healthFraction: Math.max(0, Math.min(1, hero.healthPoints / Math.max(1, hero.maxHealthPoints))),
    healthText: `${hero.healthPoints}/${hero.maxHealthPoints}`,
    heroStatus: `Lv ${hero.level} · Suppression ${Math.ceil(hero.suppression)} · ${hero.suppressionState}${suppressionDamageSuffix(hero)}`,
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
