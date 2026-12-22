'use client';

import {
  createContext,
  use,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useSyncExternalStore,
} from 'react';
import { OverlayTriggerStateContext } from '../../primitives/index.js';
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

/** Which dialog drawn by an entry is its modal: the first one that asked for it and is still there. */
export interface DialogHostEntryClaim {
  /** Whether the dialog `id` is the modal, another dialog, or none has asked yet. */
  getRole: (id: string) => 'undecided' | 'modal' | 'other';
  subscribe: (onChange: () => void) => () => void;
  /** Asks for the entry, after the dialogs that asked before. */
  add: (id: string) => void;
  remove: (id: string) => void;
}

export function createEntryClaim(): DialogHostEntryClaim {
  const ids = new Set<string>();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    getRole(id) {
      const [first] = ids;
      if (first === undefined) return 'undecided';
      return first === id ? 'modal' : 'other';
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    add(id) {
      if (ids.has(id)) return;
      ids.add(id);
      notify();
    },
    remove(id) {
      if (ids.delete(id)) notify();
    },
  };
}

/** The `render` entry being drawn: its open state and the claim on it. */
interface DialogHostEntry {
  state: DialogHostEntryState;
  claim: DialogHostEntryClaim;
}

/**
 * The `render` entry being drawn. The first `Dialog` within it that is not inside a trigger claims
 * it: that dialog is open only while the entry is, whatever its own `isOpen`, so a render that
 * passes its own value cannot keep a closed entry on the page. Every other dialog (a sibling, one a
 * trigger opens, one inside a `Drawer` or inside the modal) keeps its own open props; the claiming
 * `Dialog` and `Drawer` clear the entry for what they hold.
 */
export const DialogHostEntryContext = createContext<DialogHostEntry | null>(null);

const ignoreClaim = () => () => {};

/** The entry a dialog outside a trigger is drawn by, and whether the dialog is its modal. */
function useEntryRole() {
  const entry = use(DialogHostEntryContext);
  const trigger = useContext(OverlayTriggerStateContext);
  const id = useId();
  const state = trigger === null && entry ? entry.state : null;
  const claim = trigger === null && entry ? entry.claim : null;
  const readRole = () => claim?.getRole(id) ?? 'other';
  const role = useSyncExternalStore(claim?.subscribe ?? ignoreClaim, readRole, readRole);
  // Claimed once the dialog is on the page, never in render: React throws a first render away when
  // content beside or inside the dialog waits for data, and nothing would give its claim back. The
  // dialogs draw again, open, before the browser paints.
  useLayoutEffect(() => claim?.add(id), [claim, id]);
  // Given back only when the dialog leaves: waiting content hides it and cleans up layout effects.
  useEffect(() => {
    claim?.add(id);
    return () => claim?.remove(id);
  }, [claim, id]);
  return { state, role };
}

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
 * the host's run. The second value is true until it is known which dialog is the modal: all of them
 * stay closed until then, so they open in the order they are drawn.
 */
export function useHostEntryOpenProps<P extends OpenProps>(props: P): [P, boolean] {
  const { state: entry, role } = useEntryRole();
  if (entry === null || role !== 'modal') return [props, role === 'undecided'];
  return [
    {
      ...props,
      isOpen: entry.isOpen && (props.isOpen ?? true),
      defaultOpen: undefined,
      onOpenChange: both(props.onOpenChange, entry.onOpenChange),
      onExitComplete: both(props.onExitComplete, entry.onExitComplete),
    },
    false,
  ];
}
