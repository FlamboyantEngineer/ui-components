'use client';

import { memo, type ReactNode, type RefCallback, useId } from 'react';
import { useText } from '../../core/provider.js';
import { analysisStrings } from '../../core/strings/index.js';
import type { ChunkWindow } from '../../utils/use-chunk-window.js';
import { ScrollRegion } from '../scroll-region/scroll-region.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import type { MergeBlock, MergeLine, MergeSide } from './merge-blocks.js';
import { mergeViewHooks as hooks } from './merge-view-hooks.js';

export interface MergePaneProps {
  /** The pane's title, which names its scrolling area. */
  label: string;
  /** The conflict the reader moved to. */
  current: number | null;
  /** Receives the scrolling viewport, which scrolls with the other panes. */
  paneRef: (element: HTMLElement | null) => void;
}

interface MergeFrameProps extends Pick<MergePaneProps, 'label' | 'paneRef'> {
  side: MergeSide | 'result';
  children: ReactNode;
}

interface MergeSidePaneProps extends MergePaneProps {
  side: MergeSide;
  blocks: readonly MergeBlock[];
  /**
   * The row each block starts at, counted over every block, and the rows' chunk window, shared by
   * the sides so they draw the same rows.
   */
  rows: { offsets: readonly number[]; window: ChunkWindow };
}

const markers = { unchanged: '', changed: '•', conflict: '!' } as const;

function LineRow({ line, rowRef }: { line: MergeLine; rowRef: RefCallback<Element> }) {
  const strings = useText(analysisStrings);
  return (
    <tr ref={rowRef} {...hooks.slot('line', { change: line.change })}>
      <td {...hooks.slot('number')}>
        <span aria-hidden="true">{line.number}</span>
      </td>
      <td {...hooks.slot('marker')}>
        <span aria-hidden="true">{markers[line.change]}</span>
        <VisuallyHidden as="span">{strings.mergeViewLine(line.change, line.number)}</VisuallyHidden>
      </td>
      <td {...hooks.slot('content')} dir="auto">
        {line.text}
      </td>
    </tr>
  );
}

/** The rows of a block that fall in one chunk of the window: `start` included, `end` excluded. */
interface RowGroup {
  chunk: number;
  start: number;
  end: number;
}

/** Cuts a block's rows at the window's chunk edges; `offset` is the block's first row overall. */
function groupRows(rows: number, offset: number, chunkOf: (row: number) => number): RowGroup[] {
  const groups: RowGroup[] = [];
  for (let row = 0; row < rows; row += 1) {
    const chunk = chunkOf(offset + row);
    const last = groups.at(-1);
    if (last?.chunk === chunk) last.end = row + 1;
    else groups.push({ chunk, start: row, end: row + 1 });
  }
  return groups;
}

interface ChunkRowsProps {
  block: MergeBlock;
  side: MergeSide;
  isCurrent: boolean;
  offset: number;
  /** Which of the block's row groups draw, one `1` or `0` each, so the memo compares a string. */
  drawn: string;
  chunkOf: ChunkWindow['chunkOf'];
  watchRow: ChunkWindow['watchRow'];
  watchChunk: ChunkWindow['watchChunk'];
}

/**
 * One block's rows on one side, padded with filler rows to the block's row count; the rows of a
 * chunk not drawn stand in as one row of their text, padded alike, so the sides stay level.
 * Memoized, so moving between conflicts or scrolling draws only the blocks it changes.
 */
const ChunkRows = /* @__PURE__ */ memo(function ChunkRows(props: ChunkRowsProps) {
  const { block, side, isCurrent, offset, drawn, chunkOf, watchRow, watchChunk } = props;
  const lines = block.lines[side];
  return (
    <tbody {...hooks.slot('chunk', { kind: block.chunk.kind, current: isCurrent })}>
      {groupRows(block.rows, offset, chunkOf).map((group, index) => {
        if (drawn[index] === '0') {
          const text = [];
          for (let row = group.start; row < group.end; row += 1) text.push(lines[row]?.text ?? '');
          return (
            <tr
              key={`window ${String(group.chunk)}`}
              ref={watchChunk(group.chunk, `${side} ${String(block.index)}`)}
              {...hooks.slot('window')}
            >
              <td colSpan={3} dir="auto">
                {text.join('\n')}
              </td>
            </tr>
          );
        }
        return Array.from({ length: group.end - group.start }, (_, at) => {
          const row = group.start + at;
          const line = lines[row];
          const rowRef = watchRow(offset + row, side);
          return line ? (
            <LineRow key={row} line={line} rowRef={rowRef} />
          ) : (
            <tr key={row} ref={rowRef} aria-hidden="true" {...hooks.slot('filler')}>
              <td colSpan={3} />
            </tr>
          );
        });
      })}
    </tbody>
  );
});

/** A titled pane with a scrolling area, shared by the input sides and the result. */
export function MergePane({ side, label, paneRef, children }: MergeFrameProps) {
  const titleId = useId();
  return (
    <div {...hooks.slot('side', { side })}>
      <div id={titleId} {...hooks.slot('title')}>
        {label}
      </div>
      <ScrollRegion
        className={hooks.slotClass('pane')}
        axis="both"
        role="group"
        tabIndex={0}
        aria-labelledby={titleId}
        ref={paneRef}
      >
        {children}
      </ScrollRegion>
    </div>
  );
}

/**
 * One input side: a table of its lines, one body per block, padded with filler rows so every side
 * draws as many rows for a chunk and the sides stay level. Its props hold while the reader edits a
 * conflict's result, so typing redraws only the result pane.
 */
export const MergeSidePane = /* @__PURE__ */ memo(function MergeSidePane({
  side,
  label,
  blocks,
  rows: { offsets, window },
  current,
  paneRef,
}: MergeSidePaneProps) {
  return (
    <MergePane side={side} label={label} paneRef={paneRef}>
      <table {...hooks.slot('table')}>
        {blocks.map((block, index) => {
          const offset = offsets[index] ?? 0;
          const drawn = groupRows(block.rows, offset, window.chunkOf)
            .map((group) => (window.isDrawn(group.chunk) ? '1' : '0'))
            .join('');
          return (
            <ChunkRows
              key={block.index}
              block={block}
              side={side}
              isCurrent={block.conflict !== null && block.conflict === current}
              offset={offset}
              drawn={drawn}
              chunkOf={window.chunkOf}
              watchRow={window.watchRow}
              watchChunk={window.watchChunk}
            />
          );
        })}
      </table>
    </MergePane>
  );
});
