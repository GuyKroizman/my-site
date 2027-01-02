import { paintMonster } from '../../src/games/rogue0/monsters/paintMonster.ts';
import { itemTextureDensity } from '../../src/games/rogue0/rendering.ts';
import fs from 'node:fs';
import { transformSync } from 'esbuild';
import { moduleStatements } from './rogue0-module-syntax.mjs';
import { applyAttackResult } from '../../src/games/rogue0/combatApplication.ts';
import { createInventoryActions, splitStackItem } from '../../src/games/rogue0/inventory.ts';
import { forgetInspectedEntity } from '../../src/games/rogue0/context.ts';
import { clearFloorSprite, clearItemUI, placeFloorItem } from '../../src/games/rogue0/itemPresentation.ts';
import { heroStatsText, heroHudView, heroStatRows, statusDurationLabel } from '../../src/games/rogue0/heroViewModel.ts';
import { createHeroNavigation } from '../../src/games/rogue0/heroNavigation.ts';
import { actionCost, suppressionDamageDuring } from '../../src/games/rogue0/timing.ts';
import { createHeroTargeting } from '../../src/games/rogue0/heroTargeting.ts';
import { createHeroInput } from '../../src/games/rogue0/heroInput.ts';
import { cursorDirection, hostileAtTile, isHostile } from '../../src/games/rogue0/heroControlRules.ts';
import { createTerrain } from '../../src/games/rogue0/terrain.ts';
import * as actorBodies from '../../src/games/rogue0/actorBodies.ts';
import * as footprint from '../../src/games/rogue0/footprint.ts';
import * as placement from '../../src/games/rogue0/placement.ts';
import { stashChasmFallen } from '../../src/games/rogue0/chasmDrops.ts';
import { potionSplashCells } from '../../src/games/rogue0/potionSplash.ts';
import * as combatFeedback from '../../src/games/rogue0/combatFeedback.ts';
import { showFireAbsorption } from '../../src/games/rogue0/floatingText.ts';
import * as tilePresentation from '../../src/games/rogue0/tiles.ts';
import { retireGemsFromSave } from '../../src/games/rogue0/saveRetiredGems.ts';
// Plain key constants; the module only imports Phaser as a type.
import * as projectileTextures from '../../src/games/rogue0/projectileTextures.ts';
import * as statIconTextures from '../../src/games/rogue0/statIconTextures.ts';
import * as statusIconTextures from '../../src/games/rogue0/statusIconTextures.ts';
import { onTap, withUiClick } from '../../src/games/rogue0/tapGuard.ts';
import * as sight from '../../src/games/rogue0/fov.ts';
import { bossArenaLayout } from '../../src/games/rogue0/bossArenas.ts';
import { dialogBubbleWrapWidth, layoutDialogBubble } from '../../src/games/rogue0/dialogBubbleLayout.ts';
import { playMonsterDeath } from '../../src/games/rogue0/monsters/monsterDeathVisuals.ts';
import * as equipmentGlyphs from '../../src/games/rogue0/equipmentGlyphs.ts';
import { addItemIcon } from '../../src/games/rogue0/itemIcon.ts';
import * as monsterBalance from '../../src/games/rogue0/monsterBalance.ts';
import { xpForHeroLevel } from '../../src/games/rogue0/progression.ts';
import { logStatusEffect, removeEffect as removeStatusEffect, tickEffects as tickStatusEffects } from '../../src/games/rogue0/effectLifecycle.ts';
import * as talentTree from '../../src/games/rogue0/talents/talentTree.ts';

// Cache only compilation, never exports or fixture state. Some large suites
// evaluate the same module repeatedly with different fake dependencies.
const compiled = new Map();
function compileLogic(path) {
  const source = fs.readFileSync(path, 'utf8');
  const cached = compiled.get(path);
  if (cached?.source === source) return cached.js;
  // Remove only static imports, leaving local names for the fixture to bind.
  // Work backwards so each range still refers to the original source.
  let stripped = source;
  for (const node of moduleStatements(path, source).reverse()) {
    if (node.type !== 'ImportDeclaration') continue;
    stripped = stripped.slice(0, node.start) + ';' + stripped.slice(node.end);
  }
  const { code: js } = transformSync(stripped, {
    sourcefile: path, loader: 'ts', target: 'es2022', format: 'cjs',
  });
  compiled.set(path, { source, js });
  return js;
}

// Compatibility harness for isolated-method suites. New boundary/integration
// tests should use normal module imports; this intentionally retains old fakes.
export function loadLogic(path, bindings = {}) {
  // Legacy fixtures previously got a fresh overlay by evaluating tiles.ts.
  // Keep that fixture ownership, but execute the complete extracted modules.
  if (path.endsWith('/tiles.ts')) return { ...tilePresentation, ...createTerrain() };
  // Store/stock fixtures load shop logic through stripped imports.
  if (path.endsWith('/store/shopStock.ts')) return { SHOP_FLOORS: [6, 11, 16, 21], isShopFloor: (floor) => [6,11,16,21].includes(floor), ...createTerrain(), ...bindings };
  // Keep these fixtures' explicitly injected vision boundary, even where the
  // combat/AI fixture supplies a different, partial movement-terrain fake.
  if (path.endsWith('/fov.ts')) return { ...sight,
    blocksSight: (map, x, y) => sight.blocksSight(map, x, y, bindings),
    hasLineOfSight: (map, x, y, tx, ty) => sight.hasLineOfSight(map, x, y, tx, ty, bindings),
    canSee: (map, x, y, tx, ty, radius) => sight.canSee(map, x, y, tx, ty, radius, bindings),
    computeFOV: (map, x, y, radius, ignoreObstacles) =>
      sight.computeFOV(map, x, y, radius, ignoreObstacles, bindings),
  };
  const js = compileLogic(path);
  // Use the real extracted operations with each legacy fixture's existing
  // effects/audio/log fakes. New inventory/view suites import modules directly.
  const heroInventory = createInventoryActions({
    log: (context, message) => bindings.dungeon.log(context, message),
    equipSound: (kind, cursed) => bindings.sfx.equip(kind, cursed),
    removeEntity: (context, entity) => bindings.removeEntity(context, entity),
    removeEffect: (entity, id) => bindings.removeEffect(entity, id),
    clearFloorSprite, clearItemUI, placeFloorItem,
  });
  const heroControls = {
    ...createHeroNavigation({ actionCost, suppressionDamageDuring, ...bindings }),
    ...createHeroTargeting(bindings),
    ...createHeroInput(bindings),
  };
  // Legacy fixtures may inject the real fusion module; otherwise a harmless
  // no-op keeps their isolated source evaluator loadable.
  const tryFuseWands = (...args) => bindings.tryFuseWands?.(...args);
  const dependencies = { paintMonster, itemTextureDensity, log: logStatusEffect, removeStatusEffect, tickStatusEffects, ...monsterBalance, xpForHeroLevel, retireGemsFromSave, ...talentTree, ...projectileTextures, ...statIconTextures, ...statusIconTextures, onTap, withUiClick, ...sight, applyAttackResult, heroInventory, heroControlsFor: () => heroControls, isHostile, hostileAtTile, cursorDirection,
    terrainFor: () => bindings.tiles ?? bindings, ...tilePresentation, ...actorBodies, ...footprint, ...placement, ...combatFeedback,
    forgetInspectedEntity, splitStackItem, placeFloorItem, stashChasmFallen, potionSplashCells, tryFuseWands, heroStatsText, heroHudView, heroStatRows, statusDurationLabel, bossArenaLayout, dialogBubbleWrapWidth, layoutDialogBubble, playMonsterDeath, ...equipmentGlyphs, addItemIcon, tryReviveHero: () => false,
    // Headless fixtures have no Phaser scene; real floating text is a visual no-op.
    showFireAbsorption, spawnEntityFloatingText: () => {}, tryBlessShoeRitual: () => false, ...bindings };
  const module = { exports: {} };
  // Keep fallback bindings outside the module scope. A module can declare its
  // own constants with the same names that we inject for its consumers.
  const evaluate = new Function('module', ...Object.keys(dependencies), `"use strict";\n(() => {\n${js}\n})();`);
  evaluate(module, ...Object.values(dependencies));
  return module.exports;
}
