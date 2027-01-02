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
| `weapons/` | `dagger.png`, `shortsword.png`, `falchion.png`, `greatsword.png`, `greataxe.png` (tiers 1–5) | `weapon-<filename without extension>` |
| `armor/` | `cloth-armor.png`, `leather-armor.png`, `mail-armor.png`, `scale-armor.png`, `plate-armor.png` (tiers 1–5) | `armor-cloth`, `armor-leather`, `armor-mail`, `armor-scale`, `armor-plate` |
| `items/` | `antidote.png`, `chalice-of-nutrition.png`, `fang-of-the-beast.png` | texture named after the file |
| `items/scrolls/` | `scroll.png` (unknown scroll) + `scroll_1.png`…`scroll_11.png` (32×32) | `unknown-scroll`, `scroll_1`…`scroll_11` |
| `icons/` | `status-icons.png` (24×648 sheet: one 24px frame per effect in `STATUS_ICON_IDS` order, unknown frame last), `stat-icons.png` (24×144 sheet: strength, level, xp, hp, suppression = antidote artwork, gold = pile-of-coins artwork) | `status-icons`, `stat-icons` (spritesheets) |
| `terrain/` | `stone-tiles.png`, `crypt-tiles.png`, `sandstone-tiles.png`, `crystal-tiles.png`, `volcanic-tiles.png` (32px frames for every theme), `tall-grass-0.png`…`tall-grass-2.png` | `<theme>-tiles`, `tall-grass-<n>` |
| `scenes/` | `shop.png` (store background) | `shop-background` |
| `audio/deaths/` | `skeleton-death.ogg`, `flask-burst.ogg` (monster death clips) | preloaded by `loadSfxBuffers` in `scene0.ts`, keys listed in `deathSounds.ts` |

Notes:
- The hero and all PNG monsters use 32×44 artwork displayed at 16×22. Keep the skeleton fragment rectangles aligned when editing. Tall grass uses 32×48 art displayed at 16×24. Terrain frames are floor, wall, then three floor variants with 1px spacing.

- **Scroll glyphs** are a shuffled appearance pool, so they use neutral
  numbered names (`scroll_1`…`scroll_11`) — never name a file after a scroll
  type. New glyphs need an import + entry in `scrollArtUrls` in `scene0.ts`
  and a listing in `SCROLL_APPEARANCES` in `entity.ts` (explicit imports,
  not `import.meta.glob`, so the node test loader can still evaluate
  `scene0.ts`).
- **Some textures are still procedural.** Potions, rings, wands, chests,
  traps, water/ice/chasm and several monsters (wraith, boss, elementals, frog,
  flies, …) are drawn in code (`*Textures.ts` /
  `*Visuals.ts` next to the game code) and generated at runtime. The
  status/stat icon sheets above are real PNG files now — edit them
  directly (e.g. in LibreSprite) keeping sheet size and frame order; the
  matching `statusIconTextures.ts` / `statIconTextures.ts` modules only
  carry the frame order and lookup.
- **No `.aseprite` sources are kept in the project.** The exported PNGs
  above are the artwork; edit the PNGs directly in GIMP or LibreSprite.
  For weapons and armor, keep the 32×32 canvas and export as 8-bit RGBA
  with a transparent background.
- To add art: drop the PNG in the matching subfolder, import it at the top
  of `scene0.ts`, and load it in `preload()` under its texture key. New
  categories get a new subfolder plus a row in the table above.
