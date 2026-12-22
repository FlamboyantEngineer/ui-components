'use client';

// The messages a reader's selection runs over, which a virtualized transcript keeps mounted so that
// Copy takes them all (UIC-CHAT-TRANSCRIPT-1.6).

import { type RefObject, useEffect } from 'react';
import type { TranscriptOrder } from './transcript-heights.js';
import type { TranscriptRuntime, TranscriptSettings } from './transcript-runtime.js';

/** A selection by its first and last message, and whether it began at the first one. */
export interface TranscriptSelection {
  first: string;
  last: string;
  isForward: boolean;
}

/** The most messages a selection keeps mounted. */
const selectionLimit = 500;

/** The document's selection as far as it covers mounted messages, or `null`. */
function readSelection({ feed, mounted }: TranscriptRuntime): TranscriptSelection | null {
  const selection = feed.current?.ownerDocument.getSelection();
  if (!feed.current || !selection || selection.isCollapsed || selection.rangeCount === 0)
    return null;
  const range = selection.getRangeAt(0);
  if (!range.intersectsNode(feed.current)) return null;
  const isSelected = (element: HTMLElement) => range.intersectsNode(element);
  const first = mounted.keys[mounted.elements.findIndex(isSelected)];
  const last = mounted.keys[mounted.elements.findLastIndex(isSelected)];
  if (first === undefined || last === undefined) return null;
  const isForward =
    selection.anchorNode === range.startContainer && selection.anchorOffset === range.startOffset;
  return { first, last, isForward };
}

/** The children from a selection's first message to its last, counted from where it began. */
export function listSelected(
  selection: TranscriptSelection | null,
  { keys, indexOf }: TranscriptOrder,
): readonly string[] {
  const first = selection === null ? undefined : indexOf.get(selection.first);
  const last = selection === null ? undefined : indexOf.get(selection.last);
  if (first === undefined || last === undefined) return [];
  return selection?.isForward
    ? keys.slice(first, Math.min(last + 1, first + selectionLimit))
    : keys.slice(Math.max(first, last + 1 - selectionLimit), last + 1);
}

/** Reads the selection again, and renders again when it covers other messages. */
function noteSelection(runtime: TranscriptRuntime, settings: TranscriptSettings) {
  const next = readSelection(runtime);
  const { selection } = runtime;
  if (
    next?.first === selection?.first &&
    next?.last === selection?.last &&
    next?.isForward === selection?.isForward
  )
    return;
  runtime.selection = next;
  if (settings.virtualized) settings.requestRender();
}

/** Follows the document's selection while the transcript is mounted. */
export function useSelectedMessages(
  runtime: TranscriptRuntime,
  latest: RefObject<TranscriptSettings>,
) {
  useEffect(() => {
    const document = runtime.viewport.current?.ownerDocument;
    if (!document) return undefined;
    const onChange = () => noteSelection(runtime, latest.current);
    document.addEventListener('selectionchange', onChange);
    return () => document.removeEventListener('selectionchange', onChange);
  }, [runtime, latest]);
}
