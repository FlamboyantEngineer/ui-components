'use client';

import { memo, useId, useMemo } from 'react';
import { ArrowDownGlyph, ArrowUpGlyph } from '../../core/glyphs.js';
import type { Key, Selection } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, pickerStrings } from '../../core/strings/index.js';
import { FilterNotice, FilterStatus } from '../../utils/filter-status.js';
import { Button } from '../button/button.js';
import type { IconSource } from '../icon/icon.js';
import { ListView, ListViewItem } from '../list-row/list-row.js';
import { SearchField } from '../search-field/search-field.js';
import { transferListHooks as hooks } from './transfer-list-hooks.js';
import type { TransferDrop } from './transfer-moves.js';

/** An item a transfer list moves between its sides. */
export interface TransferListItem {
  /** Unique among the items. */
  id: Key;
  /** The row's title, its accessible name and the text a side's filter matches. */
  label: string;
  /** Secondary text below the title. */
  description?: string | undefined;
  /** An imported icon component or rendered element before the title. */
  icon?: IconSource | undefined;
}

/** Which side of a transfer list: the items not chosen, or the chosen ones. */
export type TransferListSide = 'available' | 'chosen';

/** Which way the chosen side's reorder buttons move its selection. */
export type TransferStepDirection = 'up' | 'down';

interface TransferPaneProps {
  side: TransferListSide;
  label: string;
  /** Every item on this side, before filtering. */
  total: number;
  /** The items this side shows through its filter. */
  items: readonly TransferListItem[];
  selected: ReadonlySet<Key>;
  onSelectionChange: (keys: Selection) => void;
  /** Moves the actioned row, or the selection holding it, to the other side. */
  onAction: (key: Key) => void;
  filterText: string;
  onFilterTextChange: (text: string) => void;
  disabledKeys: ReadonlySet<Key>;
  isDisabled: boolean;
  /** The rows can be read and filtered, not picked or moved. */
  isReadOnly: boolean;
  virtualized: boolean | undefined;
  rowHeight?: number | undefined;
  /** Reorders the side's rows by drag and drop, when set. */
  onReorder?: ((drop: TransferDrop) => void) | undefined;
  /** Moves the side's selection up or down, and draws the reorder buttons, when set. */
  onStep?: ((direction: TransferStepDirection) => void) | undefined;
  canStepUp?: boolean | undefined;
  canStepDown?: boolean | undefined;
}

/** The chosen side's move up and move down buttons. */
function ReorderButtons({
  isDisabled,
  canStep,
  onStep,
}: {
  isDisabled: boolean;
  canStep: Record<TransferStepDirection, boolean>;
  onStep: (direction: TransferStepDirection) => void;
}) {
  const strings = useText(commonStrings, pickerStrings);
  return (
    <div {...hooks.slot('reorder')}>
      {(['up', 'down'] as const).map((direction) => (
        <Button
          key={direction}
          icon={direction === 'up' ? ArrowUpGlyph : ArrowDownGlyph}
          label={strings.moveItem(direction)}
          tooltip={strings.moveItem(direction)}
          size="sm"
          variant="ghost"
          isDisabled={isDisabled || !canStep[direction]}
          focusableWhenDisabled={!isDisabled}
          onPress={() => onStep(direction)}
        />
      ))}
    </div>
  );
}

/** What a side without rows shows: that it holds nothing, or that its filter left nothing. */
function PaneNotice({ isFiltered }: { isFiltered: boolean }) {
  const strings = useText(commonStrings, pickerStrings);
  return (
    <span {...hooks.slot('empty')}>
      {isFiltered ? <FilterNotice>{strings.noResults}</FilterNotice> : strings.noItems}
    </span>
  );
}

/** One row of a side, the same function on every render so the list keeps its rows. */
function renderItem(item: TransferListItem) {
  return (
    <ListViewItem
      id={item.id}
      title={item.label}
      meta={item.description}
      icon={item.icon}
      textValue={item.label}
    />
  );
}

/**
 * One side of a transfer list: its title and counts, its filter and its rows on a `ListView`, where
 * a press selects, Shift and Ctrl or Cmd extend the selection, and a double click or Enter moves.
 * Memoized: a change to the other side renders nothing here.
 */
export const TransferPane = memo(function TransferPane({
  side,
  label,
  total,
  items,
  selected,
  onSelectionChange,
  onAction,
  filterText,
  onFilterTextChange,
  disabledKeys,
  isDisabled,
  isReadOnly,
  virtualized,
  rowHeight,
  onReorder,
  onStep,
  canStepUp = false,
  canStepDown = false,
}: TransferPaneProps) {
  const strings = useText(commonStrings, pickerStrings);
  const titleId = useId();
  const countId = useId();
  const count =
    selected.size > 0 ? strings.itemsAndSelected(total, selected.size) : strings.itemCount(total);
  const isFiltered = filterText.trim() !== '';
  const emptyState = useMemo(() => <PaneNotice isFiltered={isFiltered} />, [isFiltered]);
  const reorder = useMemo(() => (onReorder ? { onMove: onReorder } : undefined), [onReorder]);
  return (
    <div {...hooks.slot('pane', { side })}>
      <div {...hooks.slot('header')}>
        <span {...hooks.slot('title')} id={titleId}>
          {label}
        </span>
        <span {...hooks.slot('count')} id={countId}>
          {count}
        </span>
      </div>
      {onStep ? (
        <ReorderButtons
          isDisabled={isDisabled || isReadOnly}
          canStep={{ up: canStepUp, down: canStepDown }}
          onStep={onStep}
        />
      ) : null}
      <FilterStatus>
        <SearchField
          className={hooks.slotClass('search')}
          label={strings.filterLabel(label)}
          placeholder={strings.filterLabel(label)}
          size="sm"
          value={filterText}
          onChange={onFilterTextChange}
          // The filter is no value of a form around the list: Enter must not submit that form.
          onSubmit={() => {}}
          isReadOnly={false}
          isDisabled={isDisabled}
        />
        <ListView
          className={hooks.slotClass('list')}
          aria-labelledby={titleId}
          aria-describedby={countId}
          items={items}
          selectionMode={isReadOnly ? 'none' : 'multiple'}
          selectionBehavior="replace"
          selectedKeys={selected}
          onSelectionChange={onSelectionChange}
          disabledKeys={disabledKeys}
          onAction={isReadOnly ? undefined : onAction}
          virtualized={virtualized}
          rowHeight={rowHeight}
          reorder={reorder}
          emptyState={emptyState}
        >
          {renderItem}
        </ListView>
      </FilterStatus>
    </div>
  );
});
