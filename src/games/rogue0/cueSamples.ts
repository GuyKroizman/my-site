import monsterFall from './assets/audio/cues/monsterFall.ogg';
import grassStep from './assets/audio/cues/grassStep.ogg';
import waterStep from './assets/audio/cues/waterStep.ogg';
import chest from './assets/audio/cues/chest.ogg';
import doorOpen from './assets/audio/cues/doorOpen.ogg';
import doorClose from './assets/audio/cues/doorClose.ogg';
import shatter from './assets/audio/cues/shatter.ogg';
import type { SoundCue } from './soundCues';

// Keep URL imports separate from the browser-independent sound renderer.
export const cueSamples = { shatter, doorOpen, doorClose, chest, waterStep, grassStep, monsterFall } satisfies Partial<Record<SoundCue, string>>;
