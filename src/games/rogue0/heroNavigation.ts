import type { Entity } from './entity';
import type { HeroControlHost, HeroControlServices, TilePosition } from './heroControlTypes';
import { hostileBodyAtTile, isHostile, pickupMessage } from './heroControlRules.ts';
import { actorHasVisibleTile, actorIsConcealed } from './actorVisibility.ts';

// Any deliberate click/tap interrupts auto-walk. Map-tap handlers call this
// first and plan a replacement route only when no route was running; UI taps
// simply leave the hero standing instead of resuming the old route when
// their modal closes.
export function cancelAutoWalk(
  hero: Pick<HeroControlHost, 'walkPath' | 'walkTargetEntity'> | undefined | null,
): void {
  if (!hero) return;
  hero.walkPath = [];
  hero.walkTargetEntity = undefined;
}

// Path planning and movement policy. The scheduler/terrain still own movement
// execution; these operations never advance time except through spendTurn().
export function createHeroNavigation(services: HeroControlServices) {
  const { dungeon, hasEffect, isGrassConcealed, isModalOpen,
    actionCost, suppressionDamageDuring, terrainFeatureAt } = services;
  // Count a tile the hero actually walked onto toward familiarity of the
  // worn armor and the wielded weapon. Forced displacement, teleports and
  // falls do not end on the intended tile, so they never reach either
  // through this helper.
  const noteWalkedStep = (hero: HeroControlHost, x: number, y: number): void => {
    if (hero.x === x && hero.y === y) {
      (hero as { armor?: Entity }).armor?.learnArmorFromStep?.();
      (hero as { weapon?: Entity }).weapon?.learnWeaponFromStep?.();
    }
  };
  // Route to the nearest tile beside a blocking statue, with the statue tile
  // itself appended as a final bump step (see stepAutoWalk).
  const statueWalkPath = (hero: HeroControlHost, tx: number, ty: number): TilePosition[] => {
    let approach: ReturnType<typeof dungeon.findPath> | undefined;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const path = dungeon.findPath(hero.x!, hero.y!, tx + dx, ty + dy, true, true, hero);
      if (path.length > 0 && (!approach || path.length < approach.length)) approach = path;
    }
    return approach
      ? [...approach.slice(1).map(([x, y]) => ({ x, y })), { x: tx, y: ty }]
      : [{ x: tx, y: ty }];
  };
  return {
    nextStepToward(hero: HeroControlHost, tx: number, ty: number): TilePosition | null {
      if (hero.x === undefined || hero.y === undefined) return null;
      const path = dungeon.findPath(hero.x, hero.y, tx, ty, true, true, hero);
      return path.length > 1 ? { x: path[1][0], y: path[1][1] } : null;
    },

    setWalkTarget(hero: HeroControlHost, tx: number, ty: number, target?: Entity): void {
      if (hero.x === undefined || hero.y === undefined) return;
      hero.walkTargetEntity = target && isHostile(target) ? target : undefined;
      if (hero.tryStepIntoChasm(tx, ty)) return;
      hero.context.onResumeFollow?.();
      // A new command acknowledges current threats, never enemies discovered
      // later on the route. Track identities, not their last seen positions.
      hero.acknowledgedWalkEnemies = new Set(hero.context.entities.filter(entity =>
        isHostile(entity) && entity.healthPoints > 0 &&
        hero.context.visibleTiles.has(`${entity.x},${entity.y}`) &&
        !isGrassConcealed(entity.x, entity.y, hero.x, hero.y)));
      // A tap on Dwij's statue cannot path onto its (blocking) tile, so route
      // to the nearest neighbouring tile and append the statue as a final
      // bump step; stepAutoWalk engages him on arrival, like a manual bump.
      if (terrainFeatureAt?.(tx, ty) === 'statue') {
        hero.walkPath = statueWalkPath(hero, tx, ty);
        return;
      }
      const path = dungeon.findPath(hero.x, hero.y, tx, ty, true, true, hero);
      hero.walkPath = path.length > 1 ? path.slice(1).map(([x, y]) => ({ x, y })) : [];
    },

    stepAutoWalk(hero: HeroControlHost): void {
      if (isModalOpen(hero.context) || hero.walkPath.length === 0) return;
      if (hero.context.entities.some(entity => isHostile(entity) && entity.healthPoints > 0 &&
          !hero.acknowledgedWalkEnemies.has(entity) &&
          hero.context.visibleTiles.has(`${entity.x},${entity.y}`) &&
          !isGrassConcealed(entity.x, entity.y, hero.x, hero.y))) {
        hero.walkPath = [];
        hero.walkTargetEntity = undefined;
        return;
      }
      if (!hero.canAct()) return;

      // Pursue visible moving targets; stop on death, or continue to the last
      // known tile when a target leaves sight. Never chase an unseen position.
      if (hero.walkTargetEntity) {
        const target = hero.walkTargetEntity;
        const alive = isHostile(target) && target.healthPoints > 0 &&
          target.x !== undefined && target.y !== undefined && hero.context.entities.includes(target);
        if (!alive || hero.x === undefined || hero.y === undefined) {
          hero.walkTargetEntity = undefined;
          hero.walkPath = [];
          return;
        }
        if (!hero.context.visibleTiles || !actorHasVisibleTile(target, hero.context.visibleTiles) ||
            actorIsConcealed(target,
              (x, y) => isGrassConcealed(x, y, hero.x, hero.y))) {
          hero.walkTargetEntity = undefined;
        } else {
          const path = dungeon.findPath(hero.x, hero.y, target.x!, target.y!, true, true, hero);
          hero.walkPath = path.length > 1 ? path.slice(1).map(([x, y]) => ({ x, y })) : [];
          if (hero.walkPath.length === 0) {
            hero.walkTargetEntity = undefined;
            return;
          }
        }
      }
      const destination = hero.walkPath[hero.walkPath.length - 1];
      // Arriving beside a tapped statue engages Dwij instead of trying (and
      // failing) to path onto its blocking tile.
      if (destination && hero.x !== undefined && hero.y !== undefined &&
          Math.max(Math.abs(hero.x - destination.x), Math.abs(hero.y - destination.y)) === 1 &&
          !hasEffect(hero, 'rooted') && !hasEffect(hero, 'confused') &&
          hero.context.onStatueBump?.(destination.x, destination.y)) {
        hero.walkPath = [];
        hero.walkTargetEntity = undefined;
        return;
      }
      // No path exists onto the blocking statue tile, so follow the planned
      // approach steps instead of replanning toward it (replanning if the
      // hero was displaced away from the next planned step).
      let step: TilePosition | null = null;
      if (destination) {
        if (terrainFeatureAt?.(destination.x, destination.y) === 'statue') {
          const planned = hero.walkPath[0];
          const plannedAdjacent = planned && hero.x !== undefined && hero.y !== undefined &&
            Math.max(Math.abs(hero.x - planned.x), Math.abs(hero.y - planned.y)) === 1;
          if (!plannedAdjacent) hero.walkPath = statueWalkPath(hero, destination.x, destination.y);
          step = hero.walkPath[0] ?? null;
        } else {
          step = hero.nextStepToward(destination.x, destination.y);
        }
      }
      if (!step) {
        hero.walkPath = [];
        hero.walkTargetEntity = undefined;
        return;
      }
      const entity = hostileBodyAtTile(hero.context, step.x, step.y) ??
        dungeon.entityAtTile(hero.context, step.x, step.y);
      // Forecast the actual action before mutating terrain or picking up loot.
      // Haste speeds movement, not opening a door or searching a container.
      const action = entity && isHostile(entity) ? 'attack'
        : hasEffect(hero, 'confused') ? 'move'
        : entity?.type === 'item' ? (entity.isContainer ? 'use' : 'move')
        : services.getDoorState?.(step.x, step.y) === 'closed' ? 'openDoor' : 'move';
      const duration = actionCost(hero, action, hero.currentWeapon()?.attackDelay ?? hero.attackDelay);
      if (suppressionDamageDuring(hero.context.simulationTime ?? 0, duration,
          hero.suppression, hero.suppressionDrain) >= hero.healthPoints) {
        cancelAutoWalk(hero);
        dungeon.log(hero.context, 'Auto-walk stopped: the affliction would kill you. Drink an antidote or heal before continuing.');
        return;
      }
      // A dormant mimic is disguised as a chest. Even if a route slips one
      // into the next step (a mimic restored or spawned mid-route), never
      // bump-attack it: stop rather than wake it. A mimic the hero explicitly
      // targeted is a deliberate attack, so keep that behaviour.
      if (entity && isHostile(entity) && entity.isDormantMimic &&
          hero.walkTargetEntity !== entity) {
        hero.walkPath = [];
        hero.walkTargetEntity = undefined;
        return;
      }
      if (entity && isHostile(entity)) {
        hero.walkPath = [];
        hero.walkTargetEntity = undefined;
        if (hero.canAct()) {
          const weapon = hero.currentWeapon();
          if (weapon) {
            const ranged = weapon.range() > 0 ? weapon.attackTile : 0;
            dungeon.attackEntity(hero.context, hero, entity, ranged, weapon.tint, weapon.damageType);
            hero.spendTurn('attack');
          }
        }
        return;
      }
      if (hasEffect(hero, 'rooted')) {
        hero.walkPath = [];
        hero.walkTargetEntity = undefined;
        return;
      }
      if (hasEffect(hero, 'confused') && dungeon.confusedMove(hero.context, hero)) return;
      if (entity && entity.type === 'item') {
        hero.walkPath = [];
        if (entity.isContainer) {
          entity.openContainer();
          return;
        }
        if (hero.addItem(entity)) {
          dungeon.itemPicked(entity);
          dungeon.log(hero.context, pickupMessage(entity));
        }
        // A rejected pickup leaves the item on the floor, not an obstacle.
        hero.spendTurn('move');
        dungeon.moveEntityTo(hero.context, hero, step.x, step.y);
        noteWalkedStep(hero, step.x, step.y);
        return;
      }
      if (dungeon.openDoor(step.x, step.y)) {
        hero.spendTurn('openDoor');
        return;
      }
      if (dungeon.isWalkableTile(hero.context, step.x, step.y)) {
        hero.walkPath.shift();
        hero.spendTurn('move');
        dungeon.moveEntityTo(hero.context, hero, step.x, step.y);
        noteWalkedStep(hero, step.x, step.y);
      } else {
        hero.walkPath = [];
        hero.walkTargetEntity = undefined;
      }
    },

    tryStepIntoChasm(hero: HeroControlHost, x: number, y: number): boolean {
      if (!dungeon.canEnterChasm(hero.context, hero, x, y)) return false;
      hero.walkPath = [];
      hero.inputBuffer = [];
      if (!hero.canAct() || isModalOpen(hero.context)) return true;
      const warning = hero.context.floor === 25 ? 'You will fall to your death.'
        : 'You will fall to the level below, take 70% of your maximum HP in damage and bleed for 7 turns (worse on deeper floors).';
      const floor = hero.context.floor, originX = hero.x, originY = hero.y;
      hero.context.onConfirmChasm?.(warning, () => {
        if (hero.context.floor !== floor || hero.x !== originX || hero.y !== originY ||
            hero.healthPoints <= 0 || !hero.canAct() || isModalOpen(hero.context)) return;
        if (dungeon.stepIntoChasm(hero.context, hero, x, y)) hero.spendTurn('move');
      });
      return true;
    },

    stepManually(hero: HeroControlHost, dx: number, dy: number): void {
      if (!hero.canAct()) return;
      const context = hero.context;
      const oldX = hero.x!, oldY = hero.y!;
      let newX = oldX + dx, newY = oldY + dy;
      if (hasEffect(hero, 'confused') && dungeon.entityAtTile(context, newX, newY)?.type !== 'enemy' &&
          dungeon.confusedMove(context, hero)) return;
      context.onResumeFollow?.();
      hero.walkPath = [];
      if (!dungeon.canStepBetween(oldX, oldY, newX, newY, hero)) return;
      // A direction key onto a revealed trap is deliberate: walk onto it and let
      // the movement trigger it. Only automatic navigation routes around traps.
      if (hasEffect(hero, 'rooted') && dungeon.entityAtTile(context, newX, newY)?.type !== 'enemy') return;
      if (context.onPortalBump?.(newX, newY)) return;
      if (context.onStatueBump?.(newX, newY)) return;
      if (hero.tryStepIntoChasm(newX, newY)) return;
      if (dungeon.openDoor(newX, newY)) {
        hero.spendTurn('openDoor');
        return;
      }
      if (!dungeon.isWalkableTile(context, newX, newY)) {
        const entity = hostileBodyAtTile(context, newX, newY) ??
          dungeon.entityAtTile(context, newX, newY);
        if (entity && isHostile(entity)) {
          const weapon = hero.currentWeapon();
          if (!weapon) return;
          const ranged = weapon.range() > 0 ? weapon.attackTile : 0;
          dungeon.attackEntity(context, hero, entity, ranged, weapon.tint, weapon.damageType);
          hero.spendTurn('attack');
        }
        if (entity && entity.type === 'item' && !hasEffect(hero, 'rooted')) {
          if (entity.isContainer) {
            entity.openContainer();
            return;
          }
          if (hero.addItem(entity)) {
            dungeon.itemPicked(entity);
            dungeon.log(context, pickupMessage(entity));
          }
        } else {
          newX = oldX; newY = oldY;
        }
      }
      if (newX !== oldX || newY !== oldY) {
        if (hasEffect(hero, 'rooted')) return;
        hero.spendTurn('move');
        dungeon.moveEntityTo(context, hero, newX, newY);
        noteWalkedStep(hero, newX, newY);
      }
    },
  };
}
