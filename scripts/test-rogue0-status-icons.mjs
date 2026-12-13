import { recordTestRun } from './rogue0-test-history.mjs';
recordTestRun('status-icons');
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import ts from 'typescript';
import zlib from 'node:zlib';

const transpile = (path) => {
  const source = fs.readFileSync(path, 'utf8').replace(/^import.*;$/gm, '');
  const exports = {};
  new Function('exports', ts.transpile(source, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }))(exports);
  return exports;
};

const icons = transpile('src/games/rogue0/statusIconTextures.ts');
const statIcons = transpile('src/games/rogue0/statIconTextures.ts');
const layoutModule = transpile('src/games/rogue0/statusHudLayout.ts');
const view = transpile('src/games/rogue0/heroViewModel.ts');

const {
  STATUS_ICON_IDS, STATUS_ICON_FRAME_COUNT, STATUS_ICON_SIZE, STATUS_ICON_TEXTURE,
  statusIconFrame
} = icons;
const { STAT_ICON_IDS, STAT_ICON_SIZE, STAT_ICON_TEXTURE, statIconFrame } = statIcons;
const { statusIconLayout, LOG_STRIP_HEIGHT, LOG_STRIP_GAP, HUD_EDGE } = layoutModule;
const { statusDurationLabel } = view;

// --- minimal PNG reader (8-bit RGBA, non-interlaced: what the sheets are) ---

function decodePngRgba(path) {
  const buf = fs.readFileSync(path);
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${path}: PNG signature`);
  let width = 0, height = 0;
  const idat = [];
  for (let pos = 8; pos < buf.length;) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      assert.equal(data[8], 8, `${path}: 8-bit depth`);
      assert.equal(data[9], 6, `${path}: RGBA color type`);
      assert.equal(data[12], 0, `${path}: non-interlaced`);
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    const recon = out.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= 4 ? recon[i - 4] : 0;
      const up = prev ? prev[i] : 0;
      const upLeft = prev && i >= 4 ? prev[i - 4] : 0;
      let v = row[i];
      if (filter === 1) v += left;
      else if (filter === 2) v += up;
      else if (filter === 3) v += (left + up) >> 1;
      else if (filter === 4) v += paeth(left, up, upLeft);
      else assert.equal(filter, 0, `${path}: unsupported PNG filter ${filter}`);
      recon[i] = v & 255;
    }
  }
  return { width, height, data: out };
}

function sheetFrames(sheet, size, count) {
  const frames = [];
  for (let f = 0; f < count; f++) {
    const rows = [];
    for (let y = 0; y < size; y++) {
      rows.push(sheet.data.subarray(((f * size + y) * sheet.width) * 4, (((f * size + y) * sheet.width) + size) * 4));
    }
    frames.push(Buffer.concat(rows));
  }
  return frames;
}
const inkPixels = (frame) => {
  let n = 0;
  for (let i = 3; i < frame.length; i += 4) if (frame[i] > 0) n++;
  return n;
};
const frameHash = (frame) => crypto.createHash('sha256').update(frame).digest('hex');

// --- the icon sheets (real PNG files under assets/icons/) -------------------

assert.equal(STATUS_ICON_SIZE, 24, 'status icons are 24x24 frames');
assert.equal(STATUS_ICON_FRAME_COUNT, STATUS_ICON_IDS.length + 1, 'one frame per effect plus the unknown fallback');
assert.equal(new Set(STATUS_ICON_IDS).size, STATUS_ICON_IDS.length, 'no duplicate icon entries');
assert.equal(statIconFrame('gold'), STAT_ICON_IDS.indexOf('gold'), 'stat frames follow STAT_ICON_IDS order');

const statusSheet = decodePngRgba('src/games/rogue0/assets/icons/status-icons.png');
assert.equal(statusSheet.width, STATUS_ICON_SIZE, 'status sheet is one icon wide');
assert.equal(statusSheet.height, STATUS_ICON_SIZE * STATUS_ICON_FRAME_COUNT, 'status sheet has one row per frame');
const statusFrames = sheetFrames(statusSheet, STATUS_ICON_SIZE, STATUS_ICON_FRAME_COUNT);
statusFrames.forEach((frame, i) => {
  assert.ok(inkPixels(frame) > 0, `status frame ${i} (${STATUS_ICON_IDS[i] ?? 'unknown'}): is not empty`);
});

// Distinct frames: this is the bug the old tilesheet art had.
const hashes = statusFrames.map(frameHash);
assert.equal(new Set(hashes).size, hashes.length, 'every status frame is its own picture');
assert.equal(statusIconFrame('brand-new-effect'), STATUS_ICON_IDS.length, 'unknown effects fall back to the ? frame');
assert.equal(statusIconFrame(''), STATUS_ICON_IDS.length, 'an empty id falls back too');
assert.notEqual(hashes[STATUS_ICON_IDS.length], hashes[statusIconFrame('burning')], 'the fallback is not borrowed art');
// The bleeding glyph used to be two small drops in opposite corners of the
// frame (~100 ink pixels): in the character modal on a phone it read as
// stray specks, not an icon. Solid drops must fill most of the frame.
const bleedingInk = inkPixels(statusFrames[statusIconFrame('bleeding')]);
assert.ok(bleedingInk >= 300, `bleeding: ${bleedingInk} ink pixels is too sparse to read as an icon at phone size`);

// Every status effect the game can apply must have its own icon. Parsed from
// source so a future effect cannot be added without noticing this test.
const declaredIds = [
  ...fs.readFileSync('src/games/rogue0/effects.ts', 'utf8').matchAll(/id:\s*["']([a-z0-9-]+)["']/g),
  ...fs.readFileSync('src/games/rogue0/items/ChaliceOfNutrition.ts', 'utf8').matchAll(/id:\s*["']([a-z0-9-]+)["']/g)
].map(match => match[1]);
const uniqueDeclared = [...new Set(declaredIds)];
assert.ok(uniqueDeclared.length >= 20, 'found the effect ids to check against');
for (const id of uniqueDeclared) {
  assert.ok(STATUS_ICON_IDS.includes(id), `effect "${id}" has a status icon`);
}

// The hero-modal stat sheet (strength, level, xp, hp, food, gold).
const statSheet = decodePngRgba('src/games/rogue0/assets/icons/stat-icons.png');
assert.equal(statSheet.width, STAT_ICON_SIZE, 'stat sheet is one icon wide');
assert.equal(statSheet.height, STAT_ICON_SIZE * STAT_ICON_IDS.length, 'stat sheet has one row per stat');
const statFrames = sheetFrames(statSheet, STAT_ICON_SIZE, STAT_ICON_IDS.length);
statFrames.forEach((frame, i) => {
  assert.ok(inkPixels(frame) > 0, `stat frame ${i} (${STAT_ICON_IDS[i]}): is not empty`);
});
assert.equal(new Set(statFrames.map(frameHash)).size, statFrames.length, 'every stat frame is distinct');

// The sheets must be wired into the game, and no .aseprite sources remain.
const scene0 = fs.readFileSync('src/games/rogue0/scene0.ts', 'utf8');
assert.match(scene0, /load\.spritesheet\('status-icons', statusIconsUrl/, 'scene0 loads the status sheet');
assert.match(scene0, /load\.spritesheet\('stat-icons', statIconsUrl/, 'scene0 loads the stat sheet');
assert.equal(STATUS_ICON_TEXTURE, 'status-icons', 'status sheet loads under the HUD texture key');
assert.equal(STAT_ICON_TEXTURE, 'stat-icons', 'stat sheet loads under the modal texture key');
function findFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${entry.name}`;
    if (entry.isDirectory()) findFiles(p, out); else out.push(p);
  }
  return out;
}
const asepriteFiles = findFiles('src/games/rogue0/assets').filter(p => p.endsWith('.aseprite'));
assert.deepEqual(asepriteFiles, [], 'no .aseprite sources are kept in the project');

// --- the HUD column ---------------------------------------------------------

const metric = (w) => Math.max(24, Math.min(34, Math.floor((w - 36) / 7)));
const COLUMN = { iconSize: 28, gap: 4 };

const desktop = statusIconLayout({ width: 1280, height: 720, count: 6, toolbarSize: metric(1280), ...COLUMN });
assert.equal(desktop.startX, 8, 'flush with the left edge, like the portrait');
assert.equal(desktop.startY, 8 + 34 + 4, 'starts directly under the portrait button');
assert.ok(desktop.boxes.every(b => b.visible), 'a desktop shows a full column');
assert.equal(desktop.boxes[0].x, 8, 'single column on a desktop');
assert.ok(desktop.boxes[3].y > desktop.boxes[2].y, 'icons stack downwards');
assert.ok(desktop.boxes[5].y + 28 <= desktop.bottom + 4, 'never reaches the message strip');

const phone = statusIconLayout({ width: 390, height: 844, count: 12, toolbarSize: metric(390), ...COLUMN });
assert.ok(phone.boxes.every(b => b.visible), 'a phone shows all twelve, unlike the old single row of three');
assert.ok(phone.boxes.every(b => b.x === 8), 'a tall phone still uses one column');

const short = statusIconLayout({ width: 844, height: 390, count: 12, toolbarSize: metric(844), ...COLUMN });
assert.ok(short.boxes.every(b => b.visible), 'a short landscape window wraps instead of hiding icons');
assert.equal(short.boxes[0].x, 8, 'the first column starts at the edge');
assert.equal(short.boxes[1].x, 8, 'the first column fills before wrapping');
assert.equal(short.boxes[short.rows].x, 8 + 28 + 4, 'the overflow column sits to the right');
assert.equal(short.boxes[short.rows].y, short.startY, 'a wrapped column starts back at the top');
assert.equal(short.rows * (28 + 4) + short.startY <= short.bottom + 4, true, 'rows stay above the log strip');

const letterbox = statusIconLayout({ width: 260, height: 150, count: 12, toolbarSize: metric(260), ...COLUMN });
assert.ok(letterbox.boxes.some(b => !b.visible), 'a viewport too small for the stack hides the overflow instead of drawing over the log');
for (const box of letterbox.boxes.filter(b => b.visible)) {
  assert.ok(box.x >= HUD_EDGE && box.x + 28 <= 260 - HUD_EDGE, 'visible icons stay on screen');
  assert.ok(box.y + 28 <= letterbox.bottom + 4, 'visible icons stay above the message strip');
}
assert.equal(statusIconLayout({ width: 390, height: 844, count: 0, toolbarSize: 34, ...COLUMN }).boxes.length, 0, 'no effects, no boxes');
assert.equal(
  statusIconLayout({ width: 1280, height: 720, count: 1, toolbarSize: 34, ...COLUMN }).bottom,
  720 - 34 - 8 - LOG_STRIP_HEIGHT - LOG_STRIP_GAP - 6,
  'the column stops where the message strip starts'
);

// --- remaining-turn label ---------------------------------------------------

assert.equal(statusDurationLabel({ duration: 20 }), '20', 'a levitation potion reads as 20 turns');
assert.equal(statusDurationLabel({ duration: 1 }), '1', 'the last turn is still shown');
assert.equal(statusDurationLabel({ duration: Number.POSITIVE_INFINITY }), '∞', 'curses never count down');
assert.equal(statusDurationLabel({ duration: 50, manualExpiry: true }), '∞', 'manual-expiry effects read as ∞');

console.log('Rogue0 status/stat icons: PNG sheets with distinct non-empty frames per effect/stat, '
  + 'unknown fallback, bleeding coverage, scene wiring, portrait column layout with wrapping and turn badges passed');
