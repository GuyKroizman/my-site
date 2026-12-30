// Pure dialogue data and line advancement for character conversations.
// Scripts are static, saved nowhere and touch no game state: advancing or
// finishing a conversation is the caller's cue to apply its consequences.

export type DialogLine = { speaker: string; text: string };

export type DialogScript = {
  id: string;
  lines: DialogLine[];
};

export type ActiveDialog = {
  scriptId: string;
  lines: DialogLine[];
  index: number;
};

export function scientistDialog(heroNumber: number, receivedDagger: boolean): DialogScript {
  const scientist = (text: string): DialogLine => ({ speaker: 'Scientist', text });
  return {
    id: 'lab-scientist',
    lines: [
      scientist(`Hello, hero #${heroNumber}.${receivedDagger ? '' : ' Here’s a weapon.'}`),
      scientist('Your health will soon diminish. You need the antidote. Good luck!')
    ]
  };
}

const dwij = (text: string): DialogLine => ({ speaker: 'Dwij', text });

/** Dwij speaking from inside the stone, before he can be woken. */
export const DWIJ_STORY_DIALOG: DialogScript = {
  id: 'dwij-story',
  lines: [
    dwij('I am Dwij. I turned myself to stone when the factory fell, to outlast the things that guard it.'),
    dwij('I hoped someone would one day clear the hall and free me. Now that it is quiet, I can hear again.'),
    dwij('Strike the little glyph beside me with fire — only fire wakes me — and break this stone.')
  ]
};

/** Dwij awake, teaching the hero how to fuse wands — and nothing else. */
export const DWIJ_AWAKENING_DIALOG: DialogScript = {
  id: 'dwij-awakening',
  lines: [
    dwij('Thank you. Listen well, and I will teach you how to fuse wands.'),
    dwij('Lay two wands of the same kind side by side on the floor.'),
    dwij('Throw a flask of liquid flame onto the floor immediately to their right.'),
    dwij('The flames will fuse them into one stronger wand — their charges and damage added together, as strong as both of them in a single wand.')
  ]
};

export function startDialogue(script: DialogScript): ActiveDialog {
  return { scriptId: script.id, lines: script.lines, index: 0 };
}

export type DialogAdvance =
  | { dialog: ActiveDialog; completed: false }
  | { dialog: null; completed: true };

/** Move to the next line, or finish when the current line is the last. */
export function advanceDialogue(dialog: ActiveDialog): DialogAdvance {
  if (dialog.index < dialog.lines.length - 1) {
    return { dialog: { ...dialog, index: dialog.index + 1 }, completed: false };
  }
  return { dialog: null, completed: true };
}
