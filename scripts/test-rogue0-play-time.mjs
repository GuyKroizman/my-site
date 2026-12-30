import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('play-time');
import assert from 'node:assert/strict';
import {
  RUN_STATS_KEY, formatAverageRunTime, formatPlayTime, includeRun, readRunPlayTimeMs, readRunStats,
  resetRunPlayTimeMs, writePlayTimes, writeRunStats,
} from '../src/games/rogue0/playTime.ts';

const data = new Map();
const storage = {
  getItem: key => data.get(key) ?? null,
  setItem: (key, value) => data.set(key, value),
};
const empty = { runCount: 0, totalMs: 0, longestMs: 0, deepestFloor: 0 };
// A lifetime total from before run tracking isn't a single very long run.
writePlayTimes(900000, 45000, storage);
assert.deepEqual(readRunStats(storage), empty);
assert.equal(formatAverageRunTime(empty), '—');
const menu = floor => includeRun(readRunStats(storage), readRunPlayTimeMs(storage), floor);
assert.deepEqual(menu(4), { runCount: 1, totalMs: 45000, longestMs: 45000, deepestFloor: 4 });
assert.deepEqual(readRunStats(storage), empty, 'opening the menu does not finalize a run');

// Continue, reach floor 7, then climb back up before ending the run.
writeRunStats({ ...empty, deepestFloor: 7 }, storage);
writePlayTimes(945000, 90000, storage);
const first = menu(5);
assert.deepEqual(first, { runCount: 1, totalMs: 90000, longestMs: 90000, deepestFloor: 7 });
assert.equal(formatAverageRunTime(first), '—', 'a single run only shows its longest time');
writeRunStats(first, storage);
resetRunPlayTimeMs(storage);
assert.deepEqual(readRunStats(storage), first);
writePlayTimes(975000, 30000, storage);
const second = menu(2);
assert.equal(formatPlayTime(second.longestMs), '1m 30s');
assert.equal(second.runCount, 2);
assert.equal(formatAverageRunTime(second), '1m 0s');
assert.equal(formatAverageRunTime(includeRun(first, 90000, 1)), '1m 30s', 'equal runs still have an average');
assert.equal(second.deepestFloor, 7);
assert.deepEqual(menu(2), second, 'reopening the menu does not count the save twice');

for (const invalid of ['not JSON', '{}', JSON.stringify({ ...first, runCount: -1 })]) {
  storage.setItem(RUN_STATS_KEY, invalid);
  assert.deepEqual(readRunStats(storage), empty);
}
const blocked = () => { throw new Error('Storage blocked'); };
assert.deepEqual(readRunStats({ getItem: blocked }), empty);
assert.doesNotThrow(() => writeRunStats(first, { setItem: blocked }));
console.log('Rogue0 run records: saved runs, average, depth, reloads and unavailable storage passed.');
