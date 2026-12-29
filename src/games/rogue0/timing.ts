// Simulation time is measured in normal actions, never milliseconds/frames.

/** Upkeep drains suppression before dealing damage, so the tick that
 * reaches zero already costs one HP. The current tick has been settled. */
export function suppressionDamageDuring(now: number, duration: number, suppression = 0, drain = 0.25): number {
  const ticks = Math.floor(now + duration + 1e-9) - Math.floor(now + 1e-9);
  const safeTicks = Math.max(0, Math.ceil(suppression / drain) - 1);
  return Math.max(0, ticks - safeTicks);
}
export type ActionKind = "move" | "attack" | "use" | "equip" | "drop" | "throw" | "search" | "wait" | "openDoor";

export interface TimedActor {
  movementSpeed: number;
  attackDelay: number;
  effects: Array<{ id: string; speedMultiplier?: number }>;
  movementCostMultiplier?(): number;
  attackCostMultiplier?(): number;
}

export function actionCost(actor: TimedActor, action: ActionKind, weaponDelay = actor.attackDelay): number {
  let cost = 1;
  if (action === "move") {
    let speed = actor.movementSpeed;
    for (const effect of actor.effects) {
      if (effect.id === "haste") speed *= effect.speedMultiplier ?? 2;
    }
    if (actor.effects.some(e => e.id === "crippled")) speed *= 0.5;
    cost = (actor.movementCostMultiplier?.() ?? 1) / speed;
  } else if (action === "attack") {
    cost = weaponDelay * (actor.attackCostMultiplier?.() ?? 1);
  } else if (action === "search") {
    cost = 2;
  }
  // Chilled halves the rate of deliberate actions: each one costs double time.
  // Haste/cripple stay independent, so haste (x0.5) and chilled (x2) cancel.
  if ((action === "move" || action === "attack") &&
      actor.effects.some(e => e.id === "chilled")) {
    cost *= 2;
  }
  // Bad content must not create zero-time loops or stall the simulation.
  return Number.isFinite(cost) && cost > 0 ? Math.max(0.05, cost) : 1;
}
