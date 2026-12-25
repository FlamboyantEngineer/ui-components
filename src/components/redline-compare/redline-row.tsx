'use client';

import { memo, type ReactNode, type RefCallback } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings, redlineStrings } from '../../core/strings/index.js';
import type { BlockChange, ComparedBlockRow } from '../../utils/compare-blocks.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Button } from '../button/button.js';
import {
  nameBlockType,
  RedlineBlock,
  redlineCompareHooks as hooks,
  RedlineMarker,
} from './redline-compare-parts.js';
import { createRedlineWords, type RedlineSide } from './redline-text.js';

/** A decision on one change. */
export type RedlineDecision = 'accepted' | 'rejected';

interface RedlineRowProps {
  row: ComparedBlockRow;
  /** The row element's id. */
  rowId: string;
  /** Watches the row element for nearing the view. */
  rowRef: RefCallback<Element>;
  isSplit: boolean;
  isCurrent: boolean;
  decision: RedlineDecision | undefined;
  /** Decides the change by its row's key; without it the row draws no decision buttons. */
  onResolve: ((key: string, decision: RedlineDecision) => void) | undefined;
  /** Moves to the row with this key: a moved block's other position. */
  onJump: (key: string) => void;
}

/** The block a cell draws: a moved block draws only at its own position on each side. */
function readSideBlock(row: ComparedBlockRow, side: RedlineSide) {
  if (side === 'old') return row.move === 'to' ? undefined : row.oldBlock;
  return side === 'new' ? row.newBlock : (row.newBlock ?? row.oldBlock);
}

function RedlineCell({ row, side }: { row: ComparedBlockRow; side: RedlineSide }) {
  const block = readSideBlock(row, side);
  return (
    <div {...hooks.slot('cell', { side, empty: !block })}>
      {block ? <RedlineBlock block={block} words={createRedlineWords(row, side)} /> : null}
    </div>
  );
}

/** The notes under a row: a changed kind, changed formatting, and a moved block's jump button. */
function RedlineNotes({ row, onJump }: Pick<RedlineRowProps, 'row' | 'onJump'>) {
  const strings = useText(commonStrings, redlineStrings);
  const { oldBlock, newBlock } = row;
  const notes: ReactNode[] = [];
  if (row.isTypeChanged && oldBlock && newBlock) {
    const text = strings.redlineTypeChange(
      nameBlockType(oldBlock, strings),
      nameBlockType(newBlock, strings),
    );
    notes.push(
      <span key="type" {...hooks.slot('note', { note: 'type' })}>
        {text}
      </span>,
    );
  }
  if (row.isFormatChanged) {
    notes.push(
      <span key="format" {...hooks.slot('note', { note: 'format' })}>
        {strings.redlineFormatChange}
      </span>,
    );
  }
  if (row.move) {
    notes.push(
      <Button
        key="jump"
        variant="link"
        size="sm"
        className={hooks.slotClass('jump')}
        onPress={() => onJump(requireDefined(row.counterpartKey))}
      >
        {row.move === 'from' ? strings.redlineGoToNewPosition : strings.redlineGoToOldPosition}
      </Button>,
    );
  }
  return notes.length > 0 ? <div {...hooks.slot('notes')}>{notes}</div> : null;
}

function RedlineActions(props: {
  decision: RedlineDecision | undefined;
  labelId: string;
  onResolve: (decision: RedlineDecision) => void;
}) {
  const strings = useText(commonStrings, redlineStrings);
  const choices = [
    { decision: 'accepted', slot: 'accept', label: strings.redlineAccept },
    { decision: 'rejected', slot: 'reject', label: strings.redlineReject },
  ] as const;
  return (
    <div {...hooks.slot('actions')}>
      {choices.map(({ decision, slot, label }) => (
        <Button
          key={decision}
          variant="secondary"
          size="sm"
          className={hooks.slotClass(slot)}
          aria-describedby={props.labelId}
          isSelected={props.decision === decision}
          aria-pressed={props.decision === decision}
          onPress={() => props.onResolve(decision)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

/**
 * One aligned row: its change marker and spoken description, one cell inline or the old and new
 * cells side by side, its notes and, for a change, the accept and reject buttons. Memoized on the
 * row and plain values, so a step or a decision draws only the rows it changes.
 */
export const RedlineRow = /* @__PURE__ */ memo(function RedlineRow({
  row,
  rowId,
  rowRef,
  isSplit,
  isCurrent,
  decision,
  onResolve,
  onJump,
}: RedlineRowProps) {
  const strings = useText(commonStrings, redlineStrings);
  const labelId = `${rowId}-label`;
  const label = strings.redlineRow(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a row without a move has a change other than moved
    row.move ? (`moved-${row.move}` as const) : (row.change as Exclude<BlockChange, 'moved'>),
    nameBlockType(requireDefined(row.newBlock ?? row.oldBlock), strings),
  );
  return (
    <li
      ref={rowRef}
      id={rowId}
      tabIndex={-1}
      {...hooks.slot('row', {
        change: row.change,
        move: row.move,
        current: isCurrent,
        decision,
      })}
    >
      <RedlineMarker change={row.change} label={label} labelId={labelId} />
      {isSplit ? (
        <>
          <RedlineCell row={row} side="old" />
          <RedlineCell row={row} side="new" />
        </>
      ) : (
        <RedlineCell row={row} side="both" />
      )}
      <RedlineNotes row={row} onJump={onJump} />
      {onResolve ? (
        <RedlineActions
          decision={decision}
          labelId={labelId}
          onResolve={(next) => onResolve(row.key, next)}
        />
      ) : null}
    </li>
  );
});
