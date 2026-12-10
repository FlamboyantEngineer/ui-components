'use client';

import { createContext, use } from 'react';
import type { DialogProps } from './dialog.js';

/** The open state `DialogHost` gives the modal a `render` entry draws. */
export interface DialogHostEntryState {
  /** False once the entry has closed, while its modal plays its exit. */
  isOpen: boolean;
  /** Closes the entry when the modal closes. */
  onOpenChange: (isOpen: boolean) => void;
  /** Tells the host the modal's exit has ended, so it removes the entry. */
  onExitComplete: () => void;
}

/**
 * The open state of the `render` entry being drawn. The outermost `Dialog` within it is open only
 * while the entry is, whatever its own `isOpen`, so a render that passes its own value cannot keep a
 * closed entry on the page; the `Dialog` clears it for the dialogs nested inside.
 */
export const DialogHostEntryContext = createContext<DialogHostEntryState | null>(null);

type OpenProps = Pick<DialogProps, 'isOpen' | 'defaultOpen' | 'onOpenChange' | 'onExitComplete'>;

/** Calls both callbacks, once when the render passed the host's own. */
function both<A extends unknown[]>(
  own: ((...args: A) => void) | undefined,
  host: (...args: A) => void,
): (...args: A) => void {
  if (own === undefined || own === host) return host;
  return (...args) => {
    own(...args);
    host(...args);
  };
}

/**
 * A `Dialog`'s open props, with the host entry's state as their ceiling when the dialog is the modal
 * a `render` entry draws: a closed entry closes it, while an open entry's dialog still closes itself
 * with its own `isOpen` (and a retained one keeps its content). Both the dialog's own callbacks and
 * the host's run.
 */
export function useHostEntryOpenProps<P extends OpenProps>(props: P): P {
  const entry = use(DialogHostEntryContext);
  if (entry === null) return props;
  return {
    ...props,
    isOpen: entry.isOpen && (props.isOpen ?? true),
    defaultOpen: undefined,
    onOpenChange: both(props.onOpenChange, entry.onOpenChange),
    onExitComplete: both(props.onExitComplete, entry.onExitComplete),
  };
}
