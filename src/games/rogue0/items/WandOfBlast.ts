import Wand from './wand';
import type { GameContext } from '../context';
import type { Entity } from '../entity';
import dungeon from '../dungeon';
import { actorFootprint } from '../actorBodies';
import { footprintTiles } from '../footprint';

const BLAST_DESCRIPTION = 'Unleashes a shockwave of raw magical force that hurls its target away.';

export default class WandOfBlast extends Wand {
  constructor(context: GameContext, x?: number, y?: number) {
    super(context, {
      name: 'Wand of Blast',
      description: BLAST_DESCRIPTION,
      attackTile: 1,
      damageType: 'magic',
      charges: 3,
    }, x, y);
  }

  get damageBounds(): readonly [number, number] { return [0, 0]; }

  get blastDistance(): number { return 5 + Math.max(0, this.level); }

  get baseDescription(): string {
    // Use the current flavor even when an older save carries an outdated description.
    return `${BLAST_DESCRIPTION} Push distance: ${this.blastDistance} tiles. Charges: ${this.charges}/${this.maxCharges}.`;
  }

  applySpecialImpact(caster: Entity, target: Entity): boolean {
    if (caster.x === undefined || caster.y === undefined || target.x === undefined || target.y === undefined) return true;
    // Push-immune targets (the Writhing Maw) shrug the blast off entirely:
    // no displacement, slam or recoil. The charge was already spent when
    // the wand fired; the blast still rouses a sleeper like any noise.
    if (target.pushImmune) {
      target.hearNoise(target.x, target.y);
      dungeon.log(this.context, `${target.name} is immune to being pushed!`);
      return true;
    }
    const dx = Math.sign(target.x - caster.x);
    const dy = Math.sign(target.y - caster.y);
    // Check the whole body, not just the anchor of a large enemy. Capture this
    // before pushing/killing the target, so recoil also happens on a fatal fall.
    const adjacent = [...footprintTiles(actorFootprint(target), target.x, target.y)]
      .some(([x, y]) => Math.max(Math.abs(x - caster.x!), Math.abs(y - caster.y!)) === 1);
    dungeon.blastPush(this.context, target, dx, dy, this.blastDistance);
    if (adjacent) dungeon.blastPush(this.context, caster, -dx, -dy, this.blastDistance);
    return true;
  }
}
