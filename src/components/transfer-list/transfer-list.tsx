'use client';

import { useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import {
  ChevronDoubleLeftGlyph,
  ChevronDoubleRightGlyph,
  ChevronLeftGlyph,
  ChevronRightGlyph,
} from '../../core/glyphs.js';
import type { BaseProps, Key, RefProps, Selection } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { pickerStrings } from '../../core/strings/index.js';
import { shouldVirtualize } from '../../utils/automatic-virtualization.js';
import { useLatest } from '../../utils/use-latest.js';
import { useAnnounce } from '../announcer/announcer.js';
import { Button } from '../button/button.js';
import { useScopedLock } from '../field/field.js';
import { transferListHooks as hooks } from './transfer-list-hooks.js';
import type { TransferDrop } from './transfer-moves.js';
import {
  type TransferListItem,
  type TransferListSide,
  TransferPane,
  type TransferStepDirection,
} from './transfer-pane.js';
import { type TransferSide, useTransferList } from './use-transfer-list.js';

export type { TransferListItem, TransferListSide } from './transfer-pane.js';

export interface TransferListProps extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /** Every item, in the order the available side lists them. */
  items: readonly TransferListItem[];
  /** The chosen item ids, in the chosen side's order, controlled. */
  value?: readonly Key[] | undefined;
  /** The chosen item ids at first, uncontrolled. */
  defaultValue?: readonly Key[] | undefined;
  /** Called with the chosen item ids after each move or reorder. */
  onChange?: ((value: Key[]) => void) | undefined;
  /** The available side's title. Defaults to the provider's `availableItems`. */
  availableLabel?: string | undefined;
  /** The chosen side's title. Defaults to the provider's `chosenItems`. */
  chosenLabel?: string | undefined;
  /** Items that cannot be selected or moved. */
  disabledKeys?: Iterable<Key> | undefined;
  /** Lets the reader reorder the chosen side by drag and drop and with move up and down buttons. */
  allowsReordering?: boolean | undefined;
  /** Locks every row, filter and button. */
  isDisabled?: boolean | undefined;
  /**
   * Shows both sides, which can be read and filtered, without moves or reordering. Defaults to the read-only panel,
   * fieldset or form around it; `false` keeps it usable there.
   */
  isReadOnly?: boolean | undefined;
  /**
   * Renders only each side's rows in view. Unset, a side of more than 100 shown items virtualizes
   * by itself; `false` draws every row.
   */
  virtualized?: boolean | undefined;
  /** Row height in pixels for virtualized sides. Defaults to the list view's 48. */
  rowHeight?: number | undefined;
}

interface MoveButtonsProps {
  from: TransferListSide;
  side: TransferSide;
  /** The title of the side the items move to. */
  toLabel: string;
  onTransfer: (from: TransferListSide, keys: ReadonlySet<Key>) => void;
  /** Whether the whole list takes no edit; else a button its own press disables keeps focus. */
  isLocked: boolean;
}

/** The two buttons that move one side's selected items, or all it shows, to the other side. */
function MoveButtons({ from, side, toLabel, onTransfer, isLocked }: MoveButtonsProps) {
  const strings = useText(pickerStrings);
  const isForward = from === 'available';
  return (
    <>
      <Button
        {...hooks.slot('move', { scope: 'selected', target: isForward ? 'chosen' : 'available' })}
        icon={isForward ? ChevronRightGlyph : ChevronLeftGlyph}
        label={strings.moveSelectedTo(toLabel)}
        tooltip={strings.moveSelectedTo(toLabel)}
        size="sm"
        variant="secondary"
        isDisabled={side.selected.size === 0}
        focusableWhenDisabled={!isLocked}
        onPress={() => onTransfer(from, side.selected)}
      />
      <Button
        {...hooks.slot('move', { scope: 'all', target: isForward ? 'chosen' : 'available' })}
        icon={isForward ? ChevronDoubleRightGlyph : ChevronDoubleLeftGlyph}
        label={strings.moveAllTo(toLabel)}
        tooltip={strings.moveAllTo(toLabel)}
        size="sm"
        variant="secondary"
        isDisabled={side.movable.size === 0}
        focusableWhenDisabled={!isLocked}
        onPress={() => onTransfer(from, side.movable)}
      />
    </>
  );
}

type TransferModel = ReturnType<typeof useTransferList>;

/**
 * Each side's handlers, the same functions on every render, reading the latest model when called,
 * so a side whose rows, filter and selection are unchanged renders nothing.
 */
function useSideHandlers(model: TransferModel) {
  const latest = useLatest(model);
  return useMemo(() => {
    const handlers = (side: TransferListSide) => ({
      onSelectionChange: (keys: Selection) => latest.current.select(side, keys),
      onAction: (key: Key) => latest.current.act(side, key),
      onFilterTextChange: (text: string) => latest.current.filter(side, text),
    });
    return {
      available: handlers('available'),
      chosen: handlers('chosen'),
      onReorder: (drop: TransferDrop) => latest.current.drop(drop),
      onStep: (direction: TransferStepDirection) => latest.current[direction].onStep(),
    };
  }, [latest]);
}

type TransferListOptions = Omit<Parameters<typeof useTransferList>[0], 'onTransferred'>;

/**
 * The transfer list's model and side titles, announcing each move across: focus stays on the
 * button or row that moved the items, so the result is read out (UIC-TRANSFER-LIST-2.7).
 */
function useAnnouncedTransferList(
  options: TransferListOptions,
  given: Record<TransferListSide, string | undefined>,
) {
  const strings = useText(pickerStrings);
  const announce = useAnnounce();
  const labels: Record<TransferListSide, string> = {
    available: given.available ?? strings.availableItems,
    chosen: given.chosen ?? strings.chosenItems,
  };
  const model = useTransferList({
    ...options,
    onTransferred: (count, from) =>
      announce(strings.itemsMovedTo(count, labels[from === 'available' ? 'chosen' : 'available'])),
  });
  return { model, labels };
}

/** Whether either side virtualizes, as each side's list decides it. */
function isVirtualized(
  sides: Record<TransferListSide, { shown: readonly unknown[] }>,
  virtualized: boolean | undefined,
): boolean {
  return (
    shouldVirtualize(sides.available.shown.length, virtualized) ||
    shouldVirtualize(sides.chosen.shown.length, virtualized)
  );
}

/**
 * Chooses a subset of items, in order, between two lists: the available items and the chosen ones.
 * Each side filters its rows, counts them and selects several (Shift and Ctrl or Cmd); buttons move
 * the selection or every shown item across, a double click or Enter moves a row, and with
 * `allowsReordering` the chosen side reorders by drag and drop and with move up and down buttons.
 */
export function TransferList({
  items,
  value,
  defaultValue,
  onChange,
  availableLabel,
  chosenLabel,
  disabledKeys,
  allowsReordering = false,
  isDisabled: ownDisabled,
  isReadOnly: ownReadOnly,
  virtualized,
  rowHeight,
  className,
  id,
  ...rest
}: TransferListProps) {
  const lock = useScopedLock({ isDisabled: ownDisabled, isReadOnly: ownReadOnly });
  const { isDisabled, isReadOnly, isLocked } = lock;
  const { model, labels } = useAnnouncedTransferList(
    { items, value, defaultValue, onChange, disabledKeys, isDisabled, isReadOnly },
    { available: availableLabel, chosen: chosenLabel },
  );
  const { sides } = model;
  const handlers = useSideHandlers(model);
  const moves = { onTransfer: model.transfer, isLocked };
  const pane = (side: TransferListSide) => ({
    side,
    label: labels[side],
    total: sides[side].all.length,
    items: sides[side].shown,
    selected: sides[side].selected,
    filterText: sides[side].filterText,
    disabledKeys: model.disabled,
    isDisabled,
    isReadOnly,
    // Unset lets the list decide by itself and measure its rows, as a list of its own would.
    virtualized,
    rowHeight,
    ...handlers[side],
  });
  return (
    <div
      {...rest}
      {...hooks.root({
        className,
        props: rest,
        data: {
          reordering: allowsReordering,
          ...lock.data,
          virtualized: isVirtualized(sides, virtualized),
        },
      })}
      id={id}
      role="group"
    >
      <TransferPane {...pane('available')} />
      <div {...hooks.slot('actions')}>
        <MoveButtons from="available" side={sides.available} toLabel={labels.chosen} {...moves} />
        <MoveButtons from="chosen" side={sides.chosen} toLabel={labels.available} {...moves} />
      </div>
      <TransferPane
        {...pane('chosen')}
        onReorder={allowsReordering && !isLocked ? handlers.onReorder : undefined}
        // The reorder buttons take booleans and a stable handler, so the pane's memo holds.
        canStepUp={model.up.canStep}
        canStepDown={model.down.canStep}
        onStep={allowsReordering ? handlers.onStep : undefined}
      />
    </div>
  );
}
