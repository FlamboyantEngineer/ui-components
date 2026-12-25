import { type CompositionKey, isComposingKey } from './is-composing-key.js';

/** The parts of a key event that tell whether a control may edit on it. */
export type EditKey = CompositionKey &
  Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'defaultPrevented'>;

/** Whether Alt, Control or Meta is held, whose chords the browser and the application keep. */
export function hasCommandModifier(
  event: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey'>,
): boolean {
  return event.altKey || event.ctrlKey || event.metaKey;
}

/**
 * Whether a key press is free for a control's own keyboard edits: not part of an input method
 * composition, not already handled, and without Alt, Control or Meta, which the browser and the
 * application keep for navigation and shortcuts. Shift is left to the control, which may document
 * it as an edit.
 */
export function isFreeEditKey(event: EditKey): boolean {
  return !isComposingKey(event) && !event.defaultPrevented && !hasCommandModifier(event);
}

/**
 * Whether a key press asks to remove the focused item: Delete or Backspace, free for the control.
 * Removing moves focus to a neighbour, so a caller removes nothing on a held key's `repeat`, which
 * would otherwise empty the list one item after another.
 */
export function isRemovalKey(event: EditKey & Pick<KeyboardEvent, 'key'>): boolean {
  return (event.key === 'Delete' || event.key === 'Backspace') && isFreeEditKey(event);
}
