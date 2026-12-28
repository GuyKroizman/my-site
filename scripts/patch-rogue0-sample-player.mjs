import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// sample-player 0.5.5 disconnects ended voices but keeps them in the private
// table used by stop(). Drop only that reference, not the reusable sample.
const fromSoundfont = createRequire(import.meta.resolve('soundfont-player'));
const file = fromSoundfont.resolve('sample-player/lib/player.js');
const source = readFileSync(file, 'utf8');
const hook = 'node.source.onended = function () {';
const fixed = `${hook}\n      delete tracked[node.id]`;
if (fromSoundfont('sample-player/package.json').version !== '0.5.5' || source.split(hook).length !== 2) {
  throw new Error('Review the sample-player cleanup patch against the new player and run the music-playback suite.');
}
if (!source.includes(fixed)) {
  writeFileSync(file, source.replace(hook, fixed));
}
