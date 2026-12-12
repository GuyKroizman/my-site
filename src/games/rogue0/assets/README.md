# Rogue0 image assets

All of rogue0's image files live here, grouped by category. Files are
imported by `scene0.ts` (Vite emits content-hashed URLs, so a changed image
can't be served stale from cache). Texture keys are unchanged by file
location: e.g.
`assets/weapons/falchion.png` loads as texture `weapon-falchion`.

| Folder | Contents | Loaded as |
| --- | --- | --- |
| `characters/` | `hero-color.png` | `hero-color` |
| `monsters/` | `brute`, `cultist`, `ghoul`, `goblin`, `quloptsh`, `skeleton` (`.png`) | texture named after the file |
| `weapons/` | `falchion.png`, `greatsword.png`, `greataxe.png` (tiers 3–5) | `weapon-falchion`, `weapon-greatsword`, `weapon-greataxe` |
| `armor/` | `cloth-armor.png`, `leather-armor.png`, `mail-armor.png`, `scale-armor.png`, `plate-armor.png` (tiers 1–5) | `armor-cloth`, `armor-leather`, `armor-mail`, `armor-scale`, `armor-plate` |
| `items/` | `ration.png`, `chalice-of-nutrition.png`, `fang-of-the-beast.png` | texture named after the file |
| `items/scrolls/` | `scroll.png` (unknown scroll) + `scroll_1.png`…`scroll_10.png`; matching `.aseprite` sources for `scroll` and `scroll_1`…`scroll_9` (`scroll_10` has no source file) | `unknown-scroll`, `scroll_1`…`scroll_10` |
| `terrain/` | `stone-tiles.png`, `crypt-tiles.png`, `sandstone-tiles.png`, `crystal-tiles.png`, `volcanic-tiles.png` (one 16px spritesheet per dungeon theme), `tall-grass-0.png`…`tall-grass-2.png` | `<theme>-tiles`, `tall-grass-<n>` |
| `scenes/` | `shop.png` (store background) | `shop-background` |

Notes:

- **Scroll glyphs** are a shuffled appearance pool, so they use neutral
  numbered names (`scroll_1`…`scroll_10`) — never name a file after a scroll
  type. New glyphs need an import + entry in `scrollArtUrls` in `scene0.ts`
  and a listing in `SCROLL_APPEARANCES` in `entity.ts` (explicit imports,
  not `import.meta.glob`, so the node test loader can still evaluate
  `scene0.ts`).
- **Procedural textures are not files.** Potions, rings, wands, chests,
  traps, water/ice/chasm, status icons, several monsters (wraith, boss,
  elementals, frog, flies, …) and weapon tiers 1–2 are drawn in code
  (`*Textures.ts` / `*Visuals.ts` next to the game code) and generated at
  runtime. Only real PNG art belongs in this folder.
- **`.aseprite` sources** sit next to their exported PNGs and are not
  shipped: Vite only emits files that are imported, and nothing imports
  them. (They previously sat in `public/rogue0/items/`, where they were
  deployed verbatim.)
- To add art: drop the PNG in the matching subfolder, import it at the top
  of `scene0.ts`, and load it in `preload()` under its texture key. New
  categories get a new subfolder plus a row in the table above.
