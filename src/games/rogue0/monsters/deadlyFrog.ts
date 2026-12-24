import Monster from "./monster";
import { monsterStats, MONSTER_XP } from '../monsterBalance';
import type { GameContext } from "../context";
import { announceDeath } from "../combatFeedback";
import { DEADLY_FROG_TEXTURE, generateDeadlyFrogTexture } from "./deadlyFrogTexture";

// A poison-frog encounter: half the wounds it survives vent a toxic cloud, and
// its death always releases one more. The gas itself cannot poison the frog.
export const FROG_GAS_VENT_CHANCE = 0.5;
export default class DeadlyFrog extends Monster {
  constructor(context: GameContext, x?: number, y?: number) {
    if (context.scene) generateDeadlyFrogTexture(context.scene);
    super(context, {
      name: "Deadly Frog",
      musicCue: 'deadlyFrog',
      description: "A bloated frog with poison warts. Half the wounds it survives vent slow-spreading gas that deals 3 poison damage per turn, and its death always releases a final cloud. Retreat quickly to avoid the gas. Poison cannot harm it.",
      textureKey: DEADLY_FROG_TEXTURE,
      ...monsterStats('frog', context.floor),
      movementSpeed: 1,
      attackDelay: 1,
      visionRadius: 6,
      protection: 0,
      xp: MONSTER_XP.frog,
      range: 0,
      poisonImmune: true
    }, x, y);
  }

  // Covers every damage source, including wands (which skip `onHitBy`). A
  // surviving wound vents gas only half the time. A lethal blow is handled by
  // the death cloud instead, so one hit never vents two clouds.
  takeDamage(amount: number, interruptNavigation = true): void {
    const wasAlive = this.healthPoints > 0;
    super.takeDamage(amount, interruptNavigation);
    if (amount > 0 && wasAlive && this.healthPoints > 0 && Math.random() < FROG_GAS_VENT_CHANCE) this.releaseGas();
  }

  // Death always vents, whatever the killing blow would have rolled.
  onDestroy(): void {
    this.releaseGas();
    announceDeath(this.context, this, `${this.name} bursts in a cloud of poison gas!`);
    super.onDestroy();
  }

  private releaseGas(): void {
    if (this.x === undefined || this.y === undefined) return;
    this.context.onCreatePoisonGas?.(this.x, this.y, "frog");
  }
}
