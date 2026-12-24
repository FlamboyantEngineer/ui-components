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

/** A DOM element's key handlers. */
interface KeyedProps {
  onKeyDownCapture?: KeyboardEventHandler<HTMLElement> | undefined;
  onKeyDown?: KeyboardEventHandler<HTMLElement> | undefined;
}

/**
 * An element's props inside a dialog, where its own key handlers skip the dialog's modified Enter,
 * so it neither acts on it nor consumes it; the caller's own handler, `onPassed`, still hears it.
 * Outside a dialog, the props as they are.
 */
export function keepPrimaryKeys<P extends KeyedProps>(
  props: P,
  isBoundary: boolean,
  onPassed?: KeyboardEventHandler<HTMLElement>,
): P {
  if (!isBoundary) return props;
  const { onKeyDownCapture, onKeyDown } = props;
  return {
    ...props,
    onKeyDownCapture(event: KeyboardEvent<HTMLElement>) {
      if (!passPrimaryActionKey(event)) onKeyDownCapture?.(event);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (!passPrimaryActionKey(event)) onKeyDown?.(event);
      // An element without a handler takes no keys now: it is disabled.
      else if (onKeyDown) onPassed?.(event);
    },
  };
}

/** A key event as React Aria hands it to a caller's handler. */
type HandlerKeyEvent = KeyboardEvent<HTMLElement> & { continuePropagation: () => void };

/** What a caller sets on a React Aria element: its `render` and its own key handler. */
interface CallerProps<P, S> {
  render?: ((props: P, state: S) => ReactElement) | undefined;
  onKeyDown?: ((event: HandlerKeyEvent) => void) | undefined;
}

/**
 * The React Aria `render` of an element that is pressed with Enter, leaving a dialog's modified
 * Enter to the dialog's shortcut: the element's own key handler skips it, while the caller's
 * `onKeyDown` hears it as it does any key. Outside a dialog, the caller's own `render`, when it has
 * one.
 */
export function usePrimaryKeysRender<P extends KeyedProps, S>(
  { render, onKeyDown }: CallerProps<P, S>,
  draw: (props: P) => ReactElement,
): Pick<CallerProps<P, S>, 'render'> {
  const isBoundary = useContext(PrimaryActionKeysContext);
  if (!isBoundary) return render ? { render } : {};
  // The passed key goes on to the dialog by itself, so continuing asks for nothing more.
  const onPassed = (event: KeyboardEvent<HTMLElement>) =>
    onKeyDown?.(Object.assign(event, { continuePropagation: () => {} }));
  return {
    render: (props, state) => {
      const keyed = keepPrimaryKeys(props, isBoundary, onPassed);
      return render ? render(keyed, state) : draw(keyed);
    },
  };
}
