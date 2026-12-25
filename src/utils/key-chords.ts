// What a key press asks for by its modifiers and its key: a move, a step through a history, or
// nothing but a modifier on its own. Where a press may come from is each caller's own rule.

import type { Orientation } from '../core/props.js';
import { readCommandKey } from '../components/shortcut/shortcut-match.js';
import { type CompositionKey, isComposingKey } from './is-composing-key.js';

type HeldKeys = Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>;

/** Whether Alt, Control, Meta or Shift is held. */
export function hasModifier(event: HeldKeys): boolean {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

/** Whether Control or Command is held without Alt, as for a command such as copy or undo. */
export function isCommandChord(event: Omit<HeldKeys, 'shiftKey'>): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey;
}

// React names the Windows key of older browsers `OS`.
const modifierKeys = new Set(['Alt', 'AltGraph', 'CapsLock', 'Control', 'Meta', 'OS', 'Shift']);

/** Whether the pressed key is a modifier itself, pressed alone or on the way to a chord. */
export function isModifierKey(event: Pick<KeyboardEvent, 'key'>): boolean {
  return modifierKeys.has(event.key);
}

/** Whether a keydown holds Alt and no other modifier, as a collection's keyboard moves do. */
export function isMoveChord(event: HeldKeys): boolean {
  return event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

const steps = {
  horizontal: new Map([
    ['ArrowLeft', -1],
    ['ArrowRight', 1],
  ] as const),
  vertical: new Map([
    ['ArrowUp', -1],
    ['ArrowDown', 1],
  ] as const),
} satisfies Record<Orientation, ReadonlyMap<string, -1 | 1>>;

/**
 * The step toward the start (-1) or the end (1) that Alt with an arrow key asks for along
 * `orientation`, or `undefined`. Left and Right are mirrored right to left.
 */
export function readMoveStep(
  event: HeldKeys & Pick<KeyboardEvent, 'key'>,
  { orientation = 'vertical', isRtl = false }: { orientation?: Orientation; isRtl?: boolean } = {},
): -1 | 1 | undefined {
  const keys: ReadonlyMap<string, -1 | 1> = steps[orientation];
  const step = isMoveChord(event) ? keys.get(event.key) : undefined;
  if (step === undefined || orientation === 'vertical' || !isRtl) return step;
  return step === 1 ? -1 : 1;
}

/**
 * What Control or Command with Z or Y asks for: undo, or redo with Shift+Z or Y. Null for any other
 * key and while an input method composes, which owns its keys.
 */
export function readHistoryKey(
  event: HeldKeys & Pick<KeyboardEvent, 'key' | 'code'> & { nativeEvent: CompositionKey },
): 'undo' | 'redo' | null {
  if (!isCommandChord(event) || isComposingKey(event.nativeEvent)) return null;
  const letter = readCommandKey(event);
  if (letter === 'z') return event.shiftKey ? 'redo' : 'undo';
  return letter === 'y' && !event.shiftKey ? 'redo' : null;
}
