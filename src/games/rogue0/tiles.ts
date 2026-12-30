// Terrain types and presentation for rogue0. Mutable overlays live in terrain.ts.
//
// The base walkable map (0 = floor, 1 = wall) stays the single source of
// truth for pathfinding, FOV and fog. Terrain features live here as a
// coordinate-keyed overlay (`"x,y"`) so doors/traps/grass/water/chasms can
// carry per-tile state without turning the base map into a tile enum.


export type TerrainFeature = "door" | "secretDoor" | "trap" | "grass" | "water" | "ice" | "chasm" | "portal" | "gate" | "glyph" | "statue" | "distillerTray"
  | "scientist" | "cellBars" | "labTank" | "labStill" | "labClock";

export type DoorState = "open" | "closed";
export type TrapState = "hidden" | "visible" | "triggered";
export type TrapKind = "dart" | "arrow" | "fire" | "frost" | "teleport" | "summon" | "alarm" | "geyser" | "confusion";

export type GlyphKind = 'gate' | 'statue';

export type TileState = {
  // Optical override for glass walls/crystal doors, independent of movement.
  blocksSight?: boolean;
  portal?: 'closed' | 'open';
  feature: TerrainFeature;
  door?: DoorState;
  trap?: TrapState;
  trapKind?: TrapKind;
  // Reusable traps stay visibly armed and activate on each new contact.
  trapReusable?: boolean;
  // Wand Factory gate: how far the portcullis has risen, 0 (shut) to 6 (locked open).
  gateHeight?: number;
  // Which glyph a standing glyph stone belongs to.
  glyphKind?: GlyphKind;
  // Dwij's stage on the factory floor: 0 silent stone, 1 listening stone,
  // 2 spoken-to stone, 3 awakened, 4 departing, 5 gone.
  statueState?: number;
  // Gate glyph only: simulation time at which the raised gate next sinks.
  nextDecayAt?: number;
  // Ice only: simulation time the water froze. Ice holds solid for
  // ICE_SOLID_TURNS, then melts one stage per turn (iceMeltStage 1-4) while
  // still behaving as ice, and becomes water at the end of the melt (see
  // iceMelt.ts). Absent on legacy saves; the first melt tick stamps it.
  iceFrozenAt?: number;
  iceMeltStage?: number;
  // Grass only: simulation time at which this tile catches fire as flames
  // spread from a neighbouring burned tile (one tile per turn).
  grassIgnitesAt?: number;
  // Distiller tray only: when its tray last stood empty, and when the next
  // flask becomes ready (empty + refill interval).
  bottleEmptySince?: number;
  bottleReadyAt?: number;
};

// Placement returned by mapgen so scene0 can populate this overlay.
export type FeaturePlacement = {
  blocksSight?: boolean;
  x: number;
  y: number;
  portal?: 'closed' | 'open';
  feature: TerrainFeature;
  door?: DoorState;
  trap?: TrapState;
  trapKind?: TrapKind;
  trapReusable?: boolean;
  gateHeight?: number;
  glyphKind?: GlyphKind;
  statueState?: number;
  nextDecayAt?: number;
  iceFrozenAt?: number;
  iceMeltStage?: number;
  grassIgnitesAt?: number;
  bottleEmptySince?: number;
  bottleReadyAt?: number;
};

// Terrain visuals are generated per feature (doors, traps, water, ice, chasm,
// grass); nothing here indexes an atlas any more.

const TRAP_LABELS: Record<TrapKind, string> = {
  dart: "dart trap (poisons)",
  arrow: "arrow trap (throw an object onto it to shoot the nearest character)",
  fire: "fire trap (burns)",
  frost: "frost trap (freezes)",
  teleport: "teleport trap",
  summon: "summoning trap (calls one Skeleton into an empty adjacent tile)",
  alarm: "alarm trap (wakes enemies within 8 tiles, even through walls)",
  geyser: "geyser trap (pushes grounded actors up to three tiles in their entry direction; diagonal entry pushes horizontally; can cause a chasm fall)",
  confusion: "confusion trap (confuses grounded actors for 4 time units; movement becomes random and can enter chasms)"
};

// Short names for the inspect choice list (the full text is the description).
const TRAP_SHORT_NAMES: Record<TrapKind, string> = {
  dart: "Dart trap",
  arrow: "Arrow trap",
  fire: "Fire trap",
  frost: "Frost trap",
  teleport: "Teleport trap",
  summon: "Summoning trap",
  alarm: "Alarm trap",
  geyser: "Geyser trap",
  confusion: "Confusion trap"
};

// Short terrain name for the inspect choice list. Returns undefined when the
// floor has nothing worth listing beside items: plain stone/wall, secret doors
// (still disguised) and hidden traps (invisible by design).
export function describeTileLabel(
  state: TileState | undefined,
  _isWall: boolean
): string | undefined {
  if (!state) return undefined;
  switch (state.feature) {
    case 'scientist': return 'Scientist';
    case 'cellBars': return 'Cell bars';
    case 'labTank': return 'Specimen tank';
    case 'labStill': return 'Potion still';
    case 'labClock': return 'Control panel';
    case "portal":
      return state.portal === 'open' ? 'Store portal' : 'Strange door';
    case "secretDoor":
      return undefined;
    case "door":
      return state.door === "closed" ? "Closed door" : "Open door";
    case "water":
      return "Water";
    case "ice":
      return "Ice";
    case "grass":
      return "Tall grass";
    case "chasm":
      return "Chasm";
    case "gate":
      return (state.gateHeight ?? 0) >= 6 ? "Open gate" : "Portcullis gate";
    case "glyph":
      return state.glyphKind === 'statue' ? "Glyph stone" : "Gate glyph";
    case "statue":
      return (state.statueState ?? 0) >= 3 ? "Dwij" : "Stone wizard";
    case "trap":
      if (state.trap === "hidden") return undefined;
      return `${state.trap === "triggered" ? "Triggered " : ""}${TRAP_SHORT_NAMES[state.trapKind ?? "dart"]}`;
  }
  return undefined;
}

// Inspect this terrain only when there is no inspectable occupant on the tile.
export function isBackgroundTerrain(state: TileState | undefined): boolean {
  return state?.feature === 'grass' || state?.feature === 'water' ||
    state?.feature === 'chasm' || (state?.feature === 'door' && state.door === 'open');
}

// Human-readable description of a tile for the Inspect command.
export function describeTile(
  state: TileState | undefined,
  isWall: boolean
): string {
  if (state) {
    switch (state.feature) {
      case 'scientist': return 'A scientist in a white lab coat. Walk into them or tap them to talk.';
      case 'cellBars': return 'Heavy iron bars. The middle section has slid aside.';
      case 'labTank': return 'Bubbles rise through luminous fluid in a sealed glass tank.';
      case 'labStill': return 'A potion boils over a low flame. Hot vapour curls from the flask.';
      case 'labClock': return 'A ticking clock and a bank of pressure dials.';
      case "portal":
        return state.portal === 'open'
          ? 'An open door with a swirling portal inside. Move toward it to enter the store. Only the hero can enter.'
          : 'A strange door. Move toward it once to open it.';
      case "secretDoor":
        return "A wall.";
      case "door":
        return state.door === "closed"
          ? "A closed door. Walk into it to open."
          : "An open door.";
      case "water":
        return "Water. Douses fire; frost turns it to ice. Shock hits arc through connected water into other grounded actors, including the caster.";
      case "ice":
        return "Ice. Grounded entry slows movement for 2 time units. Burning actors melt it back to water. Does not conduct shock. Holds solid for 20 turns, then melts over 4 turns — it still slows you while melting — before becoming water.";
      case "grass":
        return "Tall grass. Blocks sight in both directions; only adjacent observers see a hiding occupant, though chests and mimics show above it. Walking onto it tramples it into bare floor, and fire burns it, spreading one tile per turn.";
      case "chasm":
        return "A chasm. Only levitation allows safe passage.";
      case "gate": {
        const height = state.gateHeight ?? 0;
        return height >= 6
          ? "An open portcullis gate. The way through stands clear."
          : height > 0
            ? `A part-raised portcullis gate, ${height} of 6 steps up. It blocks the way while it is down.`
            : "A shut portcullis gate. It blocks the way while it is down.";
      }
      case "glyph":
        return state.glyphKind === 'statue'
          ? "A small carved glyph stone beside the statue."
          : "A carved glyph stone beside the gate, chains running from it into the portcullis.";
      case "statue":
        return (state.statueState ?? 0) >= 3
          ? "Dwij, a living wizard freed from stone."
          : "The stone statue of a wizard in robes, staff in hand.";
      case "trap": {
        // Hidden traps are invisible — inspect must not reveal them.
        if (state.trap === "hidden") return "Stone floor.";
        const label = TRAP_LABELS[state.trapKind ?? "dart"] ?? "trap";
        if (state.trap === "triggered") return `A triggered ${label}.`;
        return `A ${label}. ${state.trapReusable
          ? "Reusable: triggers on each entry; remains armed."
          : "Single-use: spent after activation."}`;
      }
    }
  }
  return isWall ? "A wall." : "Stone floor.";
}
