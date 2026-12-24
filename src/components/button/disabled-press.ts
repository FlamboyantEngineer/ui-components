'use client';

import type { JSX, PointerEvent } from 'react';
import { passPrimaryActionKey } from '../../utils/primary-action-keys.js';

/**
 * Ends the press React Aria starts on a disabled button: browsers send it pointer events but no
 * click, so the press would otherwise last and swallow the first press once it is enabled.
 */
function endDisabledPress(event: PointerEvent<HTMLButtonElement>) {
  const { currentTarget, pointerId, pointerType } = event;
  const view = currentTarget.ownerDocument.defaultView;
  if (!view) return;
  currentTarget.dispatchEvent(
    new view.PointerEvent('pointercancel', { bubbles: true, pointerId, pointerType }),
  );
}

/** The handler a natively disabled button adds to end React Aria's press on release. */
export function toDisabledPressProps(isDisabled: boolean) {
  return isDisabled ? { onPointerUp: endDisabledPress } : {};
}

/** Handlers a refusing button keeps, so focus, hover and their tooltips still work. */
const keptHandler =
  /Focus|Blur|Hover|Pointer(Enter|Leave|Over|Out|Move)|Mouse(Enter|Leave|Over|Out)/;

/**
 * A `<button>`'s props without the handlers that activate it: presses, clicks and keys, whether
 * the button's own or merged in from a trigger's context such as a menu's. A dialog around it still
 * learns which modified Enter came through here, and stops the browser's own click for it.
 */
export function withoutActivation(
  props: JSX.IntrinsicElements['button'],
): JSX.IntrinsicElements['button'] {
  const kept = Object.entries(props).filter(
    ([key]) => !key.startsWith('on') || keptHandler.test(key),
  );
  return { ...Object.fromEntries(kept), onKeyDown: passPrimaryActionKey };
}
