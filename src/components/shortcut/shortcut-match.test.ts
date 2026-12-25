import { describe, expect, it, vi } from 'vitest';
import { isChordPress, isCommandLetter, matchesChord, readCommandKey } from './shortcut-match.js';

type Press = KeyboardEventInit & { altGraph?: boolean };

/** A key press with no modifier held unless given; `altGraph` reports AltGr held. */
function press({ altGraph = false, ...init }: Press): KeyboardEvent {
  return new KeyboardEvent('keydown', { ...init, modifierAltGraph: altGraph });
}

describe('matchesChord', () => {
  it('UIC-SHORTCUT-1.1 reads modifier and key names in any case and by their common other names', () => {
    const ctrlK = press({ key: 'k', code: 'KeyK', ctrlKey: true });
    for (const chord of ['control+k', 'CONTROL+K', 'Control-K', 'control + k']) {
      expect(matchesChord(ctrlK, chord)).toBe(true);
    }
    expect(matchesChord(press({ key: 'k', code: 'KeyK', altKey: true }), 'Option+K')).toBe(true);
    expect(matchesChord(press({ key: 'k', code: 'KeyK', ctrlKey: true }), 'Mod+K')).toBe(true);
    expect(matchesChord(press({ key: 'k', code: 'KeyK', metaKey: true }), 'Command+K')).toBe(true);
    expect(matchesChord(press({ key: 'k', code: 'KeyK', metaKey: true }), 'Win+K')).toBe(true);
    const up = press({ key: 'ArrowUp', code: 'ArrowUp', ctrlKey: true });
    expect(matchesChord(up, 'Control+Up')).toBe(true);
    expect(matchesChord(up, 'control+arrowup')).toBe(true);
    const escape = press({ key: 'Escape', code: 'Escape', ctrlKey: true });
    expect(matchesChord(escape, 'Control+Esc')).toBe(true);
    expect(matchesChord(escape, 'Control+escape')).toBe(true);
    expect(matchesChord(press({ key: '-', code: 'Minus', ctrlKey: true }), 'Control+-')).toBe(true);
  });

  it('UIC-SHORTCUT-1.1 warns once in development about a key name no press can match', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      expect(matchesChord(press({ key: 'Enter', code: 'Enter' }), 'Entr')).toBe(false);
      expect(matchesChord(press({ key: 'Enter', code: 'Enter' }), 'Entr')).toBe(false);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]?.[0])).toContain('"Entr"');
    } finally {
      warn.mockRestore();
    }
  });

  it('UIC-SHORTCUT-1.8 matches a non-Latin letter as typed and as the key in its place', () => {
    const cyrillic = press({ key: 'я', code: 'KeyZ', ctrlKey: true });
    expect(matchesChord(cyrillic, { key: 'я', modifiers: ['control'] })).toBe(true);
    expect(matchesChord(cyrillic, 'Control+Я')).toBe(true);
    expect(matchesChord(cyrillic, 'Control+Z')).toBe(true);
    expect(matchesChord(cyrillic, 'Control+X')).toBe(false);
    const greek = press({ key: 'λ', code: 'KeyL', altKey: true });
    expect(matchesChord(greek, 'Alt+λ')).toBe(true);
    expect(matchesChord(greek, 'Alt+L')).toBe(true);
  });

  it('UIC-SHORTCUT-1.8 reads a Latin letter a layout moved only as the letter it types', () => {
    const azerty = press({ key: 'a', code: 'KeyQ', ctrlKey: true });
    expect(matchesChord(azerty, { key: 'a', modifiers: ['control'] })).toBe(true);
    expect(matchesChord(azerty, { key: 'q', modifiers: ['control'] })).toBe(false);
  });

  it('UIC-SHORTCUT-1.8 matches shifted symbols and Option characters by their key and modifiers', () => {
    const bang = press({ key: '!', code: 'Digit1', ctrlKey: true, shiftKey: true });
    expect(matchesChord(bang, { key: '1', modifiers: ['control', 'shift'] })).toBe(true);
    expect(matchesChord(bang, { key: '!', modifiers: ['control', 'shift'] })).toBe(true);
    expect(matchesChord(bang, { key: '!', modifiers: ['control'] })).toBe(false);
    const question = press({ key: '?', code: 'Slash', ctrlKey: true, shiftKey: true });
    expect(matchesChord(question, { key: '?', modifiers: ['control', 'shift'] })).toBe(true);
    const pi = press({ key: 'π', code: 'KeyP', altKey: true });
    expect(matchesChord(pi, 'Alt+P')).toBe(true);
    expect(matchesChord(pi, 'P')).toBe(false);
  });

  it('UIC-SHORTCUT-1.8 never reads AltGr typing a character as Control+Alt', () => {
    const at = press({ key: '@', code: 'KeyQ', ctrlKey: true, altKey: true, altGraph: true });
    expect(matchesChord(at, { key: 'q', modifiers: ['control', 'alt'] })).toBe(false);
    expect(matchesChord(at, { key: '@', modifiers: ['control', 'alt'] })).toBe(false);
    // Control+Alt on a key AltGr types nothing on still matches, as does a press without AltGr.
    const letter = press({ key: 'q', code: 'KeyQ', ctrlKey: true, altKey: true, altGraph: true });
    expect(matchesChord(letter, { key: 'q', modifiers: ['control', 'alt'] })).toBe(true);
    const plain = press({ key: '@', code: 'KeyQ', ctrlKey: true, altKey: true });
    expect(matchesChord(plain, { key: 'q', modifiers: ['control', 'alt'] })).toBe(true);
  });

  it('UIC-SHORTCUT-1.8 tells the explicit Control key from the platform primary modifier', () => {
    const control = press({ key: 'k', code: 'KeyK', ctrlKey: true });
    const meta = press({ key: 'k', code: 'KeyK', metaKey: true });
    expect(matchesChord(control, { key: 'k', modifiers: ['control'] })).toBe(true);
    expect(matchesChord(meta, { key: 'k', modifiers: ['control'] })).toBe(false);
    expect(matchesChord(meta, { key: 'k', modifiers: ['meta'] })).toBe(true);
    expect(matchesChord(press({ key: 'k', ctrlKey: true, shiftKey: true }), 'Control+K')).toBe(
      false,
    );
  });

  it('UIC-SHORTCUT-1.8 never matches a repeat or a composing key press', () => {
    const chord = { key: 'я', modifiers: ['control'] } as const;
    expect(isChordPress(press({ key: 'я', code: 'KeyZ', ctrlKey: true }), chord)).toBe(true);
    expect(isChordPress(press({ key: 'я', ctrlKey: true, repeat: true }), chord)).toBe(false);
    expect(isChordPress(press({ key: 'я', ctrlKey: true, isComposing: true }), chord)).toBe(false);
  });
});

describe('readCommandKey', () => {
  it('UIC-SHORTCUT-1.8 reads a non-Latin letter as the key in its place and other keys as typed', () => {
    expect(readCommandKey({ key: 'я', code: 'KeyZ' })).toBe('z');
    expect(readCommandKey({ key: 'Я', code: 'KeyZ' })).toBe('z');
    expect(readCommandKey({ key: 'а', code: 'KeyF' })).toBe('f');
    expect(readCommandKey({ key: 'Z', code: 'KeyZ' })).toBe('z');
    expect(readCommandKey({ key: 'a', code: 'KeyQ' })).toBe('a');
    expect(readCommandKey({ key: '+', code: 'Equal' })).toBe('+');
    expect(readCommandKey({ key: 'ArrowUp', code: 'ArrowUp' })).toBe('arrowup');
  });

  it('UIC-SHORTCUT-1.8 reads a keydown without a key, as autofill sends, as no press', () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions -- autofill sends a keydown whose key is undefined, which the KeyboardEvent type does not allow
    const autofill = { code: '' } as unknown as KeyboardEvent;
    expect(matchesChord(autofill, 'Ctrl+S')).toBe(false);
    expect(readCommandKey(autofill)).toBe('');
  });
});

it('UIC-CODE-EDITOR-7.1 UIC-SEARCH-PANE-1.4 reads a command letter with Ctrl or Command alone', () => {
  const press = {
    key: 'f',
    code: 'KeyF',
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
  };
  expect(isCommandLetter(press, 'f')).toBe(true);
  expect(isCommandLetter({ ...press, ctrlKey: false, metaKey: true }, 'f')).toBe(true);
  expect(isCommandLetter({ ...press, key: 'а' }, 'f')).toBe(true);
  expect(isCommandLetter({ ...press, key: 'F', shiftKey: true }, 'f')).toBe(false);
  expect(isCommandLetter({ ...press, altKey: true }, 'f')).toBe(false);
  expect(isCommandLetter({ ...press, ctrlKey: false }, 'f')).toBe(false);
  expect(isCommandLetter(press, 'h')).toBe(false);
});
