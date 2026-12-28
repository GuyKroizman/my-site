// Monster death clips.
//
// Each entry maps the clip key carried on a monster's `deathSfxKey` to its
// asset URL. scene0 preloads this whole map at run start (loadSfxBuffers) so
// every clip is decoded and ready — instant — by the time an enemy can die.
//
// To add another enemy's death sound: drop the file in
// assets/audio/deaths/<name>.ogg, import it here, and add one entry. Keep the
// key stable: it is stored on the monster, not derived from a path.
import flaskBurstUrl from './assets/audio/deaths/flask-burst.ogg';
import skeletonDeathUrl from './assets/audio/deaths/skeleton-death.ogg';

export const DEATH_SOUNDS: Record<string, string> = {
  'skeleton-death': skeletonDeathUrl,
  'flask-burst': flaskBurstUrl,
};
