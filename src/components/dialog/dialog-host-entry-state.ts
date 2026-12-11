'use client';

import { createContext, use, useContext, useId, useLayoutEffect } from 'react';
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

/** Which dialog drawn by an entry is its modal: the id of the first one that claimed it. */
export interface DialogHostEntryClaim {
  owner: string | null;
}

/** The `render` entry being drawn: its open state and the claim on it. */
export interface DialogHostEntry {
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

/** Takes the entry for `id` when no other dialog holds it; whether `id` holds it now. */
function takeClaim(claim: DialogHostEntryClaim, id: string): boolean {
  claim.owner ??= id;
  return claim.owner === id;
}

function releaseClaim(claim: DialogHostEntryClaim, id: string) {
  if (claim.owner === id) claim.owner = null;
}

/** The entry this dialog is the modal of, if it claimed one: the first dialog outside a trigger. */
function useClaimedEntry(): DialogHostEntryState | null {
  const entry = use(DialogHostEntryContext);
  const trigger = useContext(OverlayTriggerStateContext);
  const id = useId();
  const candidate = trigger === null ? entry : null;
  const claims = candidate !== null && takeClaim(candidate.claim, id);
  useLayoutEffect(() => {
    if (candidate === null) return undefined;
    takeClaim(candidate.claim, id);
    return () => releaseClaim(candidate.claim, id);
  }, [candidate, id]);
  return claims ? candidate.state : null;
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
 * the host's run.
 */
export function useHostEntryOpenProps<P extends OpenProps>(props: P): P {
  const entry = useClaimedEntry();
  if (entry === null) return props;
  return {
    ...props,
    isOpen: entry.isOpen && (props.isOpen ?? true),
    defaultOpen: undefined,
    onOpenChange: both(props.onOpenChange, entry.onOpenChange),
    onExitComplete: both(props.onExitComplete, entry.onExitComplete),
  };
}
