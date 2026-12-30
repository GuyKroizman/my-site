// Dungeon-reliquary background for the intro: a compound montage of pixel-art
// dungeon artifacts — monsters, ghosts, skeletons, potions, scrolls, impressive
// swords, wall shackles, torches, keys and gems — arranged as a wall of
// trophies. Each element is its own sprite; the composition is a collection of
// individual artifacts, not a scene. Pure inline SVG + CSS; no asset loading.

import type { ReactNode } from 'react'
import menuArtUrl from '../../games/rogue0/assets/scenes/game-menu.png'

function PixelArt({
  art,
  colors,
  pixel = 1,
}: {
  art: string[]
  colors: Record<string, string>
  pixel?: number
}) {
  const cells: ReactNode[] = []
  art.forEach((row, y) => {
    Array.from(row).forEach((ch, x) => {
      const fill = colors[ch]
      if (!fill) return
      cells.push(
        <rect
          key={`${x}-${y}`}
          x={x * pixel}
          y={y * pixel}
          width={pixel}
          height={pixel}
          fill={fill}
        />,
      )
    })
  })
  return <g>{cells}</g>
}

type Sprite = {
  art: string[]
  colors: Record<string, string>
  w: number
  h: number
}

const SPRITES: Record<string, Sprite> = {
  ghost: {
    art: [
      '................',
      '....XXXXXXXX....',
      '...XXXXXXXXXX...',
      '..XXXXXXXXXXXX..',
      '..XKKXXXXXXKKX..',
      '..XKKXXXXXXKKX..',
      '..XXXXXXXXXXXX..',
      '..XXXKKKKKKXXX..',
      '..XXXXXXXXXXXX..',
      '..XXXXXXXXXXXX..',
      '..XXX.XXXX.XXX..',
      '..XXX.XXXX.XXX..',
      '..XX..XXXX..XX..',
      '..X....XX....X..',
      '................',
      '................',
    ],
    colors: { X: '#e9e6f2', K: '#14100a' },
    w: 16,
    h: 16,
  },
  skull: {
    art: [
      '................',
      '................',
      '....XXXXXXXX....',
      '..XXXXXXXXXXXX..',
      '..XXXXXXXXXXXX..',
      '..XXXXXXXXXXXX..',
      '.XKKXXXXXXXXKKX.',
      '.XKKXXXXXXXXKKX.',
      '..XXXXXXXXXXXX..',
      '...XXXXKKXXXX...',
      '..XXXXXXXXXXXX..',
      '...XXKXXXXKXX...',
      '...XKXXXXXXKX...',
      '..XXXXXXXXXXXX..',
      '...XXXXXXXXXX...',
      '................',
    ],
    colors: { X: '#ece4d4', K: '#14100a' },
    w: 16,
    h: 16,
  },
  demon: {
    art: [
      '.O............O.',
      '.OO..........OO.',
      '..OO........OO..',
      '..RRRRRRRRRRRR..',
      '.RRRRRRRRRRRRRR.',
      '.RYYRRRRRRRRYYR.',
      '.RYYRRRRRRRRYYR.',
      '.RRRRRRRRRRRRRR.',
      '..RRKKKKKKKKRR..',
      '..RKKRRRRRRKKR..',
      '...RRRRRRRRRR...',
      '...RRRRRRRRRR...',
      '..RRR.RRRR.RRR..',
      '................',
      '................',
      '................',
    ],
    colors: { O: '#e6d8b8', R: '#c13a2e', Y: '#ffd75e', K: '#14100a' },
    w: 16,
    h: 16,
  },
  potion: {
    art: [
      '...CC...',
      '..CCCC..',
      '..XXXX..',
      '..XLLX..',
      '..XLLX..',
      '.hXLLXX.',
      '.hXLLXX.',
      '.XXXXXX.',
      '.XLLLLX.',
      '.XLLLLX.',
      '.XXXXXX.',
    ],
    colors: { C: '#9a7b4f', X: '#7fb0c4', h: '#eaf6f9', L: '#e04a3a' },
    w: 8,
    h: 11,
  },
  potionGreen: {
    art: [
      '...CC...',
      '..CCCC..',
      '..XXXX..',
      '..XLLX..',
      '..XLLX..',
      '.hXLLXX.',
      '.hXLLXX.',
      '.XXXXXX.',
      '.XLLLLX.',
      '.XLLLLX.',
      '.XXXXXX.',
    ],
    colors: { C: '#9a7b4f', X: '#7fb0c4', h: '#eaf6f9', L: '#6cc24a' },
    w: 8,
    h: 11,
  },
  scroll: {
    art: [
      '............',
      '..XXXXXXXX..',
      '.XPPPPPPPPX.',
      '.XPPddddPPX.',
      '.XPPddddPPX.',
      '..XXXXXXXX..',
      '...RR..RR...',
      '............',
    ],
    colors: { X: '#b98a3e', P: '#ece4d4', d: '#8a7450', R: '#e04a3a' },
    w: 12,
    h: 8,
  },
  sword: {
    art: [
      '.......SS.......',
      '.......SS.......',
      '......SSSS......',
      '......SSSS......',
      '......SHSS......',
      '......SSSS......',
      '.....SSSSSS.....',
      '.....SSSSSS.....',
      '....SSSSSSSS....',
      '....SSSSSSSS....',
      '...GGGRRGGGGG...',
      '...GGGGGGGGGG...',
      '.......PP.......',
      '.......PP.......',
      '......GGGG......',
      '.......GG.......',
    ],
    colors: { S: '#c9d2e0', H: '#f0f6ff', G: '#f0b429', R: '#e04a3a', P: '#6b4f2f' },
    w: 16,
    h: 16,
  },
  shackle: {
    art: [
      '...SSSS.......',
      '..S....S......',
      '.S......S.....',
      '.S......S.....',
      '..S....S......',
      '...ssss.......',
      '.......SSS....',
      '......s...S...',
      '......s...S...',
      '.......sss....',
    ],
    colors: { S: '#9aa0b0', s: '#565b66' },
    w: 14,
    h: 10,
  },
  torch: {
    art: [
      '...FF...',
      '..FFFF..',
      '..FFFF..',
      '..FYYF..',
      '...YY...',
      '...TT...',
      '...TT...',
      '...TT...',
      '...TT...',
      '...TT...',
      '...TT...',
      '...TT...',
      '..TTTT..',
      '..TTTT..',
    ],
    colors: { F: '#e0762e', Y: '#ffd75e', T: '#7a5a30' },
    w: 8,
    h: 14,
  },
  key: {
    art: [
      '....GGGG....',
      '...G....G...',
      '...G....G...',
      '...GGGGGG...',
      '......G.....',
      '......G.....',
      '.....GGG....',
      '....G.G.....',
    ],
    colors: { G: '#f0b429' },
    w: 12,
    h: 8,
  },
  gem: {
    art: [
      '...RR...',
      '..RhhR..',
      '.RhRRhR.',
      '.RRRRRR.',
      '.RhRRhR.',
      '..RhhR..',
      '...RR...',
      '........',
    ],
    colors: { R: '#e04a3a', h: '#ff9a8a' },
    w: 8,
    h: 8,
  },
  shield: {
    art: [
      '....SSSS....',
      '..SSSSSSSS..',
      '.SSSSGGSSSS.',
      '.SSSSGGSSSS.',
      '.SSGGGGGGSS.',
      '.SSSSGGSSSS.',
      '.SSSSGGSSSS.',
      '.SSSSGGSSSS.',
      '.SSSSGGSSSS.',
      '..SSSSGGSS..',
      '..SSSSSSSS..',
      '...SSSSSS...',
      '....SSSS....',
      '....SSSS....',
    ],
    colors: { S: '#7f8ea8', G: '#f0b429' },
    w: 12,
    h: 14,
  },
}

type Placement = {
  name: keyof typeof SPRITES
  x: number
  y: number
  s?: number
  flipH?: boolean
  flipV?: boolean
  o?: number
  anim?: string
  glow?: string
}

// Center (x 96–224, y 28–108) is left clear for the title; the montage frames
// it on all sides like a wall of trophies. Scales stay integral for crispness.
const PLACEMENTS: Placement[] = [
  // Centerpiece swords, top and bottom.
  { name: 'sword', x: 144, y: 2, s: 2, glow: 'r0-glow-gold' },
  { name: 'sword', x: 144, y: 146, s: 2, flipV: true, glow: 'r0-glow-gold' },

  // Torches in the corners.
  { name: 'torch', x: 6, y: 8, s: 2, glow: 'r0-glow-orange' },
  { name: 'torch', x: 298, y: 8, s: 2, flipH: true, glow: 'r0-glow-orange' },
  { name: 'torch', x: 6, y: 144, s: 2, glow: 'r0-glow-orange' },
  { name: 'torch', x: 298, y: 144, s: 2, flipH: true, glow: 'r0-glow-orange' },

  // Floating ghosts along the flanks.
  { name: 'ghost', x: 26, y: 28, s: 2, anim: 'rogue0-float-a', o: 0.9, glow: 'r0-glow-white' },
  { name: 'ghost', x: 262, y: 28, s: 2, flipH: true, anim: 'rogue0-float-b', o: 0.9, glow: 'r0-glow-white' },

  // Horned monsters guarding the sides.
  { name: 'demon', x: 10, y: 78, s: 2 },
  { name: 'demon', x: 278, y: 78, s: 2, flipH: true },

  // Skulls and shields framing the lower flanks.
  { name: 'skull', x: 22, y: 122, s: 2 },
  { name: 'skull', x: 266, y: 122, s: 2, flipH: true },
  { name: 'shield', x: 40, y: 150, s: 2 },
  { name: 'shield', x: 260, y: 150, s: 2, flipH: true },

  // Wall shackles and chain.
  { name: 'shackle', x: 12, y: 40, s: 2 },
  { name: 'shackle', x: 280, y: 40, s: 2, flipH: true },

  // Potions (red and green) near the top corners.
  { name: 'potion', x: 60, y: 14, s: 2, o: 0.95 },
  { name: 'potionGreen', x: 246, y: 14, s: 2, flipH: true, o: 0.95 },

  // Scrolls lower down the flanks.
  { name: 'scroll', x: 66, y: 96, s: 2 },
  { name: 'scroll', x: 226, y: 96, s: 2, flipH: true },

  // Keys scattered near the bottom.
  { name: 'key', x: 50, y: 138, s: 2, o: 0.9 },
  { name: 'key', x: 244, y: 138, s: 2, flipH: true, o: 0.9 },

  // Small gems twinkling around the frame.
  { name: 'gem', x: 118, y: 10, s: 1, anim: 'rogue0-twinkle', glow: 'r0-glow-red' },
  { name: 'gem', x: 186, y: 10, s: 1, anim: 'rogue0-twinkle-b', glow: 'r0-glow-red' },
  { name: 'gem', x: 108, y: 128, s: 1, anim: 'rogue0-twinkle-b', glow: 'r0-glow-red' },
  { name: 'gem', x: 204, y: 128, s: 1, anim: 'rogue0-twinkle', glow: 'r0-glow-red' },

  // Small scrolls flanking the title space.
  { name: 'scroll', x: 118, y: 66, s: 1, o: 0.85 },
  { name: 'scroll', x: 178, y: 66, s: 1, flipH: true, o: 0.85 },

  // Small potions low, near the title's feet.
  { name: 'potionGreen', x: 124, y: 132, s: 1, o: 0.85 },
  { name: 'potion', x: 180, y: 132, s: 1, flipH: true, o: 0.85 },

  // Small skulls top-left and top-right of the title.
  { name: 'skull', x: 128, y: 30, s: 1, o: 0.8 },
  { name: 'skull', x: 174, y: 30, s: 1, flipH: true, o: 0.8 },
]

function spriteTransform(p: Placement, sprite: Sprite): string {
  const s = p.s ?? 1
  const w = sprite.w * s
  const h = sprite.h * s
  if (p.flipH && p.flipV) return `translate(${p.x + w} ${p.y + h}) scale(${-s} ${-s})`
  if (p.flipH) return `translate(${p.x + w} ${p.y}) scale(${-s} ${s})`
  if (p.flipV) return `translate(${p.x} ${p.y + h}) scale(${s} ${-s})`
  return `translate(${p.x} ${p.y}) scale(${s})`
}

const GLOW_COLORS: Record<string, string> = {
  'r0-glow-gold': '#f0b429',
  'r0-glow-red': '#e04a3a',
  'r0-glow-orange': '#e0762e',
  'r0-glow-white': '#e9e6f2',
}

export default function NightScene() {
  return (
    <div className="rogue0-night" aria-hidden="true">
      <div
        className="rogue0-menu-art"
        style={{ backgroundImage: `url(${menuArtUrl})` }}
      />
      <svg
        className="rogue0-night-svg"
        viewBox="0 0 320 180"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        focusable="false"
      >
        <defs>
          <pattern id="r0-bricks" width="32" height="16" patternUnits="userSpaceOnUse">
            <path
              d="M0 8 H32 M16 0 V8 M0 8 V16 M32 8 V16 M0 0 H16 M16 8 H32"
              fill="none"
              stroke="#e8e1d5"
              strokeOpacity="0.05"
              strokeWidth="1"
            />
          </pattern>
          {Object.entries(GLOW_COLORS).map(([id, color]) => (
            <radialGradient id={id} key={id}>
              <stop offset="0" stopColor={color} stopOpacity="0.55" />
              <stop offset="0.6" stopColor={color} stopOpacity="0.16" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>

        {/* Faint stonework backdrop. */}
        <rect width="320" height="180" fill="url(#r0-bricks)" />

        {/* The montage: each artifact is its own sprite. */}
        {PLACEMENTS.map((p, i) => {
          const sprite = SPRITES[p.name]
          return (
            <g key={i} transform={spriteTransform(p, sprite)} opacity={p.o ?? 1}>
              {p.glow && (
                <g className={p.anim === 'rogue0-twinkle' || p.anim === 'rogue0-twinkle-b' ? p.anim : 'rogue0-glow-pulse'}>
                  <circle
                    cx={sprite.w / 2}
                    cy={sprite.h / 2}
                    r={Math.max(sprite.w, sprite.h) * 0.7}
                    fill={`url(#${p.glow})`}
                  />
                </g>
              )}
              <g className={p.anim}>
                <PixelArt art={sprite.art} colors={sprite.colors} />
              </g>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
