import type { SavedGraph } from './saveCodec';

export const SAVE_KEY = 'rogue0.run.v2';
// The last checkpoint that still validated, kept one step back so a corrupt or
// badly-written save can be compared against the state it replaced. It is
// diagnostic only: the normal resume path never reads it, so a player is never
// silently rolled back.
export const PREVIOUS_SAVE_KEY = 'rogue0.run.previous.v2';
export type RunSave = {
  version: 2;
  heroClass: string;
  floor: number;
  savedAt: string;
  graph: SavedGraph;
};
export type SaveInfo = { save?: RunSave; error?: string };
const HEROES = ['Warrior', 'Dwarf', 'Cleric', 'Elf', 'Wizard'];

function isValidRunSave(save: unknown): save is RunSave {
  if (!save || typeof save !== 'object') return false;
  const candidate = save as RunSave;
  return candidate.version === 2 && HEROES.includes(candidate.heroClass) &&
    Number.isInteger(candidate.floor) && candidate.floor >= 1 && candidate.floor <= 25 &&
    !!candidate.graph && Array.isArray(candidate.graph.nodes);
}

export function readRunSave(): SaveInfo {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return {};
    const save = JSON.parse(raw) as unknown;
    if (!isValidRunSave(save)) throw new Error('Invalid save');
    return { save };
  } catch {
    return { error: 'The saved run is unavailable or incompatible. You can start a new game.' };
  }
}

// Read the previous (known-good) checkpoint for diagnostics. The resume path
// never uses this, so it can be read safely after a bad load without touching
// the player's current run.
export function readPreviousRunSave(): SaveInfo {
  try {
    const raw = localStorage.getItem(PREVIOUS_SAVE_KEY);
    if (!raw) return {};
    const save = JSON.parse(raw) as unknown;
    if (!isValidRunSave(save)) throw new Error('Invalid save');
    return { save };
  } catch {
    return { error: 'The previous checkpoint is unavailable or incompatible.' };
  }
}

export function writeRunSave(save: RunSave): boolean {
  try {
    // Rotate the current save into the previous slot first, but only when it
    // still validates: a corrupt current save must never overwrite a good
    // predecessor.
    const current = localStorage.getItem(SAVE_KEY);
    if (current) {
      try {
        if (isValidRunSave(JSON.parse(current))) {
          localStorage.setItem(PREVIOUS_SAVE_KEY, current);
        }
      } catch {
        // Unparseable current save: leave the previous slot untouched.
      }
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function clearRunSave(): boolean {
  try {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(PREVIOUS_SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
