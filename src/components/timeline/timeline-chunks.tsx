'use client';

import { type DOMAttributes, type ReactNode, useCallback, useMemo, useState } from 'react';
import { useFocusWithin } from '../../primitives/index.js';
import { containsFocus } from '../../utils/composed-focus.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import { type ChunkWindow, useChunkWindow } from '../../utils/use-chunk-window.js';
import { timelineHooks as hooks } from './timeline-hooks.js';
import type { VisibleRow } from './timeline-rows.js';

interface TimelineChunksOptions {
  window: ChunkWindow;
  rows: readonly VisibleRow[];
  rowHeight: number;
  /** Draws the row at `index` in `rows`. */
  renderRow: (entry: VisibleRow, index: number) => ReactNode;
  /** The plain text a row stands in as while its chunk is not drawn. */
  readText: (entry: VisibleRow) => string;
  /** The column, `list` or `body`, whose elements are watched for nearing the view or holding focus. */
  part: string;
}

interface TimelineWindow {
  window: ChunkWindow;
  focusWithinProps: Pick<DOMAttributes<HTMLDivElement>, 'onFocus' | 'onBlur'>;
  onRowFocus: (id: string, row: HTMLDivElement) => void;
}

/** Keeps the focused row's current chunk drawn even before the observer sees its new position. */
export function useTimelineWindow(rows: readonly VisibleRow[]): TimelineWindow {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const focusedIndex = useMemo(
    () =>
      focusedId === null ? -1 : rows.findIndex(({ row }) => toKeyIdentity(row.id) === focusedId),
    [rows, focusedId],
  );
  if (focusedId !== null && focusedIndex === -1) setFocusedId(null);
  const { focusWithinProps } = useFocusWithin({ onBlurWithin: () => setFocusedId(null) });
  const onRowFocus = useCallback((id: string, row: HTMLDivElement) => {
    // A portal's focus bubbles here in React without entering the row in the document.
    if (containsFocus(row)) setFocusedId(id);
  }, []);
  const window = useChunkWindow({
    rows: rows.length,
    pinned: focusedIndex < 0 ? [] : [focusedIndex],
  });
  return { window, focusWithinProps, onRowFocus };
}

/**
 * One column of the chart's rows a chunk at a time (UIC-TIMELINE-1.14): the chunks near the view
 * draw their rows, each other chunk stands in as one `ui-timeline__window` as tall as its rows,
 * holding their text a line each. The children are one flat, keyed list, so a row that moves to
 * another chunk, as when a group above it collapses, keeps its element and its focus.
 */
export function renderTimelineChunks({
  window,
  rows,
  rowHeight,
  renderRow,
  readText,
  part,
}: TimelineChunksOptions): ReactNode[] {
  return Array.from({ length: window.count }, (_, chunk) => {
    const { start, end } = window.rows(chunk);
    const chunkRows = rows.slice(start, end);
    if (window.isDrawn(chunk)) return chunkRows.map((entry, at) => renderRow(entry, start + at));
    return [
      <div
        key={`window ${String(chunk)}`}
        ref={window.watchChunk(chunk, part)}
        {...hooks.slot('window')}
        style={{ height: chunkRows.length * rowHeight }}
      >
        {chunkRows.map(readText).join('\n')}
      </div>,
    ];
  }).flat();
}
