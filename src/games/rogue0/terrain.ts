import type { GameContext } from './context';
import type { DoorState, FeaturePlacement, TerrainFeature, TileState, TrapKind, TrapState } from './tiles';

type StoredTile = TileState & { x: number; y: number };

// One active-floor overlay per run. No renderer, active-run pointer, or shared
// feature map: callers may also create independent stores for tools/tests.
export function createTerrain() {
  const features = new Map<string, StoredTile>();
  const key = (x: number, y: number) => `${x},${y}`;
  // A width/height of 0 or an omitted bound means "unknown": only reject
  // coordinates that cannot index any map (NaN, negatives, non-integers).
  const inBounds = (x: number, y: number, width?: number, height?: number): boolean => {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) return false;
    if (width !== undefined && x >= width) return false;
    if (height !== undefined && y >= height) return false;
    return true;
  };

  function setFeature(x: number, y: number, feature: TerrainFeature,
    opts: { door?: DoorState; portal?: 'closed' | 'open'; trap?: TrapState; trapKind?: TrapKind; trapReusable?: boolean; blocksSight?: boolean; gateHeight?: number; glyphKind?: TileState['glyphKind']; statueState?: number; nextDecayAt?: number; iceFrozenAt?: number; iceMeltStage?: number; grassIgnitesAt?: number; bottleEmptySince?: number; bottleReadyAt?: number } = {}): void {
    const k = key(x, y);
    const existing = features.get(k);
    const wasIce = existing?.feature === 'ice';
    const wasGrass = existing?.feature === 'grass';
    const stored: StoredTile = existing ?? { feature, x, y };
    stored.feature = feature;
    if (feature === 'portal') stored.portal = opts.portal ?? stored.portal ?? 'closed';
    else delete stored.portal;
    stored.blocksSight = opts.blocksSight;
    if (feature === 'gate') stored.gateHeight = Math.max(0, Math.min(6, Math.floor(opts.gateHeight ?? stored.gateHeight ?? 0)));
    else delete stored.gateHeight;
    if (feature === 'glyph') {
      stored.glyphKind = opts.glyphKind ?? stored.glyphKind ?? 'gate';
      if (opts.nextDecayAt !== undefined && Number.isFinite(opts.nextDecayAt)) stored.nextDecayAt = opts.nextDecayAt;
      else delete stored.nextDecayAt;
    } else {
      delete stored.glyphKind;
      delete stored.nextDecayAt;
    }
    if (feature === 'statue') stored.statueState = Math.max(0, Math.min(5, Math.floor(opts.statueState ?? stored.statueState ?? 0)));
    else delete stored.statueState;
    if (feature === 'ice') {
      // A fresh freeze stamps its clock; re-setting an existing ice tile
      // (stage ticks, snapshot restores) keeps the original freeze time
      // unless the caller supplies a new one. Stage 0 is the default and
      // stays absent so bare/legacy ice snapshots round-trip unchanged.
      stored.iceFrozenAt = Number.isFinite(opts.iceFrozenAt) ? opts.iceFrozenAt
        : wasIce ? stored.iceFrozenAt : undefined;
      if (stored.iceFrozenAt === undefined) delete stored.iceFrozenAt;
      const requestedStage = opts.iceMeltStage;
      const stage = Number.isFinite(requestedStage)
        ? Math.max(0, Math.min(4, Math.floor(requestedStage as number)))
        : wasIce ? (stored.iceMeltStage ?? 0) : 0;
      if (stage > 0) stored.iceMeltStage = stage;
      else delete stored.iceMeltStage;
    } else {
      delete stored.iceFrozenAt;
      delete stored.iceMeltStage;
    }
    if (feature === 'grass') {
      // A scheduled spread keeps its turn unless the caller supplies a new
      // one; re-setting grass (snapshot restore) preserves the clock.
      stored.grassIgnitesAt = Number.isFinite(opts.grassIgnitesAt) ? opts.grassIgnitesAt
        : wasGrass ? stored.grassIgnitesAt : undefined;
      if (stored.grassIgnitesAt === undefined) delete stored.grassIgnitesAt;
    } else {
      delete stored.grassIgnitesAt;
    }
    if (feature === 'distillerTray') {
      if (opts.bottleEmptySince !== undefined && Number.isFinite(opts.bottleEmptySince)) stored.bottleEmptySince = opts.bottleEmptySince;
      else delete stored.bottleEmptySince;
      if (opts.bottleReadyAt !== undefined && Number.isFinite(opts.bottleReadyAt)) stored.bottleReadyAt = opts.bottleReadyAt;
      else delete stored.bottleReadyAt;
    } else {
      delete stored.bottleEmptySince;
      delete stored.bottleReadyAt;
    }
    if (feature === 'door') {
      stored.door = opts.door ?? stored.door ?? 'closed';
      delete stored.trap;
      delete stored.trapKind;
      delete stored.trapReusable;
    } else if (feature === 'trap') {
      stored.trap = opts.trap ?? stored.trap ?? 'hidden';
      stored.trapKind = opts.trapKind ?? stored.trapKind ?? 'dart';
      // Teleport traps never expend their charge, including older saves.
      stored.trapReusable = stored.trapKind === 'teleport' || (opts.trapReusable ?? stored.trapReusable ?? false);
      delete stored.door;
    } else {
      delete stored.door;
      delete stored.trap;
      delete stored.trapKind;
      delete stored.trapReusable;
    }
    features.set(k, stored);
  }

  function getFeature(x: number, y: number): TerrainFeature | undefined {
    return features.get(key(x, y))?.feature;
  }

  // Terrain stays visible; occupants beyond adjacent tiles are concealed.
  function isGrassConcealed(x: number | undefined, y: number | undefined,
    observerX: number | undefined, observerY: number | undefined): boolean {
    return x !== undefined && y !== undefined && observerX !== undefined && observerY !== undefined &&
      getFeature(x, y) === 'grass' && Math.max(Math.abs(x - observerX), Math.abs(y - observerY)) > 1;
  }

  function getTileState(x: number, y: number): TileState | undefined {
    return features.get(key(x, y));
  }

  function clearFeature(x: number, y: number): void { features.delete(key(x, y)); }
  function clearAllFeatures(): void { features.clear(); }

  function getDoorState(x: number, y: number): DoorState | undefined {
    const tile = features.get(key(x, y));
    return tile?.feature === 'door' ? tile.door : undefined;
  }

  function setDoorState(x: number, y: number, state: DoorState): void {
    const tile = features.get(key(x, y));
    if (!tile || tile.feature !== 'door') return;
    tile.door = state;
  }

  function getTrapState(x: number, y: number): TrapState | undefined {
    const tile = features.get(key(x, y));
    return tile?.feature === 'trap' ? tile.trap : undefined;
  }

  function setTrapState(x: number, y: number, state: TrapState): void {
    const tile = features.get(key(x, y));
    if (!tile || tile.feature !== 'trap') return;
    tile.trap = state;
  }

  // Consume activation before its effect: teleports can move actors. Reusable
  // traps reveal themselves and stay armed, with no timer between entries.
  function activateTrap(x: number, y: number): boolean {
    const tile = features.get(key(x, y));
    if (!tile || tile.feature !== 'trap' || tile.trap === 'triggered') return false;
    tile.trap = tile.trapReusable ? 'visible' : 'triggered';
    return true;
  }

  function getTrapKind(x: number, y: number): TrapKind | undefined {
    const tile = features.get(key(x, y));
    return tile?.feature === 'trap' ? tile.trapKind : undefined;
  }

  function isBlocking(x: number, y: number): boolean {
    const tile = features.get(key(x, y));
    if (!tile) return false;
    if (tile.feature === 'door' && tile.door === 'closed') return true;
    if (tile.feature === 'gate') return (tile.gateHeight ?? 0) < 6;
    if (tile.feature === 'glyph' || tile.feature === 'scientist' || tile.feature === 'cellBars' ||
        tile.feature === 'labTank' || tile.feature === 'labStill' || tile.feature === 'labClock') return true;
    if (tile.feature === 'statue') return (tile.statueState ?? 0) < 5;
    return tile.feature === 'chasm' || tile.feature === 'secretDoor' || tile.feature === 'portal';
  }

  function forEachFeature(callback: (x: number, y: number, state: TileState) => void): void {
    features.forEach(tile => callback(tile.x, tile.y, tile));
  }

  // dungeon.initialize applies the overlay after building its base grid. A
  // checkpoint or a floor generated against a different map can carry a feature
  // outside the current bounds (e.g. saved before floor 1 shrank to 50x40),
  // which would make setWalkableAt index a cell that does not exist.
  function applyToPathGrid(grid: { setWalkableAt(x: number, y: number, walkable: boolean): void;
      readonly width?: number; readonly height?: number }): void {
    features.forEach(tile => {
      if (!inBounds(tile.x, tile.y, grid.width, grid.height)) return;
      if (isBlocking(tile.x, tile.y)) grid.setWalkableAt(tile.x, tile.y, false);
    });
  }

  /** Drops placements that fall outside a width x height map and returns them so
   * the caller can report what was discarded. Keeping them would also keep them
   * in snapshots, so a healed save never reloads them again. */
  function pruneToBounds(width: number, height: number): FeaturePlacement[] {
    const dropped: FeaturePlacement[] = [];
    for (const [mapKey, tile] of features) {
      if (inBounds(tile.x, tile.y, width, height)) continue;
      features.delete(mapKey);
      dropped.push(tile);
    }
    return dropped;
  }

  // Keep v1 FeaturePlacement records detached from live state in both
  // directions. Visiting a floor must not mutate another floor's snapshot.
  function snapshot(): FeaturePlacement[] {
    return Array.from(features.values(), tile => ({ ...tile }));
  }

  function restore(placements: FeaturePlacement[]): void {
    clearAllFeatures();
    for (const tile of placements) setFeature(tile.x, tile.y, tile.feature, tile);
  }

  return { setFeature, getFeature, isGrassConcealed, getTileState, clearFeature,
    clearAllFeatures, getDoorState, setDoorState, getTrapState, setTrapState,
    activateTrap, getTrapKind, isBlocking, forEachFeature, applyToPathGrid, pruneToBounds,
    snapshot, restore };
}

export type Terrain = ReturnType<typeof createTerrain>;

// Runtime-only association: context/scene cycles can be collected after a run,
// and neither this store nor its functions enter the saved entity graph.
const terrains = new WeakMap<GameContext, Terrain>();
export function terrainFor(context: GameContext): Terrain {
  let terrain = terrains.get(context);
  if (!terrain) {
    terrain = createTerrain();
    terrains.set(context, terrain);
  }
  return terrain;
}
