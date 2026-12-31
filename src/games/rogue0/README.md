
Implementation of the game from the book [Roguelike Development with JavaScript](https://link.springer.com/book/10.1007/978-1-4842-6059-3) 

Deployed [here](https://hidden-smoke-7075.fly.dev/games/rogue0/rogue0)

## Sound effects

Run `npm run dev` and open `/sound-test.html` to audition new or existing
sounds alone or in sequence. Try a fixed playback rate to compare levels,
or switch the sampled effects to their procedural backups. All level
changes are preview-only. The page is also built for production but unlisted.

`context.onSound` sends cues to the scene. Pass a tile for world interactions;
actor effects use actor visibility instead. `soundCues.ts` defines the mono
synthesis layers and peak levels. Run `node scripts/render-rogue0-sounds.mjs`
(with ffmpeg) to rebuild the OGG files after editing a sampled cue. The game
uses the shorter procedural version until decoding finishes or if it fails.

## Development boundaries

- `combat.ts` resolves attack attempts and rolls damage. `combatApplication.ts`
  owns successful-hit application: damage, invisibility, shock-water contact,
  statuses, victim reactions and death cleanup. Normal attacks and wands use
  it. Thrown objects are not attacks: only consumables splash their contents
  onto a target, and a thrown weapon, armour or tool never rolls damage.
  Presentation/curse/arc hooks remain explicit;
  this extraction does not change which attack kinds trigger weapon curses or
  physical-hit reactions. Damage overrides and bonus damage are parameters,
  not temporary replacements of hero methods/stats.
- `inventory.ts` owns pickup/stacking, equipment, dropping, removal, curse
  cleansing and backpack sorting (by type, then by player-visible name, so it
  cannot leak an unidentified item's true name, level or curse). It imports
  only types; `heroInventory.ts` supplies runtime effects, logging and
  presentation. `BasicHero` delegates through its existing methods,
  while equipment/backpack/quickslot fields stay on the hero so v1 save layout
  and reference identity are unchanged. No controller is stored in saves.
- `itemPresentation.ts` handles shared dropped/thrown-item sprites and cleanup.
  `heroViewModel.ts` formats status/health displays without Phaser or mutation.
  The active `ui.ts` HUD reads current state each frame; the uncalled legacy
  sidebar and its `createUI`/`refreshUI` machinery have been removed from heroes.
  Item changes no longer call into hero-owned UI objects.
- `heroInput.ts` routes keyboard/touch input and owns runtime subscriptions.
  Rebinding a hero is idempotent; scene shutdown detaches its handlers without
  removing other listeners. `heroNavigation.ts` owns manual/automatic movement
  policy, threat interruption, starvation checks and chasm confirmations.
  `heroTargeting.ts` owns inspect/aim modes and visible wand-target selection.
  These modules take explicit services/actors and import no Phaser runtime.
  `heroControls.ts` caches runtime wiring by run context, including its terrain
  readers, and `HeroControlHost` defines the hero facade. Queues, pursuit and
  aiming state are still reset on browser load; no controller object is saved
  and no new save ID is introduced. Projectile impact and
  terrain/scheduler execution remain outside these input modules.
- `turnManager.ts` exports a renderer-independent `TurnManager` class with
  explicit effect/logging services. Each `Scene0` owns its own scheduler clock,
  next upkeep tick and known-actor set; there is no active scheduler singleton.
  Floor travel preserves that scene's clock. Resume installs saved time/tick,
  rebuilds actor membership, then restores exact deadlines/readiness. The v1
  save fields stay unchanged; scheduler instances and services are not saved.
- `terrain.ts` owns independent active-floor overlays. `terrainFor(context)`
  associates a stable store with each run through a weak runtime-only registry;
  there is no active-run pointer or shared feature map. `tiles.ts` now contains
  only types and presentation. Floor snapshots copy feature records both ways
  and retain the v1 format, including legacy reusable teleport traps.
  Visibility helpers take an explicit optional terrain argument (omitting it
  means a bare map). AI, combat, gas, hero controls, movement and scene rendering
  use the owner's overlay; spawn selection also takes terrain explicitly.
  Dungeon maps, path grids, layers and callbacks are still singleton-owned, so
  this is not yet support for two complete rendered games side by side.
- `runPersistence.ts` owns typed floor/run snapshots, decoding, validation and
  v1 compatibility repairs. `Scene0` still owns Phaser lifecycle, checkpoint
  timing, rendering and floor transitions. Restoring actors must not rerun
  constructors or reapply status bonuses.
- `saveRegistry.ts` is an explicit table of **permanent wire IDs**. Existing
  path-looking IDs are historical constants, not computed filenames. Moving a
  class changes its import, never its ID. Keep aliases for older saves; give new
  classes semantic IDs.
- `scripts/lib/rogue0-logic-loader.mjs` is the shared compatibility harness for
  isolated suites that still inject fakes. It uses Rolldown's parser (also used
  by the startup cycle check) to remove static imports, then esbuild to compile
  the module to CommonJS. Neither needs the TypeScript compiler API. Compiled
  source is cached per process, but each evaluation gets fresh module state and
  injected dependencies; editing source invalidates the cache. It is not an
  integration test.
  New renderer-independent boundary tests import complete modules normally.
  These tests use native TypeScript imports (Node 22.18+ or Node 24+).

Run `npm run test:rogue0` for all headless suites, or
`npm run test:rogue0:combat` for the shared combat pipeline and
`npm run test:rogue0:inventory` for the inventory, item presentation and HUD view
boundaries. `npm run test:rogue0:controls` covers input lifecycle, buffering,
movement costs, pursuit, starvation/chasm safety and targeting.
`npm run test:rogue0:monsters` covers the full monster roster, and
`npm run test:rogue0:deadly-frog` covers its damage/death gas, poison immunity,
art, depth-gated spawns and save wiring.
`npm run test:rogue0:scheduler` covers interleaved runs, reset/resume deadlines,
actor membership, fractional terrain/effect events, item upkeep, pauses and the
per-frame event budget. All scheduler tests (including the legacy movement,
monster, item, gas and frost suites) now import the complete module directly.
`npm run test:rogue0:terrain-core` covers independent overlays over the same base
map, FOV/LOS, grass cover, optical overrides, grid/spawn filtering, trap policies,
and detached save snapshots. It imports complete production modules directly.
Legacy terrain/FOV fixtures also use those modules through the compatibility
adapter; the log, monster, swarm and progression suites now share its AST loader.
Test history is appended automatically.

Further incremental work: separate projectile resolution and scene rendering,
migrate more isolated fixtures to native imports, and move dungeon map/grid/layer
and terrain-change callbacks to run-owned state. Save
field selection also remains graph-based; changes to persisted fields still
need compatibility handling.

## Maintaining the tests

Use focused suites while editing, then the full suite before finishing:

```bash
npm run test:rogue0 -- --list                 # discover suites, no execution
npm run test:rogue0 -- movement vision        # exact suite names; no hidden dependency selection
npm run test:rogue0 -- save frost-potion      # focused run, includes startup timing
npm run test:rogue0:store                    # store group
npm run test:rogue0                          # all suites, each in its own process
npm run test:rogue0 -- --fail-fast            # optional; default reports all failures
npm run test:rogue0:history -- --summary
```

The runner discovers `scripts/test-rogue0-*.mjs`, rejects unknown names before
running anything, never retries a failure, and exits nonzero if any selected
suite fails. It logs one result per process, including syntax/import failures
before test initialization. `test-tooling` verifies selection, logging and
classification with isolated, explicitly labelled verification fixtures.

`logs/rogue0-tests.jsonl` retains suite results. New runner results include a
`runId`, `batchId` and `timingScope: "process"` (startup/imports included).
`logs/rogue0-test-batches.jsonl` records elapsed batch wall time and per-suite
results, including failures and suites not reached with `--fail-fast`. Batch
timing starts inside the runner; it excludes npm/runner startup. Existing
single-suite npm shortcuts and direct `node scripts/test-rogue0-….mjs` commands
still log in-process timings. Those and older history exclude static imports;
do not sum them to estimate command wall time. Killing the runner itself can
prevent final records from being written.

To record a diagnosed failure, use its ID from the runner output or full history:

```bash
npm run test:rogue0:history -- classify <failure-id> test-bug "Incorrect fixture; corrected its expected state."
```

Categories are `game-bug`, `test-bug`, `environment`, `intended-change`, and
`unknown`. Include evidence and the resolution, or say explicitly that it is
not yet fixed. Classifications append to
`logs/rogue0-test-classifications.jsonl`; correcting one appends another record,
with the latest annotation used for reports. The original failure is never
rewritten, removed, or converted to a pass. Older records get stable IDs without
migration. Undiagnosed history stays unclassified rather than being guessed
from exception types. All three history files are local and git-ignored.

- Keep regressions for player-visible behavior, state ownership, save compatibility
  and rendering lifecycle. A suite with no recorded failures is not automatically
  redundant; history counts executions, not unique bugs or coverage.
- Import production modules directly when they work without Phaser. The hero
  animation/status overlays, wand projectile visuals, dungeon theme and found
  upgrade rules do this; use the shared AST loader only for legacy fake-boundary
  tests. Neither those fakes nor source-text smoke checks prove browser wiring.
- Prefer rendered output and state assertions to matching source text. Inventory
  and quickslot suites check actual icon texture/frame/tint; item-upgrades owns
  floor item presentation, not duplicate UI source checks.
- For weighted choices, test exact boundaries against independently specified
  expected outcomes rather than copying production weights or sampling thousands
  of rolls. Chest rewards cover every slot; opening behavior runs once per reward
  category. Found-upgrade cases assert weapon and armor classes separately.
- Run `npm run test:rogue0` after changes. For deliberate broken-code checks, set
  `ROGUE0_TEST_PURPOSE=mutation` (or `verification`) and keep the appended history.
  Real browser reload/Continue and Phaser scene lifecycle are not covered by
  these headless suites; check those manually when changing save/resume wiring.

## Browser saves

One run is autosaved in this browser's local storage (`rogue0.run.v2`). The title
screen offers **Continue** when a save exists, or **New Game** and hero selection.
Choosing a new hero replaces the old run; cancelling the selection keeps it.
The game menu's **← back** button returns to Rogue0's own start screen (the
in-game menu, not the site home) and flushes the same checkpoint, so it then
offers **Continue**. Only the start screen's **← back to home** link leaves the
game. Death and victory clear the run.

Saves retain the hero, inventory/equipment/quickslot references, upgrades, talents,
identified consumables and shuffled appearances, active status effects, scheduler
clock/deadlines, and every visited floor (map, terrain, explored cells, enemies,
loot and gas). No time elapses while the game is closed. UI dialogs, targeting
and buffered movement are deliberately not resumed.

The scene checkpoints completed actions, checks free inventory/UI changes every
250ms, and flushes on page hide, backgrounding and navigation. If a browser is
closed mid-animation, the last complete checkpoint is used rather than a partial
attack or item drop. Save data uses versioned, permanent class IDs (retaining all historical
file/export IDs), not minified class names or executable code. Effects restore their local callbacks
without reapplying stat bonuses. Storage failures display a warning and retain
the previous save; invalid/incompatible saves offer a new-game recovery path.
Clearing site data removes the save. Saves are local, not account/cloud synced;
play a run in one tab at a time.

Regression tests: `npm run test:rogue0:save` (also in `npm run test:rogue0`).

## Floor 0 — the laboratory

New runs begin unarmed at 30/100 Suppression. The cell bars slide aside
without spending a turn. Tap the scientist in the white coat or walk into
them to talk. Finishing or skipping the conversation grants the identified
tier-1 dagger once. The hero number counts tracked runs including this one;
Continue keeps the same number. The lab has no encounters, reinforcements or
random loot. Its stairs lead to the ordinary floor 1 and work both ways.

## Treasure chests and mimics

Newly generated dungeon floors (1–25) contain two real treasure chests (separate from the mimic
encounter on floors 2+). Walk into a chest using movement keys, or tap it to walk
over and open it. Opening takes one use-action turn without moving the hero;
its reward appears on the floor for normal pickup, even if the backpack is full.
Chests cannot be carried. Each chest contains gold, an antidote, a healing potion,
or floor-tier equipment, rolled once when the chest is generated. Equipment is
uncommon: gold takes twelve of eighteen rolls, antidotes four, the rare Potion of
Healing a single roll, and armor the final roll. Chests never contain a weapon.
Contents and opened state persist through travel and browser saves. Previously
visited floors are not repopulated with new chests.

## Healing potions and swarms of flies

The dungeon has exactly one healing potion. **Potion of Healing** restores 80% of
the hero's maximum health plus 14, paid out over the next ten world-time ticks,
and immediately cures non-permanent debuffs (burning, poison, bleeding, chilled,
crippled, weakened, blinded, rooted, confused, terrified). The amount is capped
to the health missing when the flask is drunk, so it never banks a delayed full
heal, and unspent healing resumes after a save/load.

Swarms of flies are its reliable source: every killed swarm has a **33%** chance
to drop one, and flies drop nothing else. Floor generation keeps the potion
rare — one weighted random-loot entry (weight 1) and one slot in eighteen for
chests — so a level almost never hands one out on its own. The two legacy
Minor Heal Potion and Full Heal Potion classes were folded into it; old saves
still load those items as the one Potion of Healing.

## Potion of Haste

Drinking a **Potion of Haste** quadruples the hero's walking speed for **40
turns** of world time (roughly 160 moves). It never speeds up attacks, and it
multiplies with the movement bonus from a Ring of Haste. Like the other buffs it
appears as a "Haste" status with a turn countdown; a weaker Haste buff cannot
downgrade it, and a second flask refreshes the 40-turn timer instead of stacking
a duplicate. Flasks can be found as floor loot or bought from shops.

Mimics stay dormant until attacked or damaged. Their stats now scale across the
five dungeon regions: 32–64 HP, 14–30 damage, 1–3 protection, and 6-tile vision.
Legacy 4-HP mimics in browser saves are upgraded once while preserving existing
damage and provocation state. A mimic always pays out when killed: 45% of the
time a chest-sized purse of 15–35 gold (by region band), 20% a Potion of
Healing, 20% a Berserk Potion, 5% a Stone of Infusion, and 10% a wand or a ring
(random kind) — never nothing, and never an Antidote. Mimics saved under an older
loot table are upgraded to this payout on load.

## Monster depth progression and balance

`monsterBalance.ts` owns the initial roster, unlocks shared with reinforcements,
and an XP-based difficulty forecast. New normal-run encounters arrive gradually:

| First floor | New encounter |
| --- | --- |
| 1 | Skeletons and Deadly Frogs (frogs retire after floor 4) |
| 2 | Swarms of Flies and Mimics |
| 3 | Goblins |
| 5 | Writhing Maw, on every fifth floor |
| 6 | Quloptsh |
| 8 | Ghouls |
| 11 | Brutes |
| 13 | Cultists |
| 16 | Wraiths, including haunted skeletal remains |
| 18 | Fire Elementals |
| 21 | Ice Elementals join the elemental pool |
| 23 | Lightning Elementals join the elemental pool |

Normal floors keep the original Skeleton quota (`2 + min(floor, 5)`) and one
Mimic from floor 2. Goblins ramp from one on floor 3 to four on floor 6;
Quloptsh ramp from one on floor 6 to three on floor 8. Other unlocked types get
one spawn at the base size, with one shared elemental slot chosen uniformly
from unlocked variants. Those quotas are the baseline for the smallest
2,000-tile footprint: on larger rolled floors every unlocked encounter scales
proportionally with the footprint area — roughly double at 4,000 tiles — so
bigger floors are genuinely more populous (and more rewarding) than smaller
ones at the same depth. The Mimic always stays at one, boss floors still
contain only the Writhing Maw, and the factory guard roster is fixed.
Scenarios can explicitly place out-of-band monsters.

Skeleton and Mimic stats are unchanged. Swarms now have **28 HP and 6 damage**;
offspring share the parent's remaining HP and also hit for 6. Other creatures,
including bosses, receive depth-scaled HP and damage at construction, keeping
existing XP rewards, defenses, effects and behavior.

The forecast assumes clearing the initial non-Mimic roster on earlier floors
at the smallest footprint, so the extra monsters (and XP) on larger floors are
bonus rather than assumed. It excludes optional Mimic kills, endless reinforcements, summons, split bonus
XP, haunted remains and XP potions. It uses the hero's actual XP thresholds
(`8 × current level` to advance), +5 HP and +1 attack per level. Expected entry
levels at floors **1 / 5 / 10 / 15 / 20 / 25** are **1 / 5 / 9 / 13 / 16 / 19**
(the factory guard roster adds a little more XP than the old floor-10 boss).
HP targets also account for mean weapon damage, guaranteed gear availability,
Strength potions, and a modest equipment budget of one upgrade per completed
region on each of weapon and armor (8 of 15 scrolls over the run).

Ordinary enemies target roughly 3–4 projected hits to kill, Brutes 6 and bosses
10, with minimum HP buffs for the early floors; monster defenses and hero
crits are not included in those hit targets. Physical attacks include an
allowance for expected armor, while magic/elemental attacks do not. Ranged
sidearms halve the projected damage after armor rather than becoming harmless
against late armor. The Writhing Maw on floors 5/10/15/20/25 has respectively
**120/160/250/360/470 HP** and **15/24/33/46/60 base damage**.

This is a fixed depth curve, not live scaling against the player: extra XP or
better gear remains an advantage. Existing saved monsters keep their stats and
wounds, and visited floors keep their population; start a new run to experience
the full progression. Automated coverage includes the `monster-balance`,
`progression`, `reinforcements`, `swarm` and `deadly-frog` suites (headless checks,
not a substitute for balance playtesting). Run them with:

```bash
npm run test:rogue0 -- monster-balance progression reinforcements swarm deadly-frog
```

## Glyph stones

Each tall-grass tile the hero tramples has a **12%** independent chance to hide a
glyph stone. Blink now takes only 10% of finds (was 49%); the freed share finds
nothing rather than becoming another stone, so Detect Curse, Swap and Infuse
keep their former per-tile chances while Blink is ~80% rarer. The find is **not** taken automatically: it stays on the flattened
tile with a log message, and the hero picks it up by stepping off that tile and
back onto it, like any other item lying on the floor. A full backpack therefore
does not need special handling. Monsters flatten grass too, but only the hero
disturbs the hidden stones. Every glyph stone is one-use and is consumed when it
takes effect.

- **Stone of Blink** is thrown (its inventory **Use** action starts throw
targeting). On landing, the hero teleports to that exact tile. It follows the
normal thrown-item rules: the destination must be in line of sight and walls
block it. A living actor in the path stops the stone like any other thrown item;
the hero is carried to the last clear tile *before* that actor, never around or
past it. If the stone falls into a chasm, it is consumed and the hero descends
to the next floor unharmed, set down at a random walkable location (on the final
floor there is no floor below, so the stone vanishes and the hero stays put).
- **Stone of Swap** is thrown like Blink, but it only takes effect on a hit:
  when it lands on a monster, hero and monster trade places and the stone is
  consumed. A miss lands like any other thrown item and stays on the floor to
  be picked up again; into a chasm it drops through to a random walkable spot
  on the floor below (lost on the final floor). If either body would not fit
  where it lands — a wide monster with no room, a chasm underfoot — the swap
  fizzles and the stone clatters to the floor under the monster instead.
- **Stone of Detect Curse** uses the normal item-target picker. Choose one
unidentified carried item and the stone reports whether it is **cursed** or
**free of curse**, then is consumed. It does **not** identify the item; its
inventory description keeps a glyph-stone warning only if the item is cursed.
The inventory cell shows the known curse colour until the item is identified normally.

Glyph stones stack like other consumables and persist through browser saves.
Regression coverage is `npm run test:rogue0:glyph-stones`, also part of
`npm run test:rogue0`.

## Ground equipment and skeletal remains

Every newly generated non-boss floor has an independent **10%** chance of one
extra weapon or armor on the ground (equal chance of either). This supplements
existing weighted loot and guaranteed progression gear. Every fifth floor is
excluded from this bonus roll. Bone piles are the main equipment source, so all
armor and weapons found outside them — this bonus roll, random floor loot and
chest rewards — are a third as likely as before. Finds use the existing
depth-based tier spread, +0–+3 found-upgrade rolls and normal curse chance, and
start unidentified. The
weapon/armor type and tier are recognizable, but the upgrade level is shown as
`?` until the item is identified — by a Scroll of Identify, or by extended use
(for a weapon, whichever comes first of fifteen landed attacks or 200 tiles
walked with it wielded; for armor, whichever comes first of fifteen blows
taken, 200 tiles walked while worn, or 20 damage absorbed per armor tier).
Equipping
reveals only the curse status: cursed gear locks onto the slot immediately,
while its named curse and upgrade level stay hidden until identification.
Unidentified artifacts show their real names and normal flavor descriptions, but
hide their upgrade level (`?`) and curse status until learned. Rings keep even
their type hidden while worn.

Half of non-boss floors also contain one **Skeletal Remains** bone pile. Walk or
tap-to-walk into it to search, spending one use-action turn without moving.
Every pile holds one weapon or armor. From floor 16 onward, if that find is
cursed, an awake Wraith rises from the pile as well; earlier floors and
non-cursed finds never summon one. Loot stays on
the ground, including with a full backpack, and the Wraith guards its tile
until it moves or is defeated. Contents and haunting are rolled once at
generation and saved; searching, reloading or revisiting never rerolls them or
replenishes searched piles. Existing visited floors are not retroactively
populated.

The ground-equipment odds live in `equipmentFinds.ts`; the shared one-third
non-remains gear scale also feeds the random loot table and chest rolls.
Regression coverage:
`npm run test:rogue0:equipment-finds` and the progression suite.

## Ring upgrades

Unidentified rings apply their passive while worn but keep their type and `?`
upgrade level secret. Equipping reveals only whether the ring is cursed. Thirty
world-time ticks worn, or a Scroll of Identify, reveals the ring type and its
upgrade level. Artifacts follow the same rule.

Ring knowledge is shared across the whole run, like potion, scroll and wand
knowledge: identifying one ring teaches every copy of that type, including ones
found later, while each copy still shows its own upgrade level. Other ring types
stay unknown, a new run forgets every discovery, and old saves promote previously
identified rings into the shared knowledge when loaded.

Each ring kind draws a different coloured gem, and the ring-to-gem-colour
mapping is shuffled for every run exactly like potion colours. The gem stays
visible before and after identification, all copies of a kind share it, and the
assignment is stored with the run's consumable appearances, so saving and
resuming never reroll it. Generated artwork lives in `ringTextures.ts`; the
assignable keys are `RING_APPEARANCES` in `entity.ts`.

Ring bonuses scale with upgrade level and update immediately while equipped:

| Ring | Level 0 | Gain per upgrade |
| --- | --- | --- |
| Accuracy | +5 accuracy | +5 accuracy |
| Evasion | +5 evasion | +5 evasion |
| Elements | +2 fire/ice/shock resistance | +1 to each |
| Haste | 2× movement speed | +0.5 to the multiplier |
| Might | +1 Strength | +1 Strength |

Only equipped rings grant passives. Removing a ring removes its actual applied
bonus, not an outdated or newly upgraded amount. Haste rings multiply together
and with temporary Haste; they never accelerate attacks. Loading an older save
reconciles already-upgraded rings automatically without consuming another scroll.

## Wand identification

Wand identity is shared across the whole run, like potion and scroll knowledge.
Every copy of a wand type has the same stable gibberish label, independent of
charges, upgrades and floor location; the four wand types have distinct labels.
Identifying or fifteen successful zaps of one copy reveals all existing and future
copies of that type; an unidentified wand shows `?` for its upgrade level. Other
types remain unknown, and a new run starts with no discoveries.
A cursed wand breaks the usual rule: its first zap reveals the curse (like a
glyph-stone scan — red inventory cell and a "(cursed)" label) but never its
magic. Cursed wands stay unidentified no matter how often they are zapped; only
a Scroll of Identify can name one, and identifying it does not lift the curse.
Browser saves retain shared knowledge. Older saves also recover knowledge from
identified wands in the backpack or on any visited floor without adding log spam.

## Wand targeting

All wands have no distance cap, including wands in older browser saves, and
wands can be aimed **past the edge of sight** (darkness, fog and an unlit room
never gate a zap). A zap only needs an in-bounds destination and a straight
path free of walls, closed doors and secret doors; tall grass and chasms do not
stop the bolt, and the first actor in the projectile path intercepts the shot.
Ordinary throws also travel beyond sight but stop at solid obstacles.
Tapping a visible enemy selects it; tapping the selected enemy, pressing Enter
or tapping the wand again fires. Re-tapping the wand without a visible target
cancels. A map tap in darkness fires directly, whether or not an enemy is there.

Hits on monsters outside sight stay audible without leaking information. A
damaging unseen hit logs **“You hear a cry of pain in the distance.”** and a
lethal one adds **“, then silence.”**; a death with no preceding hit is
**“You hear a death cry in the distance.”** Misses and absorbed hits use distant
impact cues, and an unseen victim's name, exact damage, floating damage number,
loot and death message are never shown. Tall grass concealment counts as
outside sight, and status-effect damage ticks follow the same rule.

## Throwing is not attacking

A thrown object is never a melee or ranged attack. Weapons, armour, rings,
scrolls, antidotes and tools deal **no damage** to any monster — a thrown axe bounces
off a mimic exactly like it bounces off a goblin. No combat roll, accuracy
check, resistance, critical, on-hit effect or weapon curse applies. The target
does notice the impact (a dormant mimic wakes up), the object lands on the
impact tile, and an arrow plate under it still fires.

Only potions shatter on impact: they splash their contents (frost chills,
flame burns, gas poisons) and are used up. Wands are separate — using one starts
a zap that does roll combat damage. To hurt something with gear, equip the
weapon and attack normally.

## Wand of Blast

A utility wand found in dungeon loot and shops. Each zap spends one charge and
pushes the first hostile target up to **5 tiles, plus 1 tile per upgrade level**
(+1: 6 tiles, +2: 7 tiles, etc.), with no direct damage or accuracy roll. Displacement resolves at bolt impact, one tile at a time.
Walls, closed doors and map edges stop the push, deal **5–20 impact damage**
(ignoring armor), and stun for **three scheduled actions**. The closer the
victim started to the wall, the harder the slam: 3 less per extra tile of
starting gap from the 20 maximum (gap 2 = 17), floored at 5 — except a victim
already on the tile next to the wall, which is blocked on the first step, never
travels into the slam, and takes a third (7). Skeletons, being brittle, take
double in every case. Other actors stop it without damage or a stun, and rooted actors
stay anchored.
Diagonal shots push diagonally. A grounded enemy crossing a chasm dies through
normal death/XP handling; its loot lands at a random safe location on the floor
below (or is lost beneath the final floor). Flight/levitation prevents falling.

Firing at an adjacent enemy also pushes the hero by the same upgrade-scaled
distance in the opposite direction, even if the enemy dies. Recoil can deal impact damage and stun against a wall or
queue the normal player chasm fall, with landing damage handled downstairs.
Stun has its own HUD icon, survives saving, and can be cured by healing.
Upgrades increase both push distance and charge capacity. Fusion increases
charge capacity but does not further multiply push distance. Stun duration
remains three actions.

## Lightning wand arcs

The Wand of Lightning arcs from a struck enemy into every living actor
adjacent to it (cardinally or diagonally), including airborne creatures and the
hero. Adjacent arc damage is **`ceil(primary damage × 1.5)`**, reduced by shock
resistance and increased by shock vulnerability; physical armor does not apply.

If the target is standing in water, shock also reaches every grounded creature
in the same cardinally connected pool, including the hero, for `ceil(primary
damage / 2)` before shock resistance/vulnerability. Dry ground, ice, walls and
separate pools break water conduction; flying/levitating avoids water damage,
but not direct adjacent arcs. Adjacent creatures receive only the stronger arc,
not an additional water hit.

Animated electrical bolts travel from the struck target to secondary victims
when the primary bolt impacts, including on a lethal primary hit. Secondary
bolts are hidden outside visible tiles. Arcs do not chain recursively, never
hit the primary target a second time, and add no extra action cost or charge use.

## Wand fusion

Throwing a Potion of Liquid Flame onto the floor immediately to the **right** of
two wands laid horizontally fuses them into one stronger wand. The pair must be
adjacent, on the floor and the same wand type; the splash does not reach through
a gap or across a diagonal. A failed attempt only shatters the flask.

The two wands may sit at different upgrade levels and different fusion powers.
Fusion power is additive, so two ordinary wands (×1) become ×2, a ×2 wand fused
with an ordinary one becomes ×3, and a ×4 fused with a ×2 becomes ×6. Upgrade
levels combine by keeping the higher one.

The surviving (right-hand) wand keeps the higher upgrade level, combines both
wands' remaining charges, and scales its damage range and maximum charges by the
new multiplier. Two full three-charge wands therefore become one six-charge
wand at ×2 damage. Its name and description show the multiplier.
The merge plays a short fire/slide/pop animation with a matching procedural
sound (fire crackle, two pitch glides meeting, then a chime as the merged wand
appears). Sound follows the visible animation, so an off-screen merge is silent.
Animation never advances world time or changes action deadlines, and it honours
the game's mute setting. Fusion power is stored in browser saves. An ordinary
single wand remains the default when loading older saves.

## Passive wand recharge

Every carried wand recovers one charge per 40 elapsed world-time units, up to
its maximum. Upgrading a wand adds +1 to both its current and maximum charges.
Wands recharge independently in the backpack; quickslot assignment
is not required. Waiting advances recharge, but idle frames, open menus and time
away from the game do not. Floor items do not recharge. Partial progress survives
floor travel, dropping/picking up and browser saves; time spent on the ground is
not counted. Full wands cannot bank progress. Scroll of Recharging refills
immediately, clears partial recharge progress, and keeps carried wands recharging
at one charge per 10 world-time units for the next 100 world-time units (the boost
also ticks down while a wand is full, and pauses while it is on the floor).

## Action-time scheduling

Heroes and monsters share a discrete-event timeline, inspired by Shattered Pixel
Dungeon. Each actor has a `nextActionTime`; the earliest actor acts next. Fractional
costs accumulate without rounding. Ties give the hero priority, then preserve
entity order. Waiting for player input or an animation does not advance game time.
Items are not actors. There are no movement/action-point pools.

Current Rogue0 action costs (normal action = 1 time unit):

| Action | Cost |
| --- | --- |
| Move, including pickup on the destination tile | `armorStrengthPenalty / movementSpeed` |
| Attack, hit or miss | Equipped weapon's `attackDelay × weaponStrengthPenalty` |
| Use item, throw, equip/unequip, drop, wait | 1 |
| Open a closed door (in place; step through next action) | 1 |
| Search | 2 |
| Invalid action, inspection, open backpack | 0 |

Search (`s`, the Search button, or a second press of the magnifying glass)
reveals nearby hidden traps and secret doors. It never disarms traps, including
on repeated searches. Inspecting a trap remains free. Item-based disarming is
only a possible future mechanic. Generated frost, teleport and alarm traps are
reusable; dart, fire, arrow, summon, geyser and confusion traps are single-use. Searching
never changes their activation policy. Monsters avoid revealed (armed) traps
during ordinary navigation, but confusion overrides that caution and they may
stumble onto a plate.

**Inspect** (`x`, or the magnifying glass) is free and never spends a turn.
Moving the cursor over a visible tile describes it; hidden traps still read as
"Stone floor." When a tile holds several things the dialog lists them all —
items, monsters and the terrain itself — and each entry has its own detail view,
so a scroll lying on a trap no longer hides the trap. Tiles with nothing beyond
plain floor skip the terrain entry, so a lone item still opens directly. Tapping
a row chooses it; number keys `1`–`3` choose a row on the current page.

**Chasms:** move into an adjacent chasm with a direction key or tap its tile.
An “Are you sure?” confirmation warns about the fall before committing.
Accepting drops you into the next floor, costs movement time, and deals
`ceil(max HP / 3)` damage on arrival, ignoring armor; final-floor falls are
fatal. Cancelling is free. Rooted heroes cannot step into chasms; levitating
heroes cross safely. While a boss floor's Writhing Maw still lives, the seal also
prevents entering its chasms, so the boss cannot be bypassed by falling.
Auto-walk routes still avoid chasms. There is no Jump button or `v` shortcut.

Items also fall in: a thrown item, a stack dropped in mid-air, and the loot of a
monster killed by the fall all land at a random walkable spot on the next floor
down instead of being destroyed. Falls on the final floor are still permanent.

There is **no player shove ability**. `dungeon.knockback(context, target, dx, dy)`
moves a target one tile in any of eight directions at no extra action cost to
the target. Push weapons knock their targets directly away from the hero;
Push armor does the same to melee attackers. Both work diagonally.
Grounded actors pushed into chasms fall; levitating
actors remain aloft. The existing floor-fall path handles player transitions
outside the scheduler; monster falls use normal death removal. Forced collisions
with walls, closed doors or map edges deal the scaled impact damage (see
Wand of Blast; a one-tile knockback victim starts on the tile next to the wall,
so a third — 7, doubled for skeletons) to either side, once per push, using
normal death handling. Actor
blockers and roots cause no damage.

**Geyser traps** are the first push-producing effect. Grounded players and
monsters activate them on entry; items and levitating actors do not. The blast
pushes up to three tiles in the direction of entry (horizontal for diagonal
entry), resolving each tile in turn: it can chain into another geyser, and
preserves landing-terrain contacts. Blocked or
rooted victims stay on the plate, but the trap is still spent. Geysers deal no
direct damage and cost no extra action time; wall collisions deal the same
scaled impact damage as a blast of the distance travelled (an immediate wall
is a third — 7, doubled for skeletons; without a stun), and chasm landings use normal fall rules. Generated geysers are single-use and share the existing hidden-trap
budget. Search only reveals them, and floor snapshots preserve spent state.
**Confused** lasts four elapsed world-time units. Movement attempts choose a
random cardinal neighbor without rerolling unsafe choices. Walls, closed doors
and actors block a stumble but still cost movement time; roots prevent attempts.
Chasms can cause accidental falls unless the actor is levitating. Keyboard,
auto-walk and enemy movement/fleeing use the same rule. Deliberate attacks
and aiming stay unchanged. Stumbles do not automatically pick up loot,
and player stumbles cancel auto-walk and buffered commands. Single-use confusion
traps affect grounded players and monsters and share the existing trap budget;
levitation bypasses them and search reveals without disarming.

Normal actors move at speed 1. Ghouls move at speed 2 but attack at normal speed.
Haste doubles movement speed only; cripple halves it; chilled halves both the
movement and the attack rate (each move/attack costs double time, and haste
cancels it exactly). Rooting prevents movement
but permits attacks and other actions. Frozen actors lose one scheduled action;
terrified monsters flee on their own scheduled actions, not in buff tick callbacks.
Weapons default to attack delay 1; axes take 1.25 and war hammers 1.5. These are
Rogue0 balance values, not a claim to reproduce SPD's entire item/balance table.

Frost traps are reusable and now hit twice: one skipped action (Frozen) plus
**Chilled** for 10 world-time units (roughly five slowed moves), applied even
when the frozen-recovery window blocks a second freeze. **Frost affects
monsters too**: a monster zapped by the Wand of Frost, splashed by a thrown
frost potion, or stepping onto a frost plate (including a confused stumble) is
frozen *and* chilled, so it moves and attacks at half rate through the same
action-cost path the AI uses. Frost plates stay armed after a monster triggers
them; fire, dart, teleport, summon and alarm plates remain player-only, and
levitation still bypasses all pressure plates. Re-entry refreshes the slow
rather than stacking it. Chilled shows an ice icon in the status column under
the hero portrait, is described in the character modal ("Moves and attacks at half speed"),
and covers the hero sprite in a translucent ice sheen with frost crystals —
drawn as a separate overlay so low-health red, hit-flash white and invisibility
alpha still work. The overlay follows movement, the walking bob and scaling,
and it clears on expiry, death, floor change and scene shutdown.

## Status icons

Every active effect gets a square icon directly under the hero portrait in the
top-left corner (28 px box, 24 px drawn art, 4 px gap, up to 16 slots), newest
first in effect order. Each icon shows its remaining turns in the bottom-right corner (`∞` for
curses and artifact auras that never expire) and its tooltip repeats the number
with the effect's description. Icons wrap into a second column when the stack
would reach the message strip, and only a viewport too small for one row hides
them. Every effect has its own drawn 24x24 icon in `statusIconTextures.ts`
(authored on a 12x12 grid, doubled into 2x2 blocks so it stays crisp at 1:1);
before that the HUD borrowed tilesheet glyphs, and several statuses shared the
same frame. Status names, durations and descriptions are formatted by
`statusDurationLabel`/`describeEffect`, so the icon badge, tooltip and
character modal always agree.

Monster status icons appear in the **inspection description**, with effect names
and remaining durations. The list uses two columns (one on narrow screens) and
paginates when needed. There are no status badges floating over monsters.
Instead, burning monsters have small animated body flames, confused monsters
have a rotating violet spiral above their heads, and poison/frozen/stunned apply
green/blue/white silhouette-shaped washes. If those tints overlap, stun takes
priority over frozen, then poison; flames and confusion can coexist with any tint.
These visuals follow the actual sprite/frame, respect visibility and fog, and
vanish on cure, death, or removal. They leave the sprite's original tint and hit
flashes untouched and never reveal monsters sensed through mind vision.

Suppression and regeneration tick per elapsed world-time unit. Buffs keep their own
tick phase (a two-time-unit buff applied at 0.5 expires at 2.5). Faster movement
does not accelerate suppression loss or poison. Floor changes preserve the clock and buff
timing.

Poison clouds add independent fractional terrain events to this same scheduler:
a Toxic Gas cloud expands one cardinal ring per unit up to a radius-3 diamond,
then expires from its outer edge inward, fading as it goes; the impact tile
lingers for **24 world-time units** before it dissipates. Exposure sustains
Poisoned for at least 2 units without postponing its damage phase; expiry wins
ties with a cloud pulse. Clouds are separate from ground features, affect
levitating actors too, and pause with inactive floors. Rendering only displays
visible clouds; it never advances their lifetime.
The **Deadly Frog** (floors 1–4 only) uses this system as its signature
ability: half the damaging hits it survives vent a cloud on its tile, and its
death always releases one final cloud. Frog gas spreads one cardinal ring every **1.5
world-time units** (ordinary gas: 1) and inflicts **3 poison damage per unit**
(ordinary poison: 1). After a normal-speed melee attack, immediately walking
away outruns the cloud without being poisoned; staying nearby or entering the
gas is dangerous. Its radius remains 3 and it still dissipates outside-in.
The stronger poison briefly lingers after exposure, uses one non-stacking
status, and retains its strength across saves. Potion and curse gas keep their
original balance. The frog is immune to poison but not to fire or steel, so
killing it from range still leaves gas where it died.
Animation durations and frame rate never determine logical action costs.

Suppression — how well the hero's special antidote holds the mysterious evil
affliction in check; the affliction itself is never cured — drops by 0.25 per
world-time unit. Normal (30–100 Suppression) heroes naturally recover 1 HP
every 3 units, capped at maximum HP. Active (0 < Suppression < 30, the
affliction emerging) heroes neither naturally heal nor take affliction damage.
Critical (0 Suppression) heroes lose 1 HP per unit. Drinking an antidote stops
the damage immediately; natural healing resumes once Suppression is at least
30 (evaluated after that unit's suppression drain). Passive
healing — talent regeneration and class passives such as Divine Mending —
does not function while Critical, so it cannot cancel affliction damage;
Critical damage and passive healing in the same tick settle together before any
death check. Potions and finite magical healing are unaffected. The Warrior
talent Second Wind no longer heals: it grants +1 damage per rank per 5 hero
levels (minimum 1 per rank) while the affliction is Active, double while
Critical, on top of the unchanged affliction drain. These are SPD-inspired states with Rogue0
balance values, not an exact reproduction of SPD. Entering a floor does not heal.

## Ranged monsters and melee fallback

Goblins and cultists are ranged, with depth-scaled damage. Goblins fire barbed
arrows up to 5 tiles with 3 turns of bleeding. Cultists hurl necromantic bolts
up to 5 tiles (no bleeding) and still raise skeletons. When a target is
**adjacent** (Chebyshev distance 1, including diagonals) they cannot use their
ranged attack and switch to a weaker sidearm with a normal melee lunge
animation, no arrow bleeding and no bolt. Closing the distance therefore
reduces damage and stops the goblin's typed bleeding.

The sidearm is configured per monster via `MonsterConfig.meleeDamage`. Any
monster with `range > 0` opts into the fallback automatically; when the value
is missing (e.g. an older browser save restored without the field) the melee
strike derives `max(1, round(attackDamage / 2))`. Monsters with `range = 0`
are untouched: `meleeAttack()` returns their full primary damage.

## Floor population and reinforcements

A floor is never allowed to become empty of hostile monsters. When a death
removes the last living monster (items, corpses and friendly mirror images do
not count), the scene immediately draws a small wave — two to four monsters on
the smallest floors, plus up to two more on the largest footprints — weighted
from the regular roster for the current depth but never Mimics or the
Writhing Maw. Unlocks match initial generation, including frogs only on floors 1–4
and depth-gated elemental variants.
The one exception is a **boss floor** (5, 10, 15, 20, 25): it is the Writhing Maw's
arena, so it is never repopulated — killing the Writhing Maw leaves the floor empty
and the way down open. The wave joins the current action timeline and is always
placed outside the
hero's field of view, on free walkable tiles at least 8 tiles away when such
unseen space exists. Floors are far larger than the view radius, so the full
wave fits out of sight; within unseen space, distant tiles are chosen first.
Only a degenerate map with no unseen walkable tile falls back to visible tiles,
so the floor still cannot stay empty. This means the floor is repopulated in
some other part of the map rather than on top of the corpse, the stairs or the
hero's view. Reinforcements are ordinary
saved entities: descending, ascending or reloading preserves them, and a
restored floor that was already empty (for example from an older save) is
refilled on arrival.

## Chasm rooms and levitation

Some floors hide a **chasm room**: an 11-15 tile chamber whose interior is a
two-tile walkable band around a two-tile moat, with a treasure island in the
middle. The island has no land route to the band — only levitation (or flight)
crosses the moat — and it holds a treasure chest stocked with a **Stone of
Infusion** and a large purse. The floor's guaranteed **Potion of Levitation**
(no different from any other potion) now lies at a **random walkable position
somewhere on the floor**, not beside the moat, so finding the key to the crossing
takes exploring.

The early dungeon teaches the rule: a run gives its chasm room to **one** of
floors 1, 2, 3, 4, 6, 7, rolled at random when the run starts and stored in the
run save. That floor always generates the room; the floors above it never do,
and floors below it roll one only 5% of the time. Those early floors never roll
levitation as ordinary loot — the room's potion is the only one they carry.
From **floor 8** on levitation can also be found as ordinary floor loot
whether or not that floor's room spawned. Boss floors are a single arena and
never have one. Random content,
monsters, reinforcements and loot dropped from the chasm above keep out of the
room, so the island stays the chest's; the walkable band remains part of the
floor network.

While the hero is levitating, the status column under the portrait shows the
levitation icon with its remaining turns (tap it for the same number plus
"Floats over chasms and ground hazards"), the character modal lists
`Levitating (n)` under **Effects**, and an air overlay draws below the soles:
five pale downdraft streaks, a lit line under the soles and four puffs sliding
outward, on a fixed 640 ms loop. Like the fire and ice overlays it is a
separate Graphics object, so the hero's own tint and invisibility alpha are
untouched; it follows movement, the walking bob and scaling, takes no gameplay
RNG, and clears on expiry, death, floor change and scene shutdown
(`heroLevitatingVisuals.ts`).

## Run length and equipment progression

A run has **25 floors**. Floor 1 keeps its fixed 50x40 footprint, and boss
floors keep the standard 80x50 outer footprint their halls are laid out for.
Every other floor rolls its own size — between 2,000 and 4,000 tiles, with
proportions varied slightly around the standard shape — and its room count
scales with the rolled area (7 rooms on the smallest floors, up to the usual
14 on the largest). Floors **5, 10, 15, 20 and 25** are boss floors, but
each now has its own encounter identity and win condition (`bossEncounters.ts`).
Floors **5/15/20/25** are Writhing Maw arenas: their stairs stay sealed until
the Maw dies, and slaying it on floor 25 ends the run. **Floor 10 is the Wand
Factory**: its stairs stay sealed until **every hostile on the floor is dead**.
The Writhing Maw is intended as the floor-5 boss; it remains a placeholder on
15/20/25 until those encounters are redesigned.

A boss floor is not a room network: map generation carves a single arena hall
behind solid rock. Each floor builds its own hall (`bossArenas.ts`): a 16x16
**pillared rotunda** on floor 5 (four 2x2 pillars exactly 10 tiles apart), a
16x16 **Wand Factory** on floor 10 (two 2x2 pillars on the south side, ten
tiles apart), an 18x18 **octagonal sanctum** on floor 15, a 20x20 **cruciform vault**
on floor 20 and a 20x20 **throne hall** ringed by eight piers on floor 25. The
hero always arrives at the south edge and the sealed stairs sit in the farthest
eastern corner; every hall keeps its middle, entrance and exit clear. All boss
floors are sparse: no random loot, no cursed gem, no chasm, no bone pile and no
summon trap, but two treasure chests, one antidote, the hidden room's gold and
normal grass/water/hidden traps. Floor 5 is the exception to the trap budget:
its rotunda is a trap gauntlet with five visible fire traps, five visible
teleport traps and thirty arrow traps. None of them adds another monster.

On Maw floors the boss sleeps at the exact centre until wounded, hears noise,
sees the hero within two tiles, or its long dormancy expires. Frost can still
slow the Maw with **Chilled**, but **Frozen** never costs it an action. It is
also immune to terror and forced movement: a Scroll of Terror does not frighten it, and a
Wand of Blast (or any other knockback/push) does not displace, slam or recoil
off it, though a blast still rouses it. Its scaled art is
anchored to a 3×3 body so the hero cannot stand underneath it. No boss floor is
ever repopulated after its win condition is met. The old five-floor limit was
for testing. Themed regions remain future work; encounter variety and strength
increase throughout the run.
Themed regions remain future work. Encounter variety and enemy strength now
increase throughout the run; see Monster depth progression and balance above.

## Wand Factory (floor 10)

The Wand Factory is a 16x16 hall sized and shaped like floor 5's rotunda, with
two **steampunk machines** and no Writhing Maw. Its roster is two
Fire Potion Throwers, two Fire Elementals, two Skeletons and one Goblin; the
floor keeps the usual boss-floor sparse policy (two chests, one antidote and the
hidden room's gold) plus two authored contents: a flask of liquid flame in the
distiller's tray and, always, two plain Wands of Firebolt in the assembler's
crate. Its north half is kept free of grass so the machines and the conveyor
read clearly; grass still grows in the south half.

There is no seal on this floor. A **wide corridor** runs 23 tiles north from
the hall to a **portcullis gate**, and the wide stairs in the room behind the
gate are the floor's only way down. A fire zap that deals **6 or more damage**
to the glyph stone beside the gate raises it one step (a heavy clank — short
hits answer with a dull thud and no message); every turn it goes unhit sinks
it one step, and six counting hits lock it open. Two plain fire wands fused
together always hit for 6+, and a fire wand upgraded enough with Scrolls of
Upgrade can climb there too. The upstairs back to floor 9 stays locked for the
hero until the gate locks open (Dwij's scripted departure ignores the lock).
The **flame distiller** bottles a new flask 10
turns after its tray stands empty — even while the hero carries the previous
one — and falls silent for good once the gate locks open. Carrying **more than
six** flasks of liquid flame across this floor's stairs in either direction
shatters them all and sets the hero on fire, so a harvested pile can neither
be taken below nor sold at the shop above.

In the south-west stands **Dwij**, a wizard turned to stone. While any monster
lives he is silent; once the last dies, stone grinds across the hall and
walking into his tile (or tapping it) engages a **speech bubble** conversation (time stands
still while he talks). He tells how he petrified himself to outlast the
factory, and any firebolt hit on the little glyph beside him then wakes him.
Awake, he teaches the floor's lesson — lay two like wands side by side and
throw a flask of liquid flame onto the floor immediately to their right to
fuse them — and, his talk finished, walks to the upstairs and disappears up
them. After that, fusion and upgrading are the player's own tools.

Both machines use native-resolution, animated **pixel art**, with riveted iron
chassis, shaded copper pipes and brass fittings. The **flame distiller** has a
captured fire elemental behind boiler bars, a pressure gauge, a copper-coil
condenser and a dripping nozzle; its picture bottle follows the real tray
level (full while a flask waits, rising over the refill wait, empty for good
once the gate stands open). The **wand assembler** is a 5x3 clockwork machine
with meshing gears, two moving dials, a reciprocating stamping piston and
little steam puffs. Its three-tile conveyor runs right-to-left at half the old
scroll speed; wands follow a 6.6-second production loop and drop into a wooden
crate, fading only as they enter it.

The assembler loop is pure art, and the machines are recreated on every visit
rather than saved; machine art and belts are split into tile-sized pieces for
fog-of-war visibility, moving wands use their current tile, and presentation
clocks drive the loops (menus pause them). The distiller's tray flask, the
crate's gift wands, the gate, the glyphs and Dwij himself are real floor
state and persist across visits and saves.

## Fire Potion Thrower

A new factory enemy with a three-turn, telegraphed attack. On its first own
turn it marks the hero's tile (a red border and faint red fill); on its second
own turn the eight surrounding tiles gain the same border; on its third turn it
throws liquid-flame flasks at the **nine fixed tiles** — stepping out of that
3×3 avoids the burst. The hit deals fire damage (`resolveAttack` with
`damageType: 'fire'`, so elemental resistance applies and physical armor does
not) and applies the existing 12-turn `burning` effect from the Potion of Liquid
Flame. After a burst it waits for three own turns before starting another
three-turn windup. No new potion class exists, and no new status effect is registered.

The windup advances only on the thrower's **own scheduled turns**: sleeping,
sight and range gates apply, world-time effect ticks and animation frames never
move it, and each step spends an attack action. Each warning has a short
presentation hold, like a movement animation: slow hero actions cannot consume
both warnings before a redraw, and buffered walking cannot leave the centre
tile before its first border is shown. This does not change simulation deadlines
or the three-turn windup. If the hero becomes adjacent
(including diagonally), the thrower abandons the windup and switches to its
weaker melee sidearm, like goblins and cultists. Telegraph fields are ordinary
saved entity data, so a save/load mid-windup keeps the marked tiles. Unseen
throwers get generic log text instead of being named. The red borders are
drawn above fog but only on currently visible tiles.

Heroes start with **10 Strength**. Strength potions permanently add one Strength,
not attack. XP grants +5 max HP / +1 attack and one talent point per level from
level 2. The fullscreen talent tree (Hero panel → Talents or `T`) has three
branches per class with three tiers each; ranks are permanent, prerequisites
need one rank in the parent, and the game is paused while the tree is open.
Physical equipment requires `8 + 2 × tier` Strength. Upgrades reduce that
requirement at +1, +3, +6, +10, … (minimum 0). For each missing point, weapons
multiply attack time by 1.2 and divide accuracy by 1.2; armor multiplies movement
time by 1.2 and divides evasion by 1.2. Meeting the requirement removes penalties.
Wands and utility items are exempt. Status/suppression clocks remain world-time based.

Dungeon equipment spans tiers 1–5: Dagger through Greataxe and Cloth through
Plate Armor. Tier and upgrade level are independent. Found armor, weapons and
wands may generate plain or upgraded at +1, +2 or +3 — never higher (70/20/8/2%
of finds). Scrolls of Upgrade can still push an item beyond +3.
Weapon damage at tier `t`,
upgrade `u` ranges from `t + u` to `5t + (t + 1)u`; armor absorbs `2t + tu`.
The lab scientist equips the playable **Warrior** with an identified
tier-1 Dagger. Dev scenarios that skip the lab get the dagger by default
unless a custom inventory replaces it. The Wizard also carries two scrolls (Fireball and
Lightning) and a Potion of Healing in the backpack. The scrolls are weapon-slot
items, so equipping one swaps it in for the dagger. The Dwarf also equips
tier-1 Cloth Armor. Upgrade scrolls support all of it, and every weapon and
armor tier has its own generated texture.

Each five-floor band guarantees two Strength potions (floors 2/4 within the
band), three upgrade scrolls (1/3/4), a band-tier weapon (1), and armor (3).
The scroll layout is strictly deterministic: three per region, 15 per run, and
zero on boss floors (5/10/15/20/25) — no RNG roll can change it, and a cramped
map falls back to fixed placement instead of dropping the quota. That is
**10 Strength potions and 15 upgrade scrolls** across the run; neither appears
as extra random floor loot, and no other source upgrades gear. The hidden room
that appears once per band (floors 5, 10, 15, 20 and 25) holds gold. Random equipment normally matches its band but
can be one tier earlier
or later. Tier-1 Cloth Armor is deliberately uncommon: only 35% of tier-1 armor
rolls stay cloth, the rest become tier-2 Leather Armor. This applies to bone
piles, bonus finds, random floor loot and chests; weapons and the guaranteed
floor-3 starter armor keep their original tier. Floor snapshots preserve
remaining loot, so revisits do not refill it.
These are initial progression curves, not a claim of full-run balance.

Run all headless regressions with `npm run test:rogue0`; run the focused
progression checks with `node scripts/test-rogue0-progression.mjs`.

```mermaid
classDiagram

    class dungeon{
      initialize()
      isWalkableTile()
      moveEntityTo()      
    }

    class GameContext{
        Phaser.Tilemaps.Tilemap map
        Phaser.Scene scene
        PlayerCharacter player
    }

    class Scene0{
        create()
        update()
    }

    class PlayerCharacter{
        number nextActionTime
        Phaser.Types.Input.Keyboard.CursorKeys cursors 
        number x
        number y
        number tile
        boolean moving
        Phaser.GameObjects.Sprite sprite
        GameContext context
    }
    
    class Skeleton{
        number movementSpeed
        number x
        number y
        number tile
        boolean moving
        Phaser.GameObjects.Sprite sprite
        GameContext context
    }

    class turnManager{
        number time
        number nextTick
        reset()
        update()
    }
    
    class Entity{
        number movementSpeed
        number attackDelay
        number nextActionTime
        boolean actionReady
        spendTime()
        number x
        number y
        number tile
        boolean moving
        Phaser.GameObjects.Sprite sprite
        GameContext context
    }
    
    Entity <|-- PlayerCharacter
    Entity <|-- Skeleton

```
