'use client';

import { type RefObject, type SyntheticEvent, useLayoutEffect, useRef } from 'react';
import { observeMutations } from '../../utils/observe-changes.js';
import { useLatest } from '../../utils/use-latest.js';

/** Whether a mutation took out a node holding the frame, which is back in the page by now. */
function movedFrame(records: readonly MutationRecord[], frame: HTMLIFrameElement): boolean {
  if (!frame.isConnected) return false;
  return records.some((record) =>
    Array.from(record.removedNodes).some((node) => node.contains(frame)),
  );
}

/**
 * Calls `onMove` when the frame, or an element holding it, leaves the page and comes back, as React
 * moves elements when keyed siblings reorder. A browser loads a frame's `srcdoc` again whenever the
 * frame is inserted, so the load that follows is the vetted document starting over, not a navigation.
 * It watches the tree the frame lives in, and the document too when that tree is a shadow root.
 */
function useFrameMoves(
  frameRef: RefObject<HTMLIFrameElement | null>,
  frameKey: number,
  onMove: RefObject<() => void>,
) {
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const roots = new Set<Node>([frame.getRootNode(), frame.ownerDocument]);
    return observeMutations(roots, { childList: true, subtree: true }, (records) => {
      if (movedFrame(records, frame)) onMove.current();
    });
  }, [frameRef, frameKey, onMove]);
}

interface FrameLoadHandlers {
  /** Starts the session over after a move; whether it did, so the next load is expected. */
  onRestart: () => boolean;
  /** The frame loaded a document of its own accord. */
  onNavigation: () => void;
}

/**
 * The frame's `load` handler: the first load of the frame `frameKey` names starts the session, a load that follows a move is the
 * vetted document starting over (`onRestart` ran at the move), and any other load is a navigation.
 */
export function useFrameLoads(
  frameRef: RefObject<HTMLIFrameElement | null>,
  frameKey: number,
  handlers: FrameLoadHandlers,
) {
  const latest = useLatest(handlers);
  const loadedFrameRef = useRef<HTMLIFrameElement>(null);
  /** The frame moved in the page, so its next load is its own document starting again. */
  const movedRef = useRef(false);
  const onMove = useLatest(() => {
    if (latest.current.onRestart()) movedRef.current = true;
  });
  useFrameMoves(frameRef, frameKey, onMove);
  return ({ currentTarget }: SyntheticEvent<HTMLIFrameElement>) => {
    const expected = loadedFrameRef.current !== currentTarget || movedRef.current;
    loadedFrameRef.current = currentTarget;
    movedRef.current = false;
    if (!expected) latest.current.onNavigation();
  };
}
