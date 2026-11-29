'use client';

import { useMemo, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { Key, Selection } from '../../core/props.js';
import { useKeySet } from '../../utils/use-key-set.js';
import {
  createFoldedTermsTest,
  normalizeMatchText,
  splitMatchTerms,
} from '../text-match/match-ranges.js';
import {
  addChosenKeys,
  canStepChosenKeys,
  dropChosenKeys,
  stepShownKeys,
  type TransferDrop,
} from './transfer-moves.js';
import type { TransferListItem, TransferListSide } from './transfer-pane.js';

interface TransferListOptions {
  items: readonly TransferListItem[];
  value: readonly Key[] | undefined;
  defaultValue: readonly Key[] | undefined;
  onChange: ((value: Key[]) => void) | undefined;
  disabledKeys: Iterable<Key> | undefined;
  isDisabled: boolean;
}

/** One side's rows, filter and selection, as its pane draws them. */
export interface TransferSide {
  /** Every item on the side. */
  all: readonly TransferListItem[];
  /** The items the side's filter shows. */
  shown: readonly TransferListItem[];
  /** The selected keys among the shown items. */
  selected: ReadonlySet<Key>;
  /** The shown keys that can move. */
  movable: ReadonlySet<Key>;
  filterText: string;
}

type PerSide<T> = Record<TransferListSide, T>;

const noKeys: ReadonlySet<Key> = new Set();

function buildSide(
  all: readonly TransferListItem[],
  {
    filterText,
    selection,
    blocked,
  }: { filterText: string; selection: ReadonlySet<Key>; blocked: ReadonlySet<Key> },
): TransferSide {
  const terms = splitMatchTerms(filterText, { ignoreAccents: true });
  const matches = createFoldedTermsTest(terms, { ignoreAccents: true });
  const shown =
    terms.length === 0
      ? all
      : all.filter((item) => matches(normalizeMatchText(item.label, { ignoreAccents: true })));
  const movable = new Set(shown.map((item) => item.id).filter((key) => !blocked.has(key)));
  const filtered = new Set([...selection].filter((key) => movable.has(key)));
  const selected = filtered.size === selection.size ? selection : filtered;
  return { all, shown, selected, movable, filterText };
}

/**
 * A transfer list's model: the chosen keys (controlled or held here), each side's rows, filter and
 * selection, and the moves between and within the sides.
 */
export function useTransferList(options: TransferListOptions) {
  const { items, disabledKeys, isDisabled } = options;
  const [chosen, setChosen] = useControllableState<readonly Key[]>(
    options.value,
    options.defaultValue ?? [],
    options.onChange && ((next) => options.onChange?.([...next])),
  );
  const [filters, setFilters] = useState<PerSide<string>>({ available: '', chosen: '' });
  const [selections, setSelections] = useState<PerSide<ReadonlySet<Key>>>({
    available: noKeys,
    chosen: noKeys,
  });
  // A stable set, so the sides' lists keep their rows across unrelated renders.
  const disabled = useKeySet(disabledKeys ?? []);
  const blocked = useMemo<ReadonlySet<Key>>(
    () => (isDisabled ? new Set(items.map((item) => item.id)) : disabled),
    [isDisabled, items, disabled],
  );
  const byId = new Map(items.map((item) => [item.id, item]));
  const held = new Set(chosen);
  const sides: PerSide<TransferSide> = {
    available: buildSide(
      items.filter((item) => !held.has(item.id)),
      { filterText: filters.available, selection: selections.available, blocked },
    ),
    chosen: buildSide(
      chosen.flatMap((key) => byId.get(key) ?? []),
      { filterText: filters.chosen, selection: selections.chosen, blocked },
    ),
  };
  const transfer = (from: TransferListSide, keys: ReadonlySet<Key>) => {
    const moved = new Set([...keys].filter((key) => !blocked.has(key)));
    if (moved.size === 0) return;
    const order = items.map((item) => item.id);
    setChosen(
      from === 'available'
        ? addChosenKeys(chosen, { added: moved, order })
        : chosen.filter((key) => !moved.has(key)),
    );
    setSelections(
      from === 'available'
        ? { available: noKeys, chosen: moved }
        : { available: moved, chosen: noKeys },
    );
  };
  // Up and down step among the rows the chosen side shows; rows its filter hides keep their places.
  const shownChosen = sides.chosen.shown.map((item) => item.id);
  const step = (direction: -1 | 1) => ({
    canStep: canStepChosenKeys(shownChosen, { selected: sides.chosen.selected, step: direction }),
    onStep: () =>
      setChosen(
        stepShownKeys(chosen, {
          shown: shownChosen,
          selected: sides.chosen.selected,
          step: direction,
        }),
      ),
  });
  return {
    sides,
    blocked,
    transfer,
    /** Moves the actioned row, or the whole selection when it holds the row. */
    act: (from: TransferListSide, key: Key) =>
      transfer(from, sides[from].selected.has(key) ? sides[from].selected : new Set([key])),
    select: (side: TransferListSide, keys: Selection) => {
      // Capture the items shown when Select All was pressed, before the filter or items change.
      const selected = keys === 'all' ? sides[side].movable : keys;
      setSelections((current) => ({ ...current, [side]: selected }));
    },
    filter: (side: TransferListSide, text: string) =>
      setFilters((current) => ({ ...current, [side]: text })),
    // Disabled rows never move, even when a drag that held them started before they were disabled.
    drop: (drop: TransferDrop) => {
      const keys = drop.keys.filter((key) => !blocked.has(key));
      if (keys.length > 0) setChosen(dropChosenKeys(chosen, { ...drop, keys }));
    },
    up: step(-1),
    down: step(1),
  };
}
