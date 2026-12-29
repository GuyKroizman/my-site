import { loadLogic } from './rogue0-logic-loader.mjs';
import * as theme from '../../src/games/rogue0/dungeonTheme.ts';
import * as rendering from '../../src/games/rogue0/rendering.ts';
import * as chasm from '../../src/games/rogue0/chasmVisuals.ts';
import * as water from '../../src/games/rogue0/waterVisuals.ts';
import * as ice from '../../src/games/rogue0/iceVisuals.ts';
import * as trap from '../../src/games/rogue0/trapVisuals.ts';

// Exercise the complete scene prototype rather than copying a range of private
// methods. The caller provides the tile overlay and fake Phaser display objects.
export function createTerrainScene(terrain) {
  const { Scene0 } = loadLogic('src/games/rogue0/scene0.ts', {
    Phaser: { Scene: class {} },
    terrainFor: () => terrain,
    dungeon: { getCurrentLevel: () => [[0]] },
    ...theme, ...rendering, ...chasm, ...water, ...ice, ...trap,
  });
  return Object.create(Scene0.prototype);
}
