import { describe, expect, it } from 'vitest';
import { isModifierKey, isMoveChord, readHistoryKey, readMoveStep } from './key-chords.js';

const press = (key: string, held: string[] = []) => ({
  key,
  code: '',
  altKey: held.includes('Alt'),
  ctrlKey: held.includes('Control'),
  metaKey: held.includes('Meta'),
  shiftKey: held.includes('Shift'),
  nativeEvent: { isComposing: held.includes('composing'), keyCode: 0 },
});

/** The step Alt with `key` asks for along a horizontal and a vertical list. */
const step = (key: string, isRtl: boolean) =>
  (['horizontal', 'vertical'] as const).map((orientation) =>
    readMoveStep(press(key, ['Alt']), { orientation, isRtl }),
  );

describe('key chords', () => {
  it.each([
    [['Alt'], true],
    [[], false],
    [['Alt', 'Control'], false],
    [['Alt', 'Meta'], false],
    [['Alt', 'Shift'], false],
  ])('UIC-BOARD-2.3 UIC-TABLE-5.3 reads %j as a move: %s', (held, isMove) => {
    expect(isMoveChord(press('ArrowUp', held))).toBe(isMove);
    expect(readMoveStep(press('ArrowUp', held))).toBe(isMove ? -1 : undefined);
  });

  it('UIC-BOARD-3.2 UIC-TABS-3.4 steps along the orientation, mirrored right to left', () => {
    expect(step('ArrowLeft', false)).toEqual([-1, undefined]);
    expect(step('ArrowLeft', true)).toEqual([1, undefined]);
    expect(step('ArrowRight', true)).toEqual([-1, undefined]);
    expect(step('ArrowDown', true)).toEqual([undefined, 1]);
    expect(step('Home', false)).toEqual([undefined, undefined]);
  });

  it.each([
    ['z', ['Control'], 'undo'],
    ['Z', ['Meta', 'Shift'], 'redo'],
    ['y', ['Control'], 'redo'],
    ['Y', ['Control', 'Shift'], null],
    ['z', ['Control', 'Alt'], null],
    ['z', ['Control', 'composing'], null],
    ['z', [], null],
  ])('UIC-FIELD-5.2 UIC-TABLE-17.2 reads %s with %j as %s', (key, held, expected) => {
    expect(readHistoryKey(press(key, held))).toBe(expected);
  });

  it('UIC-CODE-EDITOR-6.3 knows the keys that are modifiers themselves', () => {
    const keys = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'a', 'Tab', 'Escape'];
    expect(keys.filter((key) => isModifierKey({ key }))).toEqual(keys.slice(0, 6));
  });
});
