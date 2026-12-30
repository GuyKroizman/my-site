// Short mono one-shots, rendered once per cue. Seconds, Hz, linear amplitude.
// A fixed noise seed keeps sound design reproducible and out of combat RNG.
export const CUE_RATE = 44100;
export function voice(at: number, duration: number, gain: number, from: number, to = from, attack = .001, noise = 0) {
  return { at, duration, gain, from, to, attack, noise };
}
export function air(at: number, duration: number, gain: number, from: number, to = from, attack = .001) {
  return voice(at, duration, gain, from, to, attack, 1);
}
export type Layer = ReturnType<typeof voice>;

export function renderLayers(layers: Layer[], peak: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.ceil(CUE_RATE * Math.max(...layers.map(l => l.at + l.duration))));
  let seed = 317;
  for (const l of layers) {
    const start = Math.round(l.at * CUE_RATE);
    const length = Math.floor(l.duration * CUE_RATE);
    const attack = Math.max(1, l.attack * CUE_RATE);
    let phase = 0, low = 0, band = 0;
    const ratio = (l.to / l.from) ** (1 / length);
    let hz = l.from;
    for (let i = 0; i < length; i++, hz *= ratio) {
      const envelope = i < attack ? i / attack : Math.exp(-6 * (i - attack) / (length - attack));
      const radians = 2 * Math.PI * hz / CUE_RATE;
      let value: number;
      if (l.noise) {
        // Swept band-pass. Limit the state-variable filter to its stable range.
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const f = Math.min(.9, radians);
        low += f * band;
        band += f * (seed / 2147483648 - 1 - low - .65 * band);
        value = band / Math.sqrt(f);
      } else {
        phase += radians;
        value = Math.sin(phase);
      }
      samples[start + i] += l.gain * envelope * value;
    }
  }
  let maximum = 0;
  for (const value of samples) maximum = Math.max(maximum, Math.abs(value));
  if (maximum) for (let i = 0; i < samples.length; i++) samples[i] *= peak / maximum;
  return samples;
}

const doorOpening = [
  // Handle takes up slack, then the latch slides clear of the strike plate.
  air(0, .039, .41, 2250, 1430, .002), voice(.002, .047, .27, 1050, 995),
  air(.012, .081, .3, 890, 1720, .026), air(.052, .049, .55, 2800, 1250, .002),
  voice(.053, .064, .35, 716, 685), voice(.054, .039, .17, 1640, 1600),
  voice(.057, .085, .32, 422, 399, .004),
  // Light friction as the leaf swings free. No closing thump or end stop.
  air(.071, .265, .26, 620, 990, .037), air(.088, .375, .18, 1450, 780, .097),
  air(.119, .35, .18, 490, 670, .098),
];

export const soundCues = {
  uiClick: { label: 'Button / tab', peak: .043, layers: [
    // A soft wooden key: rounded attack, very little high-frequency noise.
    voice(0, .052, .88, 740, 486, .002), voice(.001, .039, .4, 1150, 930, .002),
    air(0, .029, .29, 1490, 640, .002), voice(.009, .04, .27, 392, 281),
  ] },
  discovery: { label: 'Secret discovery', peak: .17, layers: [
    air(0, .18, .77, 360, 112), voice(.011, .125, .43, 163, 88),
    voice(.057, .25, .43, 916, 932), voice(.125, .27, .38, 1398),
    voice(.166, .33, .28, 1864), voice(.174, .28, .16, 1872),
  ] },
  monsterFall: { label: 'Monster chasm fall', peak: .235, layers: [
    // A startled, descending call with a much quieter return from below.
    air(0, .18, .52, 1950, 760, .015), air(.056, .68, .64, 1230, 145, .115),
    voice(.006, .56, .46, 376, 94, .066), voice(.006, .56, .37, 752, 188, .066),
    voice(.006, .56, .28, 1128, 282, .066), voice(.008, .49, .19, 188, 47, .065),
    voice(.219, .54, .13, 323, 81, .068), air(.234, .62, .26, 690, 108, .081),
    air(.574, .38, .22, 355, 93, .019), voice(.578, .29, .12, 139, 58),
  ] },
  fall: { label: 'Player chasm fall', peak: .215, layers: [
    air(0, .56, .72, 1470, 120, .055), voice(.006, .57, .52, 740, 65, .06),
    voice(.08, .57, .19, 694, 49, .048), air(.332, .44, .42, 420, 82, .017),
    voice(.338, .32, .29, 144, 48), air(.472, .36, .16, 276, 72),
  ] },
  itemFall: { label: 'Item into chasm', peak: .115, layers: [
    voice(0, .36, .5, 1280, 164, .023), air(.006, .34, .43, 1760, 340, .028),
    air(.229, .11, .24, 880, 310), voice(.228, .18, .16, 359, 267),
  ] },
  arrow: { label: 'Arrow release', peak: .2, layers: [
    air(.009, .044, .93, 2400, 920), voice(.009, .12, .64, 350, 152),
    voice(.011, .101, .39, 706, 311), voice(.012, .085, .32, 1060, 461),
    air(.026, .17, .57, 4600, 760, .024), voice(.033, .13, .155, 2140, 480, .011),
  ] },
  teleport: { label: 'Teleportation', peak: .188, layers: [
    voice(0, .15, .49, 1430, 134, .026), voice(0, .15, .38, 1420, 90, .029),
    air(0, .19, .48, 2500, 330, .048), air(.103, .26, .47, 340, 3400, .044),
    voice(.113, .24, .5, 270, 1880, .038), voice(.114, .24, .38, 275, 1970, .039),
    voice(.175, .24, .23, 1340, 1330),
  ] },
  freeze: { label: 'Freezing', peak: .188, layers: [
    air(0, .09, .6, 1100, 5200, .032), voice(.032, .084, .64, 476, 181),
    air(.031, .06, .93, 3800, 800), air(.066, .06, .54, 2500, 900),
    ...[1760, 2630, 2980, 3560, 4890].map((hz, i) => voice(.032 + .006 * i * i, .26, .35 - .047 * i, hz)),
  ] },
  ignite: { label: 'Fire ignition', peak: .23, layers: [
    air(0, .23, .83, 290, 960, .024), air(.016, .38, 1, 510, 119, .026),
    ...[.004, .031, .067, .075, .125, .17, .183, .245].map((t, i) =>
      air(t, .024 + .007 * (i % 4), .8 - .073 * i, 2400 + (i % 3) * 1050, 490)),
  ] },
  alarm: { label: 'Alarm trap', peak: .205, layers: [
    ...[.043, .207, .371].flatMap(t => [
      air(t, .038, .58, 2500), voice(t, .42, .52, 826), voice(t, .38, .38, 838),
      voice(t, .26, .31, 1813), voice(t, .19, .22, 2920), voice(t, .12, .13, 4410),
    ]),
  ] },
  plate: { label: 'Pressure plate', peak: .2, layers: [
    air(0, .044, .7, 2350, 900), voice(0, .055, .55, 813, 480),
    air(.024, .089, .91, 540, 160), voice(.025, .081, .76, 253, 124), voice(.03, .065, .27, 1280),
  ] },
  grassStep: { label: 'Grass footstep', peak: .096, layers: [
    air(0, .12, .66, 2350, 1100, .015), air(.024, .13, .73, 750, 380),
    air(.038, .12, .52, 3300, 4280, .013), air(.008, .093, .46, 220, 145),
  ] },
  waterStep: { label: 'Water footstep', peak: .105, layers: [
    air(0, .14, .82, 550, 210, .006), air(.012, .17, .59, 1280, 3190, .02),
    voice(.011, .103, .38, 265, 640, .004), air(.056, .115, .34, 1450, 490),
  ] },
  chest: { label: 'Treasure chest', peak: .19, layers: [
    air(0, .04, .66, 1800), voice(.004, .12, .45, 950, 790), air(.026, .084, .79, 690),
    voice(.03, .117, .54, 310, 163), air(.078, .19, .27, 390, 760, .043),
    voice(.18, .23, .41, 1010), voice(.222, .28, .29, 1520), voice(.271, .27, .2, 2020),
  ] },
  doorOpen: { label: 'Door opening', peak: .175, layers: doorOpening },
  storeDoor: { label: 'Store portal opening', peak: .15, layers: [
    // Air draws inward, then opens out under a slowly shimmering portal.
    air(0, .4, .55, 1550, 235, .115), air(.085, .56, .48, 340, 2350, .137),
    voice(0, .5, .42, 115, 235, .105), voice(.048, .56, .3, 430, 233, .128),
    voice(.139, .76, .28, 692, 704, .085), voice(.151, .76, .25, 710, 702, .09),
    voice(.212, .67, .12, 1410, 1404, .087), air(.223, .68, .2, 1900, 470, .092),
  ] },
  doorClose: { label: 'Door closing', peak: .23, layers: [
    air(0, .1, .43, 460, 250, .036), air(.041, .13, .96, 420, 190),
    voice(.04, .22, .88, 147, 80), voice(.041, .14, .51, 230, 202), air(.071, .073, .59, 1700),
  ] },
  gold: { label: 'Gold pickup', peak: .155, layers: [
    ...[1490, 2030, 1790, 2420].flatMap((hz, i) => {
      const t = [0, .045, .071, .127][i];
      return [voice(t, .22, .52, hz), voice(t, .115, .24, hz * 2.32), air(t, .038, .55, 3300)];
    }),
  ] },
  shatter: { label: 'Potion shatter', peak: .245, layers: [
    air(0, .077, 1, 4800, 1200), voice(0, .19, .43, 1920), voice(.006, .11, .31, 3180),
    air(.016, .24, .8, 950, 280, .023), air(.04, .19, .51, 2650, 570),
  ] },
  wallSlam: { label: 'Wall slam', peak: .31, layers: [
    // A compact body hit against stone, then a few chips skittering down.
    air(0, .069, .93, 1650, 460), voice(.002, .21, .96, 185, 62, .003),
    air(.005, .26, 1, 330, 83), voice(.007, .15, .41, 308, 162),
    air(.047, .068, .38, 3100, 910), air(.086, .061, .28, 1840, 560),
    air(.139, .065, .19, 2350, 1230), air(.161, .138, .16, 353, 120),
  ] },
  critical: { label: 'Critical hit • accent', peak: .29, layers: [
    voice(0, .23, 1, 215, 51), air(.003, .17, .9, 700, 90),
    air(.024, .068, .85, 3200, 900), voice(.024, .16, .33, 1370, 890),
    voice(.025, .13, .14, 2270, 1750), voice(.033, .21, .55, 125, 46),
  ] },
  miss: { label: 'Attack miss', peak: .135, layers: [
    air(0, .15, 1, 1750, 270, .038), air(.017, .11, .34, 4500, 1100, .025),
    voice(.006, .125, .17, 480, 116, .035),
  ] },
  blast: { label: 'Wand of Blast', peak: .34, layers: [
    air(0, .095, .8, 1600, 350), voice(.002, .31, .92, 205, 42, .005),
    air(.01, .41, 1, 260, 62), voice(.018, .24, .41, 370, 71), air(.095, .26, .22, 540, 120, .013),
  ] },
  frost: { label: 'Wand of Frost', peak: .21, layers: [
    air(0, .28, .48, 3600, 730, .025), voice(0, .21, .4, 1700, 630, .008),
    ...[1290, 1980, 3080, 3960].map((hz, i) => voice(.018 * i, .32, .36 - .05 * i, hz, hz * 1.015)),
    air(.065, .086, .69, 4800, 1900),
  ] },
  firebolt: { label: 'Wand of Firebolt', peak: .28, layers: [
    air(0, .24, .65, 360, 2600, .054), voice(.004, .15, .26, 150, 660, .02),
    air(.064, .38, 1, 470, 85, .009), voice(.064, .22, .44, 152, 48),
    air(.083, .09, .27, 3700), air(.118, .06, .23, 2350), air(.19, .086, .16, 3200),
  ] },
  lightning: { label: 'Wand of Lightning', peak: .32, layers: [
    air(0, .072, 1, 5200, 1800), voice(0, .095, .6, 1850, 165),
    air(.014, .29, .85, 340, 82), air(.038, .039, .7, 3900),
    air(.073, .057, .42, 2800), voice(.074, .11, .28, 960, 90),
  ] },
};
export type SoundCue = keyof typeof soundCues;

// One splash can ignite a plate, grass and several actors at the same time.
// Merge those sounds per scene, but never let an unseen event mute a visible one.
export function sceneSounds(context: { visibleTiles: Set<string> }, play: (cue: SoundCue) => void,
  now = () => performance.now()) {
  const last = new Map<SoundCue, number>();
  return (cue: SoundCue, tile?: { x: number; y: number }) => {
    if (tile && !context.visibleTiles.has(`${tile.x},${tile.y}`)) return;
    if (cue === 'ignite' || cue === 'freeze') {
      const time = now();
      if (time - (last.get(cue) ?? -Infinity) < 120) return;
      last.set(cue, time);
    }
    play(cue);
  };
}
