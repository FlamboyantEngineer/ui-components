'use client';

import { type KeyboardEvent, type Ref, useCallback, useId, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings, historyStrings, redlineStrings } from '../../core/strings/index.js';
import {
  type BlockComparison,
  compareBlocks,
  type ComparedBlockRow,
  type DocumentBlock,
} from '../../utils/compare-blocks.js';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { isSameDocument } from '../../utils/is-same-document.js';
import { getElementByIdWithin } from '../../utils/owner-window.js';
import { type ChunkWindow, useChunkWindow } from '../../utils/use-chunk-window.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { readCommandKey } from '../shortcut/shortcut.js';
import {
  RedlineCompareColumns,
  RedlineCompareHeader,
  redlineCompareHooks as hooks,
} from './redline-compare-parts.js';
import { type RedlineDecision, RedlineRow } from './redline-row.js';

export type { RedlineDecision } from './redline-row.js';

/** `inline` draws both documents in one column; `split` draws the old beside the new. */
export type RedlineCompareLayout = 'inline' | 'split';

/** A decision the reader took on one change, with the row it is about. */
export interface RedlineResolution<B extends DocumentBlock = DocumentBlock> {
  decision: RedlineDecision;
  /** The change: its key, its kind, both blocks where it has them and their indices. */
  row: ComparedBlockRow<B>;
}

export interface RedlineCompareProps<B extends DocumentBlock = DocumentBlock>
  extends BaseProps, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** The blocks of the document before the change. */
  oldBlocks: readonly B[];
  /** The blocks of the document after the change. */
  newBlocks: readonly B[];
  /** One column, or the two documents side by side. Defaults to `inline`. */
  layout?: RedlineCompareLayout | undefined;
  /** Heads the old column of a split compare. Defaults to the provider's `valueBefore` string. */
  oldLabel?: string | undefined;
  /** Heads the new column of a split compare. Defaults to the provider's `valueAfter` string. */
  newLabel?: string | undefined;
  /** The decisions taken so far by change key, controlled. */
  decisions?: RedlineDecisions | undefined;
  /** The decisions the compare starts with when it keeps them itself (until the documents change). */
  defaultDecisions?: RedlineDecisions | undefined;
  /** Called with every decision once the reader accepts or rejects a change. */
  onDecisionsChange?: ((decisions: RedlineDecisions) => void) | undefined;
  /** Called with the one decision the reader took, and the row it is about. */
  onResolve?: ((resolution: RedlineResolution<B>) => void) | undefined;
}

/** Decisions on changes, by the change row's key. */
export type RedlineDecisions = Readonly<Record<string, RedlineDecision>>;

const noDecisions: RedlineDecisions = {};

/** A row the reader can step to and decide on: every difference but a moved block's old position. */
const isChangeRow = (row: ComparedBlockRow) => row.change !== 'unchanged' && row.move !== 'from';

/** A row's text as a stand-in shows it: the new document's block, or the old one's if removed. */
const readRowText = (row: ComparedBlockRow) => (row.newBlock ?? row.oldBlock)?.text ?? '';

/** Steps between changes and moved blocks' positions, focusing the row it reaches. */
function useRedlineNavigation(
  comparison: BlockComparison,
  baseId: string,
  ref: Ref<HTMLDivElement> | undefined,
) {
  const [rootRef, setRootRef] = useForwardedRef(ref);
  const [current, setCurrent] = useStateFor<string | null>(comparison, null);
  const { changes, positions } = useMemo(
    () => ({
      changes: comparison.rows.filter(isChangeRow),
      positions: new Map(comparison.rows.map((row, position) => [row.key, position])),
    }),
    [comparison],
  );
  const index = changes.findIndex((row) => row.key === current);
  const currentPosition = current === null ? undefined : positions.get(current);
  // Long comparisons draw a chunk of rows at a time (UIC-REDLINE-COMPARE-2.5).
  const window = useChunkWindow({
    rows: comparison.rows.length,
    pinned: currentPosition === undefined ? [] : [currentPosition],
  });
  const { reveal } = window;
  const rowId = (key: string) => `${baseId}-row-${positions.get(key)}`;
  const goTo = useCallback(
    (key: string) => {
      if (changes.some((row) => row.key === key)) setCurrent(key);
      const position = positions.get(key);
      if (position !== undefined) reveal(position);
      const element = getElementByIdWithin(rootRef.current, `${baseId}-row-${positions.get(key)}`);
      element?.focus();
      element?.scrollIntoView?.({ block: 'nearest' });
    },
    [changes, positions, baseId, rootRef, setCurrent, reveal],
  );
  const move = (step: 1 | -1) => {
    const target = changes[current === null ? (step === 1 ? 0 : -1) : index + step];
    if (target) goTo(target.key);
  };
  return {
    setRootRef,
    current,
    window,
    rowId,
    goTo,
    move,
    canMove: { previous: current !== null && index > 0, next: index < changes.length - 1 },
  };
}

/**
 * The decisions on `comparison`'s changes, controlled by `decisions` or held here from
 * `defaultDecisions` until the comparison changes, and a stable `resolve` that takes one and
 * reports it, so the memoized rows draw again only when their own state changes.
 */
function useRedlineDecisions<B extends DocumentBlock>(
  comparison: BlockComparison<B>,
  options: Pick<
    RedlineCompareProps<B>,
    'decisions' | 'defaultDecisions' | 'onDecisionsChange' | 'onResolve'
  >,
) {
  const [ownDecisions, setOwnDecisions] = useStateFor(
    comparison,
    options.defaultDecisions ?? noDecisions,
  );
  const decisions = options.decisions ?? ownDecisions;
  const isControlled = options.decisions !== undefined;
  const latest = useLatest({ ...options, decisions, comparison, isControlled });
  const resolve = useCallback(
    (key: string, decision: RedlineDecision) => {
      const { decisions: taken, comparison: compared, ...callbacks } = latest.current;
      if (taken[key] === decision) return;
      const next = { ...taken, [key]: decision };
      if (!callbacks.isControlled) setOwnDecisions(next);
      callbacks.onDecisionsChange?.(next);
      const row = compared.rows.find((entry) => entry.key === key);
      if (row) callbacks.onResolve?.({ decision, row });
    },
    [latest, setOwnDecisions],
  );
  return { decisions, resolve };
}

interface RedlineRowsProps {
  rows: readonly ComparedBlockRow[];
  window: ChunkWindow;
  rowId: (key: string) => string;
  isSplit: boolean;
  current: string | null;
  decisions: RedlineDecisions;
  onResolve: ((key: string, decision: RedlineDecision) => void) | undefined;
  onJump: (key: string) => void;
}

/** The rows' list: the chunks near the view draw their rows, the others stand in as their text. */
function RedlineRows(props: RedlineRowsProps) {
  const { rows, window, rowId, isSplit, current, decisions, onResolve, onJump } = props;
  return (
    <ol {...hooks.slot('rows')}>
      {Array.from({ length: window.count }, (_, chunk) => {
        const { start, end } = window.rows(chunk);
        const chunkRows = rows.slice(start, end);
        if (!window.isDrawn(chunk)) {
          return (
            <li
              key={`window ${String(chunk)}`}
              ref={window.watchChunk(chunk)}
              {...hooks.slot('window')}
            >
              {chunkRows.map(readRowText).join('\n')}
            </li>
          );
        }
        return chunkRows.map((row, at) => (
          <RedlineRow
            key={row.key}
            row={row}
            rowId={rowId(row.key)}
            rowRef={window.watchRow(start + at)}
            isSplit={isSplit}
            isCurrent={row.key === current}
            decision={decisions[row.key]}
            onResolve={isChangeRow(row) ? onResolve : undefined}
            onJump={onJump}
          />
        ));
      })}
    </ol>
  );
}

/**
 * The block-level redline of two rich documents: blocks aligned by id or text, inserted and
 * deleted words inline, changed kinds and formatting noted, moved blocks linked between their two
 * positions, inline or side by side, with steps between changes and accept and reject buttons that
 * report each decision as plain data.
 */
export function RedlineCompare<B extends DocumentBlock>({
  oldBlocks,
  newBlocks,
  layout = 'inline',
  oldLabel,
  newLabel,
  decisions: controlledDecisions,
  defaultDecisions,
  onDecisionsChange,
  onResolve,
  className,
  ref,
  ...rest
}: RedlineCompareProps<B>) {
  const strings = useText(contentStrings, historyStrings, redlineStrings);
  const baseId = useId();
  // Equal documents keep the comparison, so a parent that rebuilds its arrays keeps decisions.
  const oldDocument = useEqualValue(oldBlocks, isSameDocument);
  const newDocument = useEqualValue(newBlocks, isSameDocument);
  const comparison = useMemo(
    () => compareBlocks(oldDocument, newDocument),
    [oldDocument, newDocument],
  );
  const { move, setRootRef, canMove, rowId, current, goTo, window } = useRedlineNavigation(
    comparison,
    baseId,
    ref,
  );
  const { decisions, resolve } = useRedlineDecisions(comparison, {
    decisions: controlledDecisions,
    defaultDecisions,
    onDecisionsChange,
    onResolve,
  });
  const isSplit = layout === 'split';
  const canDecide = onResolve !== undefined || onDecisionsChange !== undefined;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || isEditableTarget(event.target)) return;
    const key = readCommandKey(event);
    if (key === 'n') move(1);
    else if (key === 'p') move(-1);
    else return;
    event.preventDefault();
  };
  const labelledBy = rest['aria-labelledby'];
  return (
    <div
      {...rest}
      {...hooks.root({ className, props: rest, data: { layout } })}
      aria-label={rest['aria-label'] ?? (labelledBy ? undefined : strings.redlineComparison)}
      ref={setRootRef}
      role="group"
      onKeyDown={onKeyDown}
    >
      <RedlineCompareHeader counts={comparison.counts} canMove={canMove} onMove={move} />
      {isSplit ? (
        <RedlineCompareColumns
          labels={{ old: oldLabel ?? strings.valueBefore, new: newLabel ?? strings.valueAfter }}
        />
      ) : null}
      <RedlineRows
        rows={comparison.rows}
        window={window}
        rowId={rowId}
        isSplit={isSplit}
        current={current}
        decisions={decisions}
        onResolve={canDecide ? resolve : undefined}
        onJump={goTo}
      />
    </div>
  );
}
