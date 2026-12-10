# Wand Factory (floor 10) — plan: distiller, fire gate, petrified wizard

This is a plan for discussion, written in terms of what the player sees and
does. Nothing is built yet. The work is split into steps in section 10, each
step finished and checked before the next one starts.

**The short version:** floor 10 becomes the floor that teaches the player
how to fuse wands and upgrade wands. The distiller makes one flask of
liquid flame at a time, and trying to carry a pile of flasks across the
stairs in either direction ends in an accident (section 6). At the end of the north corridor is
a locked gate that only rises for strong fire hits — six of them, one after
another — and the only stairs down are behind it. A wizard named Dwij,
turned to stone
in the south of the hall teaches the player how to fuse wands, once the
player has cleared the factory floor.

## Decisions already made

- Only the **fire wand** (Wand of Firebolt) can move the gate glyph. Frost,
  lightning and blast wands do nothing to it, however strong they are.
- **How the gate rises:** a zap that deals **6 or more fire damage** raises
  the gate one step. Below 6, the gate sinks one step instead. Six steps
  lock it open for good.
- **No more security grid.** The factory's monsters no longer seal the way
  down. The gate is the only lock, and the only stairs down are behind it.
- **The distiller takes 10 turns to bottle a flask once its tray stands
  empty.** While a finished flask sits in the tray, it makes nothing. Once
  the tray is empty — normally because the player picked the flask up — the
  next bottle starts, even if the player is still carrying the previous
  flask. Ready flasks simply wait in the tray until taken. **Once the gate
  is fully open, the distiller stops for good** — no new bottle ever starts
  again (a finished flask already waiting in the tray can still be taken).
- **No hoarding flasks across the stairs.** Using this floor's stairs in
  either direction — down to the floor below, or up towards the shop —
  while carrying more than 6 flasks of liquid flame causes an accident:
  every liquid flame flask the player carries shatters, and the player
  catches fire (section 6).
- **Old saved games are thrown away**, not repaired. This floor only
  matters in fresh games.
- Everything that happens on this floor is **remembered**: a part-raised
  gate, Dwij awake, walking to the stairs, or gone, the distiller
  mid-refill. Leaving the floor and coming back, or saving and reloading,
  changes nothing.

## 1. How strong a fire wand is

Every zap of a fire wand deals a random amount of damage within a range.
Upgrading a wand with a Scroll of Upgrade adds 1 to every damage roll (and
gives it one extra charge). Fusing two wands together multiplies both the
damage and the charges of the result.

| Fire wand | Damage of one zap | Charges |
|---|---|---|
| Plain (never upgraded, never fused) | 3 to 6 | 3 |
| Upgraded once | 4 to 7 | 4 |
| Upgraded twice | 5 to 8 | 5 |
| Upgraded three times | 6 to 9 | 6 |
| Two plain fire wands fused together | 6 to 12 | 6 |
| Fused, then upgraded once | 8 to 14 | 8 |
| Three fire wands fused together | 9 to 18 | 9 |

The important row is the fused pair: its **weakest** possible hit is 6.

## 2. The gate rule, in plain terms

Each zap is judged by the damage it actually deals to the glyph:

- **6 or more fire damage → the gate rises one step**, with a deep, heavy
  clank and a rattle of chains as it lurches upward. There is no text
  message — the sound and the gate's own movement are the feedback.
- **Less than 6 → the gate sinks one step instead**, because that turn
  passed without a counting hit. The zap lands with a dull thud and the
  gate visibly sinks a step.
- **Any turn that passes without a counting hit sinks the gate one step** —
  walking away, fighting, waiting, anything. A half-raised gate left alone
  sinks all the way back to shut.
- **Six counting hits lock the gate open.** From then on it never sinks,
  and the player can walk through freely, forever.

What this means for each kind of fire wand:

- **Two plain fire wands fused together** always hit for 6 or more, so
  every zap counts. Six zaps in a row from a fully charged fused wand open
  the gate. This is the intended way.
- **A plain fire wand** hits for 3 to 6. Only a roll of exactly 6 counts;
  the rest fall short while the gate sinks. It cannot realistically climb
  six steps — its charges run out and the gate sinks back — although one
  maximum roll will visibly nudge the gate up a step. One hard hit is one
  hard hit, whoever dealt it.
- **An upgraded fire wand** climbs into range gradually. Upgraded once, it
  hits for 4 to 7, so about half its zaps count. Upgraded three times, it
  hits for 6 to 9, so every zap counts — a single well-upgraded fire wand
  works just as well as a fused pair, and several partly-upgraded fire
  wands used in turn can also get the gate up.

So the gate never asks *"is this wand fused?"* It only asks *"did that hit
deal 6 or more?"* Fusing is simply the most reliable way to guarantee that,
and upgrading is a real alternative — both are what this floor teaches.

## 3. The floor as the player sees it

Picture the factory hall much as it is now, with the machines in its north
half and the entrance at its south edge. The changes:

- **A wide corridor leads north** from the middle of the hall's north side:
  5 tiles wide and 23 tiles long, ending at the gate. It is empty — no
  monsters are placed in it, and nothing grows or is hidden there.
- **The gate** is a heavy portcullis across the full width of the corridor,
  dragged shut at floor level. It is drawn at its full height — two tiles
  tall — and brightly lit (pale steel catching warm light), so the whole
  gate stands plainly visible in the dark corridor at every height. While
  it is down, the player cannot see what lies behind it, and cannot pass,
  fly, levitate, or shoot spells through it.
- **The gate glyph** is a carved standing stone in a small notch to the
  right of the gate, where the corridor widens by one tile. The player
  stands in the notch, or just south of it, and zaps the stone.
- **Wide stairs behind the gate:** a small room 5 tiles wide and 6 tiles
  deep, with the broad flight of stairs near its far end, five tiles north
  of the gate row so the tall gate artwork never hides it. These are floor
  10's only stairs down. There is no other way to the next floor: no
  secondary stairs elsewhere in the hall.
- **The hidden room** in the north-west, reached through its secret door,
  stays exactly as it is now. The new corridor is in the middle of the
  north wall, the hidden room to its west; the two do not interfere.
- **Dwij, the petrified wizard,** stands in the south-west of the hall, away from
  the entrance and the machines, with a small glyph stone immediately to
  his right (section 7).

## 4. The gate while playing

- Zapping the glyph spends a charge and a turn, like any zap. A cursed wand
  that backfires onto the player does not reach the glyph and counts as a
  missed turn — the gate sinks.
- If a monster steps into the line of a zap aimed at the glyph, the bolt
  hits the monster instead, as usual. Nothing counts.
- While the gate is rising, every turn matters: six counting zaps must land
  on six turns in a row (each zap is one turn, and each turn the glyph is
  not counting-hit, the gate sinks one step). Dodging a monster, moving to
  a better spot, or waiting for a wand to recharge all cost steps. Waiting
  to recharge *before the first zap* costs nothing, because a shut gate
  cannot sink further — so the sensible routine is: charge the wand fully,
  then pump.
- If the player leaves the floor with the gate part-raised and comes back
  later, the gate has sunk back to shut. Only the locked-open gate stays.
- Monsters are no longer a lock on the stairs, but they are still a hazard
  while pumping: they can follow the player into the corridor and force
  turns away from the glyph. Clearing the
  hall first is the safe way; rushing the gate while the factory is still
  hostile is possible but risky. That choice is the player's.

## 5. The flame distiller

The distiller in the north-west of the hall already shows a bottle filling
with liquid flame. Now it really makes flasks, under one simple rule:

**Once its tray stands empty, it takes 10 turns to bottle the next flask.**

- When the player arrives, a finished flask stands in the tray — the tile
  in front of the distiller's bottle. Its picture in the machine is full.
- While a flask sits in the tray, the machine does nothing. The flask
  simply waits there until taken.
- When the tray is empty — normally because the player picked the flask up
  — the machine starts filling the next bottle. **10 turns** of the tray
  standing empty later, a new flask appears in the tray, with a short
  message if the player can see it. The bottle in the picture fills
  gradually over those 10 turns, so the player can tell how close the next
  flask is.
- It does not matter what happened to the previous flask. Carried, dropped
  somewhere else, thrown, drunk — the machine only cares that its tray is
  empty. A flask put back onto the tray pauses the wait; taking it away
  starts the 10 turns again from empty.
- **Opening the gate ends production for good.** The moment the sixth
  counting hit locks the gate fully open, the distiller falls silent: a
  bottle half-filled at that moment is abandoned and its picture stays
  empty, and no new bottle ever starts again — leaving and returning, or
  saving and reloading, makes no difference, because the gate stays open.
  One exception: a flask already finished and standing in the tray at that
  moment stays there to be taken. Once taken, the tray stays empty forever.

The effect the player feels: flasks arrive steadily, one every 10 turns of
an empty tray, for as long as the gate is shut — a patient player can
gather a pile of them on this floor, but the moment they open the gate the
supply ends. Section 6 is what stops that pile leaving: more than six
flasks may never be carried across this floor's stairs in either
direction.

## 6. Across the stairs with too many flasks

The corridor is open all the way to the gate.
Instead, the anti-hoarding rule sits at the stairs themselves:

**When the player uses this floor's stairs in either direction — down
towards the floor below, or up towards the floors above — while carrying
more than 6 flasks of liquid flame, there is an accident on the stairs:**

- Every flask of liquid flame in the player's backpack shatters — all of
  them, not just the excess. Flasks left lying on the floor being left are
  untouched, and so are all other potions.
- The player catches fire from the shattering flasks, exactly as if they
  had drunk one: they arrive on the neighbouring floor already burning,
  and must put themselves out or heal while they burn.
- The game shows a message matched to the direction:

  Going down: *"Going down the stairs, a flask of liquid flame falls from
  your backpack. You fall down the stairs, shattering your liquid flame
  flasks!"*

  Going up: *"Going up the stairs, a flask of liquid flame falls from your
  backpack. You tumble on the steps, shattering your liquid flame
  flasks!"*

- Carrying **6 or fewer** flasks across is perfectly safe — nothing
  happens. The limit is generous enough for normal play (a flask for a
  fusion, a few to throw), and only punishes a player who deliberately
  stockpiled.

Why this works as the anti-harvest rule: gathering flasks from the
distiller takes 10 turns of waiting between each (section 5), and however
many the player gathers by any means, more than six can never cross this
floor's stairs in either direction. In particular, a player cannot carry a
pile of harvested flasks up towards the shop on the sixth floor and sell
them all there for gold. Dropping the spares on this floor before using
the stairs is the player's way to keep six; carrying seven costs
everything.

## 7. Dwij, the petrified wizard

### 7.1 Where he stands and what he is

In the south-west of the hall stands a statue of Dwij, a wizard in robes, staff
in hand, grey and weathered. Beside him, immediately to his right, is a
small carved glyph stone like the gate's, but smaller and quiet. The statue
and both glyph stones block walking: the player can never enter their
tiles. Instead, a conversation is started by **trying to move onto the
character's tile** — walking into the wizard to engage him. The attempt
itself starts the talk, and the hero stays where he stands, on the tile
next to the wizard.

Dwij goes through five stages, and the player can tell them apart by looking
at him and by trying to talk to him:

1. **Silent stone.** While any monster still lives on the floor, the statue
   is just stone. Examining it describes a weathered wizard. Zapping its
   glyph with fire only earns: *"The stone eyes are dull…"* Nothing happens,
   apart from the spent charge.
2. **Listening stone.** When the last monster on the floor dies, something
   shifts in the south-west — a grinding of stone, heard across the hall.
   The statue's eyes are none the less stone-grey, but now, when the player
   tries to move onto his tile, the wizard **speaks** (section 7.2).
3. **Spoken-to stone.** After that first conversation, the glyph beside him
   glows faintly. It is ready to be woken.
4. **Awakened wizard.** Zapping the glowing glyph with **any Wand of
   Firebolt** — plain, upgraded, or fused; any fire hit will do — shatters
   the petrification. The stone becomes a living wizard in the same pose;
   trying to move onto his tile now starts his awakening conversation
   (section 7.4).
5. **Gone.** When that awakening conversation ends — finished properly, or
   skipped with Escape — the bubble closes and Dwij **walks away**: tile by
   tile across the south of the hall to the upstairs tile (where the player
   arrived), and disappears as he reaches it, as if he had climbed the
   stairs up. His tile is left empty, and he does not come back: for the
   rest of the game on this floor there is no wizard to talk to. The
   departure is remembered like everything else here — saving, reloading,
   or leaving and returning mid-walk finds him exactly where he had got to,
   still on his way.

### 7.2 Talking, in the game

Talking is shown as a **speech bubble beside the speaking character** —
floating next to the wizard's head on the map, with a small tail pointing
at him, wherever he happens to be. The same bubble will serve any future
character who has something to say.

- The bubble carries the speaker's name (Dwij, for this wizard) and shows
  one line of their words at a time, wrapped to fit. Long speeches simply
  make a taller bubble. If the wizard is near
  the edge of the screen, the bubble shifts to stay fully readable beside
  him.
- **Enter, Space, or tapping the bubble** moves to the next line. On the
  last line it offers to close instead.
- **Escape** closes the conversation early (skipping the rest).
- While a conversation is open, **time stands still**: monsters do not
  move, hunger does not grow, nothing ticks. Reading costs nothing.
- A conversation starts **only when the player tries to move onto the
  character's own tile** — walking past or stopping beside the wizard never
  starts one. The attempt engages the character: the hero does **not**
  actually move onto the wizard's tile, and stays on the neighbouring tile
  he tried to move from. Trying to move onto the listening statue's tile
  starts the first conversation after the floor is cleared (ended early by
  Escape if the player prefers); trying to move onto the newly awakened
  Dwij's tile starts his awakening conversation. Trying to move onto the
  silent statue's tile before it can speak starts nothing — the hero simply
  stays beside it, with its description available to examine as usual.
- **After the awakening conversation, Dwij leaves.** However that
  conversation ends — last line read, or skipped with Escape — the bubble
  closes and he sets off at once: walking one tile each turn (time flows
  normally again, though the cleared floor is quiet) from his statue spot
  across the south of the hall to the upstairs tile, the tile the player
  arrived on. The player may follow and watch. If the player is standing
  on the upstairs tile when he reaches it, Dwij waits on the neighbouring
  tile until it clears. Arriving on the upstairs tile, he disappears, as
  if he had climbed the stairs up. From then on his old tile is empty and
  there is nobody left to talk to on this floor.

### 7.3 Making sure the lesson can always be learned

The gate needs a strong fire wand, so the factory must make sure the player
can get one here. The assembler's crate, in the north-east of the hall,
**always holds two plain fire wands** side by side — a ready-made pair to
fuse — **no matter what the player arrived with**: no wands at all, one
fire wand, several wands of other kinds, an upgraded fire wand, or even a
fire wand already fused. Everyone finds the same pair waiting in the crate,
and can fuse the pair together, or fuse one of them with a fire wand they
brought, as they please.

One wrinkle to know: waking him costs one charge from whichever
fire wand the player zaps his glyph with. If that was one of the crate's
pair, the pair fused afterwards holds 5 of its 6 charges (waking him with a
fire wand brought from elsewhere leaves the crate's pair untouched at 6).
The gate needs six counting hits in a row, so the player waits — fighting,
exploring, or simply waiting — while the carried wand recovers a charge
every 20 turns, and only then starts pumping. A shut gate loses nothing by
waiting (section 4).

### 7.4 What the wizard says (draft)

1. **First conversation (from the stone).** His voice from inside the rock:
   *"I am Dwij. I turned myself to stone when the factory fell, to outlast
   the things that guard it, hoping someone would one day clear the hall
   and free me. Now that it is quiet, I can hear again. Strike the little
   glyph beside me with fire — only fire wakes me — and break this stone."*
2. **Awakening conversation.** He thanks the player, then teaches him how
   to fuse wands — and nothing else:
   *"Lay two wands of the same kind side by side on the floor. Throw a
   flask of liquid flame onto the floor immediately to their right, and
   the flames will fuse them into one stronger wand — their charges and
   damage added together, as strong as both of them in a single wand."*
There is no third conversation. As this one ends, Dwij walks to the
upstairs and disappears (section 7.1, stage 5); he is gone from the floor
for good.

## 8. Sounds

Sounds are the feedback for this floor's new events — the gate in
particular says nothing in words (section 2). The wand zaps
themselves, fusing wands, picking things up and burning keep the sounds
they already have; the new sounds layer on top of those at the moment of
impact. As elsewhere in the game, a sound plays when the player can
actually see the event it belongs to.

**The gate and its glyph**

- **A counting hit (6 or more fire damage):** a deep, heavy iron clank
  with a rattle of chains, as the gate lurches up one step.
- **A short fiery hit (less than 6):** a dull thud on stone, then a lower
  sinking clank as the gate drops back a step. No message — sound and
  movement only.
- **A hit from frost, lightning or blast:** a sharp metallic ping off the
  stone, with no rising at all (and the usual sinking clank as the turn
  passes).
- **The gate sinking on an idle turn:** a short descending groan of chain
  and iron, quieter than a counting hit, once per step sunk.
- **The sixth hit, locking open:** a louder final clank, the ratchet of
  chains locking into place, and a brief grinding settle as the gate
  comes fully to rest overhead.

**The distiller**

- **While a bottle is filling** (and the machine is in sight): soft,
  steady bubbling and dripping.
- **A flask becoming ready in the tray:** a small glass clink.
- **Production ending when the gate opens:** a fading sigh of steam, as
  the half-filled bottle picture goes empty.

**The stairs accident**

- A brief tumble from the backpack, then the loud crash of many glass
  flasks shattering at once, and a whoosh as the player catches fire.

**Dwij and the statue**

- **The last monster dying:** a low grinding of stone, heard across the
  hall — the sign that the statue has changed.
- **Trying to engage the silent stone:** a dull stone bump.
- **Fire zapping the silent glyph:** a hiss and sizzle on stone, with a
  dull tap — nothing wakes.
- **A conversation opening:** a soft pop as the speech bubble appears;
  advancing a line gives a tiny tick. While Dwij speaks from inside the
  stone, a faint creak of stone sits under his lines.
- **Waking him:** the crack of breaking stone, a whoosh of fire, and a
  bright chime as the petrification breaks.
- **His walk to the upstairs:** soft footsteps, one per tile, ending in
  footsteps climbing and fading upward as he disappears.

## 9. How the rest of the floor changes

- The old rule — *clear every monster to unlock the stairs* — is gone. The
  stairs are simply behind the gate. Monsters remain dangerous, and for
  the wizard's story they must all die before he can speak, but they no
  longer lock anything.
- Messages that used to talk about the security grid go away. In their
  place: a short welcome on arriving that the factory hums and the north
  corridor lies shut behind an iron gate, and the wizard's own words.
- The player's arrival point, the machines, the chests, the ration and the
  hidden room's gold all stay as they are. The corridor, gate room and
  statue are the only additions, and the wide stairs behind the gate
  replace the old stairs at the hall's east edge.
- A closed gate blocks **every** way through: walking, flying, levitation,
  spells and thrown objects all stop at it. Effects that move the player to
  a random spot must not drop them behind a closed gate.

## 10. Building it, step by step

Each step is finished and checked in play before the next begins.

1. **Agree the numbers and words.** The gate rule (6 damage, 6 steps,
   sinking each idle turn), the distiller's wait (10 turns), the stairs
   limit (more than 6 flasks carried across the factory stairs either way),
   Dwij's two conversations, and the gift-wand rules — settled on paper
   first,
   including the settled questions in section 11.
2. **Build the floor's shape.** The shifted hall, the 23-tile corridor, the
   gate and its glyph notch, the stairs room, the
   statue and its glyph, the gift wands by the crate, the first flask by
   the distiller. At this stage it is scenery the player can walk around
   and examine; nothing new behaves yet. Check: the floor reads clearly,
   the hidden room still works, monsters and loot never appear in the
   corridor or behind the gate.
3. **Make things behave.** Zaps against the gate glyph rise or sink it by
   the damage rule; the distiller bottles a new flask 10 turns after its
   tray stands empty; the gate locks open at six and stays; crossing the
   factory stairs in either direction with more than 6 flasks of liquid
   flame shatters them all and sets the player on fire. Check: a fused fire
   wand opens the gate in six straight zaps; a plain wand does not; an
   upgraded wand can; a flask taken from the tray starts the next bottle
   even though the player still carries the first — but once the gate is
   fully open no new bottle ever starts (a flask already finished in the
   tray can still be taken); crossing with 6 flasks is safe in both
   directions and with 7 loses them all — including going up towards the
   shop above, so a harvested pile cannot be sold there.
4. **Add Dwij and talking.** His five stages, the speech bubble beside him
   (read, advance, skip; time standing still), starting only when the
   player tries to move onto his tile — engaging him without entering his
   tile — and his two conversations.
   Check: he stays silent while monsters live, speaks when the player tries
   to move onto his tile after they are gone, wakes to a fire zap at his
   glyph, teaches the lesson clearly enough that a first-time player can
   fuse a pair and open the gate without outside help, and then walks to
   the upstairs and disappears, leaving his tile empty.
5. **Pictures and polish.** The portcullis rising step by step, glyphs
   glowing as their scenes progress, the statue as stone and as a living
   wizard, the distiller bottle filling as its flask brews, and every
   sound listed in section 8.
6. **Finish.** Remove the old stairs and the security-grid words; throw
   away old saved games cleanly; rewrite the floor's description in the
   help text; then a full playthrough of the floor from arrival to descent,
   checking saves and reloads mid-way (half-raised gate, wizard awake,
   distiller waiting) all come back exactly as left.

## 11. Settled questions

- **Q1 Statue glyph:** settled — **any Wand of Firebolt hit wakes Dwij**,
  whatever damage it deals. No 6-damage demand here.
- **Q2 Wand name:** settled — the gate and Dwij mean the **Wand of
  Firebolt**, the game's fire wand.
- **Q3 Gift wands:** settled — the crate always holds **two plain fire
  wands**, whatever the player arrived with (section 7.3).
- **Q4 Pacing numbers:** settled — a 10-turn distiller refill, six gate
  steps, and the 6-flask stairs limit, as written. Tune only after playing
  the floor.
- **Q6 Stairs-accident scope:** settled — the accident applies **only on
  floor 10's stairs, in both directions**: crossing between floor 10 and
  the floor below, and between floor 10 and the floor above (towards the
  shop on the sixth floor), so a harvested pile can neither be taken down
  nor sold above. It does not apply on stairs elsewhere in the dungeon.
  Note that ferrying six at a time (carry six across, come back, repeat)
  still works; the plan accepts that as slow, honest carrying rather than
  stockpiling.
- **Q5 Dwij afterwards:** settled — when his awakening conversation ends
  he walks to the upstairs and disappears (section 7.1, stage 5). He does
  not stay, follow the player, or use the gate.

## 12. Polish pass

None of this changes any rule. It only makes what already happens easier
to see and feel. Build it as one extra step after section 10, in this
order:

1. **Make the gate obviously move — and show all of it, lit.** Two pixels
   per step is far too subtle. The portcullis is drawn at its full height,
   two tiles tall, and **brightly lit**: pale steel with warm highlights
   (as if catching the glyph's fire-glow), so the entire gate stands out
   plainly against the dark corridor. No part of it is ever clipped by the
   tile above or swallowed by darkness. Each counting hit slides the whole
   panel up by about a quarter of a tile (roughly four pixels) smoothly,
   with a heavy shudder as it settles; sinking steps drop the same
   noticeable amount. When it locks fully open, the entire panel remains
   visible, raised clear above the passage against its lit housing. A
   short fire hit makes the gate shudder without rising; a wrong-element
   hit only pings off it.
2. **Impact feedback, still without words.** Counting hits throw up
   stone chips and dust at the glyph and flash its rune brighter the
   higher the gate stands; the locking hit shakes the gate row once,
   properly. Short hits get a duller shake and a few falling chips.
   Waking Dwij bursts stone chips outward with the crack.
3. **Smooth walks.** Dwij glides between tiles on his way to the
   upstairs instead of blinking tile to tile, and climbing the upstairs
   fades him upward rather than vanishing in place. His footsteps keep
   the one-tile-per-turn pace.
4. **Idle life.** Both glyph stones gently pulse their glow (the gate
   glyph's brightness still follows gate height). Living Dwij breathes:
   a subtle two-frame sway/bob while he stands awake.
5. **Sound variation.** The gate clank rises slightly in pitch with each
   step; the locking clank is the deepest and loudest. The sinking
   groan is quieter than a hit. A filling distiller bubbles continuously
   (softly, only while in sight) instead of occasional drips.
6. **Dialogue on touch screens.** Tapping the bubble advances (marked
   with its ▸ hint). Optional, playtest permitting: also advance on a
   tap anywhere outside the touch controls, so players are not hunting
   for the bubble — guarding only against the tap that engaged him
   being carried through.
7. **Playtest tuning.** A full browser run of the floor (arrival →
   Dwij → fuse the crate pair → six gate hits with a charged wand →
   descent, plus save/reload mid-states) on desktop and phone, then
   adjust the settled pacing numbers (10-turn refill, six gate steps,
   six-flask limit, and the five-of-six charges wrinkle when the waking
   zap used a gift wand) only if that run shows they chafe.
