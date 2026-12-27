import * as effects from './effects';
import type { StatusEffect } from './effects';
import ChaliceOfNutrition from './items/ChaliceOfNutrition';

// Reattach trusted local behavior, never evaluate code from a save. Do not call
// apply(): stats already include active effects and must not be applied twice.
const factories = new Map<string, (duration?: number) => StatusEffect>();
for (const [name, factory] of Object.entries(effects)) {
  if (name.startsWith('create') && name.endsWith('Effect')) {
    const create = factory as (duration?: number) => StatusEffect;
    factories.set(create().id, create);
  }
}
export function restoreEffects(saved: StatusEffect[], artifact?: unknown): StatusEffect[] {
  return saved.map(effect => {
    // Chalice of Blood saves carry the old healing id and name; migrate both
    // onto the nourishment pulse built from the restored artifact. The cursed
    // drain keeps its id but needs the same rebind (its tick closes over the
    // artifact), and saved names are replaced so the old labels cannot return.
    if (artifact instanceof ChaliceOfNutrition &&
        (effect.id === 'chalice-nourishment' || effect.id === 'chalice-regeneration')) {
      const restored = Object.assign(artifact.nourishEffect(), effect);
      restored.id = 'chalice-nourishment';
      restored.name = 'Suppression';
      return restored;
    }
    if (artifact instanceof ChaliceOfNutrition && effect.id === 'chalice-drain') {
      const restored = Object.assign(artifact.drainEffect(), effect);
      restored.name = 'Suppression Drain';
      return restored;
    }
    const create = factories.get(effect.id);
    if (!create) throw new Error(`Unsupported saved effect: ${effect.id}`);
    return Object.assign(create(effect.duration), effect);
  });
}
