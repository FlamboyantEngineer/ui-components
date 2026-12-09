import type { ReactNode } from 'react';
import type { ChunkWindow } from '../../utils/use-chunk-window.js';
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
