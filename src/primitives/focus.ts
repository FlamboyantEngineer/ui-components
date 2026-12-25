'use client';

// Focus containment, restoration and programmatic focus movement.

import { addWindowFocusTracking } from 'react-aria/private/interactions/useFocusVisible';
import { getOwnerDocument } from '../utils/owner-window.js';

export {
  FocusScope,
  useFocusable,
  useFocusManager,
  useFocusRing,
  useFocusWithin,
} from 'react-aria';
export { Focusable } from 'react-aria-components';
// The props a trigger such as `PreviewTrigger` hands the focusable it wraps. The barrel does not
// export it. Initial pointer entry also needs the current input modality before it reaches a trigger.
export { FocusableContext } from 'react-aria/private/interactions/useFocusable';
export {
  getInteractionModality,
  setInteractionModality,
} from 'react-aria/private/interactions/useFocusVisible';

/**
 * Has React Aria hear the keys and presses of `element`'s window, which it needs to tell keyboard
 * from pointer focus there. It listens in the script's own window by itself, and stops in another
 * one when that window unloads.
 */
export function trackWindowInput(element: Element): void {
  const owner = getOwnerDocument(element);
  if (owner !== document) addWindowFocusTracking(owner.body);
}
