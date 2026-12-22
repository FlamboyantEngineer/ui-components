'use client';

import {
  createContext,
  type KeyboardEvent,
  type KeyboardEventHandler,
  type ReactElement,
  useContext,
} from 'react';

/** A dialog owns modified Enter; its controls leave that key to its bubbling shortcut. */
export const PrimaryActionKeysContext = createContext(false);

const passedButtonKeys = new WeakSet<Event>();

/** Records a control's modified Enter without consuming it before content handlers can refuse it. */
export function passPrimaryActionKey(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey)) return false;
  passedButtonKeys.add(event.nativeEvent);
  return true;
}

/** Stops native button activation after the dialog and its content have handled the passed key. */
export function preventPrimaryActionButtonDefault(event: KeyboardEvent<HTMLElement>): void {
  if (passedButtonKeys.has(event.nativeEvent)) event.preventDefault();
}

/** What an element that leaves modified Enter to a dialog takes keys through. */
interface KeyedProps {
  onKeyDown?: KeyboardEventHandler<HTMLElement> | undefined;
}

/** The `render` to spread over a React Aria element's props, when it needs one. */
interface PrimaryKeysRender<P, S> {
  render?: (props: P, state: S) => ReactElement;
}

/**
 * The React Aria `render` of an element that is pressed with Enter, leaving a dialog's modified
 * Enter to the dialog's shortcut: the element's own key handler skips it, so it neither acts nor
 * consumes it. Outside a dialog, the caller's own `render`, when it has one.
 */
export function usePrimaryKeysRender<P extends KeyedProps, S>(
  render: ((props: P, state: S) => ReactElement) | undefined,
  draw: (props: P) => ReactElement,
): PrimaryKeysRender<P, S> {
  const isBoundary = useContext(PrimaryActionKeysContext);
  if (!isBoundary) return render ? { render } : {};
  return {
    render: (props, state) => {
      const onKeyDown: KeyboardEventHandler<HTMLElement> = (event) => {
        if (!passPrimaryActionKey(event)) props.onKeyDown?.(event);
      };
      const keyed = { ...props, onKeyDown };
      return render ? render(keyed, state) : draw(keyed);
    },
  };
}
