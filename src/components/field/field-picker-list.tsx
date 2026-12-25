'use client';

// The popup list that `Combobox` and `SelectField` share: its listbox and its items.

import { type JSX, memo, type ReactNode } from 'react';
import type { ComponentHooks, HookProps } from '../../core/hooks.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import {
  Collection,
  Header,
  ListBox,
  ListBoxLoadMoreItem,
  ListBoxSection,
} from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { ListVirtualizer } from '../../utils/list-virtualizer.js';
import { useHighlightKeptInView } from '../../utils/use-highlight-kept-in-view.js';
import {
  isPickerSection,
  pickerListLayout,
  type PickerOption,
  type PickerSection,
} from './field-picker-items.js';

/** A section whose options are the picker's own kind of option. */
interface SectionOf<T extends PickerOption> extends PickerSection {
  options: readonly T[];
}

interface PickerItemsProps<T extends PickerOption> {
  /** The options and sections, in display order. */
  items: Iterable<T | SectionOf<T>>;
  /** The owning picker's hooks, which name the sections' slots. */
  hooks: ComponentHooks<'section' | 'section-header'>;
  /** The collection key of a section. */
  toSectionKey: (id: Key) => Key;
  /** Draws an option's row, which carries the option's collection key as its `id`. */
  renderRow: (option: T) => JSX.Element;
  /** All that `renderRow` draws a row from beside its option: a row is drawn again when it changes. */
  dependencies: readonly unknown[];
}

function isSection<T extends PickerOption>(item: T | SectionOf<T>): item is SectionOf<T> {
  return isPickerSection(item);
}

/** Whether two renders of the list draw the same rows: the same items drawn from the same values. */
function isSameList<T extends PickerOption>(
  before: PickerItemsProps<T>,
  after: PickerItemsProps<T>,
): boolean {
  return (
    before.items === after.items &&
    before.dependencies.every((value, at) => Object.is(value, after.dependencies[at]))
  );
}

function PickerItemRows<T extends PickerOption>({
  items,
  hooks,
  toSectionKey,
  renderRow,
  dependencies,
}: PickerItemsProps<T>) {
  return (
    <Collection items={items} dependencies={dependencies}>
      {(item) =>
        isSection(item) ? (
          <ListBoxSection id={toSectionKey(item.id)} {...hooks.slot('section')}>
            {isEmptyNode(item.label) ? null : (
              <Header {...hooks.slot('section-header')}>{item.label}</Header>
            )}
            <Collection items={item.options} dependencies={dependencies}>
              {renderRow}
            </Collection>
          </ListBoxSection>
        ) : (
          renderRow(item)
        )
      }
    </Collection>
  );
}

/**
 * Draws a picker's items in a React Aria `Collection`, which keeps each item's row while the item
 * and the `dependencies` stay the same, so filtering a long list does not draw every row again: an
 * option row, or a section (React Aria `ListBoxSection`) led by its heading, when it has one, and
 * holding its options. The whole list is skipped while its items and `dependencies` stay the same,
 * so a long closed list costs nothing when the field renders again.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `memo` calls the component with the props it gets, and only its type loses the type parameter.
export const PickerItems = /* @__PURE__ */ memo(
  PickerItemRows,
  isSameList,
) as typeof PickerItemRows;

type PickerListBoxProps = HookProps & {
  /** The owning picker's hooks, which name the slots inside the listbox. */
  hooks: ComponentHooks<'empty' | 'load-more'>;
  /** Renders only the options in view. */
  isVirtualized: boolean;
  /** Selects an option as the press on it ends, instead of as it starts. */
  shouldSelectOnPressUp?: boolean | undefined;
  /** The content of the list while it holds no option; without it the list stays empty. */
  renderEmpty: (() => ReactNode) | undefined;
  /** The row at the end that loads the next page as it scrolls into view; `null` for none. */
  loadMore: { isLoading?: boolean | undefined; onLoadMore: () => void } | null;
  /** The list's `PickerItems`, and any row after them. */
  children: ReactNode;
};

/**
 * A picker's listbox: its rows, then the loading row, or the empty content, virtualized on request
 * and keeping the highlighted option in view. The caller passes the listbox's own hooks.
 */
export function PickerListBox({
  hooks,
  isVirtualized,
  renderEmpty,
  loadMore,
  children,
  ...listBox
}: PickerListBoxProps) {
  const strings = useText(commonStrings);
  const ref = useHighlightKeptInView(isVirtualized);
  const list = (
    <ListBox
      {...listBox}
      ref={ref}
      renderEmptyState={
        renderEmpty ? () => <span {...hooks.slot('empty')}>{renderEmpty()}</span> : undefined
      }
    >
      {children}
      {loadMore ? (
        <ListBoxLoadMoreItem
          className={hooks.slotClass('load-more')}
          isLoading={loadMore.isLoading}
          onLoadMore={loadMore.onLoadMore}
        >
          {strings.loading}
        </ListBoxLoadMoreItem>
      ) : null}
    </ListBox>
  );
  if (!isVirtualized) return list;
  return <ListVirtualizer layoutOptions={pickerListLayout}>{list}</ListVirtualizer>;
}
