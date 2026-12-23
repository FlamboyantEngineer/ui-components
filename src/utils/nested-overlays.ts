'use client';

// The overlays opened from inside a dialog, a popover or a drawer. React Aria lets only the topmost
// overlay close on Escape and never closes one on a press in a top layer, so an enclosing overlay
// needs to know what is open inside it: a preview the pointer opened, which has no focus to hear the
// key, and the lists and menus over a floating dialog.

import { createContext, useContext, useLayoutEffect, useMemo } from 'react';
import { isComposingKey } from './is-composing-key.js';
import { isElement } from './is-element.js';
import { useLatest } from './use-latest.js';

/** An open overlay that Escape or a press in an enclosing overlay may close. */
interface NestedOverlay {
  /** Names the overlay; copies of it, as React Aria draws for a collection, share the token. */
  token: WeakKey;
  close: () => void;
  /** For a preview: whether it is the last one opened, which Escape closes first. */
  isCurrentPreview?: (() => boolean) | undefined;
  /** Whether an Escape pressed around it is for it, as for a list its field controls. */
  holdsEscape: boolean;
  /** Whether a press on `target`, in an overlay around it, closes it. */
  closesOnPress: (target: Element) => boolean;
}

/** The overlays open inside one enclosing overlay, at any depth. */
export interface NestedOverlays {
  register: (overlay: NestedOverlay) => () => void;
  /** Closes the current preview, if one is open inside; whether it did. */
  closePreview: () => boolean;
  /**
   * Whether an Escape is for an overlay inside: one that holds the key, or any when it was pressed
   * outside the enclosing overlay itself, in one of theirs.
   */
  holdsEscape: (isFromWithin: boolean) => boolean;
  closePressed: (target: Element) => void;
  /** Whether an overlay other than a preview is open inside. */
  hasOpenOverlay: () => boolean;
}

function createNestedOverlays(parent: NestedOverlays | null): NestedOverlays {
  const open = new Set<NestedOverlay>();
  return {
    register(overlay) {
      open.add(overlay);
      const leaveParent = parent?.register(overlay);
      return () => {
        open.delete(overlay);
        leaveParent?.();
      };
    },
    closePreview() {
      const preview = [...open].find((overlay) => overlay.isCurrentPreview?.());
      preview?.close();
      return preview !== undefined;
    },
    holdsEscape: (isWithin) =>
      [...open].some((overlay) => overlay.holdsEscape || !(isWithin || overlay.isCurrentPreview)),
    closePressed(target) {
      const closed = new Set<WeakKey>();
      for (const overlay of [...open].reverse()) {
        if (closed.has(overlay.token) || !overlay.closesOnPress(target)) continue;
        closed.add(overlay.token);
        overlay.close();
      }
    },
    hasOpenOverlay: () => [...open].some((overlay) => !overlay.isCurrentPreview),
  };
}

/** The registry of the nearest enclosing overlay, which the overlays inside it join. */
export const NestedOverlaysContext = createContext<NestedOverlays | null>(null);

/** A registry for the caller's own content, for its `NestedOverlaysContext`. */
export function useNestedOverlays(): NestedOverlays {
  const parent = useContext(NestedOverlaysContext);
  return useMemo(() => createNestedOverlays(parent), [parent]);
}

/** Joins the enclosing overlay's registry while `isOpen`. */
export function useNestedOverlay(
  isOpen: boolean,
  { token, ...overlay }: Omit<NestedOverlay, 'isCurrentPreview'>,
): void {
  const registry = useContext(NestedOverlaysContext);
  const latest = useLatest(overlay);
  useLayoutEffect(() => {
    if (!isOpen || !registry) return undefined;
    return registry.register({
      token,
      close: () => latest.current.close(),
      get holdsEscape() {
        return latest.current.holdsEscape;
      },
      closesOnPress: (target) => latest.current.closesOnPress(target),
    });
  }, [isOpen, registry, token, latest]);
}

/** The parts of a React key event the enclosing overlay reads and stops. */
interface NestedKeyEvent {
  key: string;
  nativeEvent: KeyboardEvent;
  preventDefault: () => void;
  stopPropagation: () => void;
}

/**
 * Gives an unhandled Escape in an overlay to the preview open inside it: the first press closes the
 * preview, the next the overlay. A list or menu open there goes first. Returns whether it did.
 */
export function closePreviewOnEscape(event: NestedKeyEvent, nested: NestedOverlays): boolean {
  if (event.key !== 'Escape' || isComposingKey(event.nativeEvent)) return false;
  if (nested.holdsEscape(true) || !nested.closePreview()) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

/** Whether an event that reached `element` through React came from inside it, not from a portal. */
export function isFromWithin(event: { currentTarget: Element; target: EventTarget }): boolean {
  return isElement(event.target) && event.currentTarget.contains(event.target);
}
