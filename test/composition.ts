import { fireEvent } from '@testing-library/react';

/**
 * Presses `key`, by its name or with its modifiers, the way an input method sends it: `during` a composition, or `after` it ends, when
 * some browsers report the key that confirmed a candidate with key code 229. Returns whether the
 * page left the key alone.
 */
export function pressComposing(
  target: Element,
  key: string | KeyboardEventInit,
  how: 'during' | 'after' = 'during',
): boolean {
  const mark = how === 'during' ? { isComposing: true } : { keyCode: 229 };
  // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing or keyCode on a keydown
  return fireEvent.keyDown(target, { ...(typeof key === 'string' ? { key } : key), ...mark });
}

/** Presses Enter and Escape during a composition in `input`, then the late Enter after it ends. */
export function pressComposingKeys(input: HTMLElement): void {
  fireEvent.compositionStart(input);
  pressComposing(input, 'Enter');
  pressComposing(input, 'Escape');
  fireEvent.compositionEnd(input);
  pressComposing(input, 'Enter', 'after');
}
