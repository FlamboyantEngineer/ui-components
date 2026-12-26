'use client';

import { type KeyboardEvent, useRef, useState } from 'react';
import type { Key, Selection } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, pickerStrings } from '../../core/strings/index.js';
import { Dialog } from '../../primitives/index.js';
import { FilterNotice, FilterStatus } from '../../utils/filter-status.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isElement } from '../../utils/is-element.js';
import { DEFAULT_DROPDOWN_OFFSET } from '../../utils/overlay-defaults.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { usePickerVirtualized } from '../field/field.js';
import { PopoverPanel } from '../popover/popover.js';
import { triggerWidthProperty } from '../portal/portal.js';
import { SearchField } from '../search-field/search-field.js';
import { Tree, type TreeItemData } from '../tree/tree.js';
import { selectFieldHooks as hooks } from './select-field-hooks.js';
import type { SelectTreeFieldProps } from './select-tree-field.js';
import { createBranchCheck, useBranchPress } from './tree-branch-press.js';
import { collectAncestorKeys, type TreeIndex } from './tree-index.js';

interface TreeSelectPopoverProps<T extends TreeItemData> extends Pick<
  SelectTreeFieldProps<T, 'single' | 'multiple'>,
  'items' | 'getTextValue' | 'hasChildItems' | 'onLoadChildren' | 'popoverProps' | 'virtualized'
> {
  /** The field's label, which names the dialog, the search and the tree. */
  label: string;
  getChildren: (item: T) => readonly T[] | undefined;
  isMultiple: boolean;
  /** The chosen keys. */
  keys: readonly Key[];
  index: TreeIndex<T>;
  /** Choosing cascades through the hierarchy. */
  cascade: boolean;
  /** Branches can be chosen, with a press on an open branch; otherwise only leaves are. */
  selectableBranches: boolean;
  /** Called with the keys chosen now. */
  onChoose: (keys: Iterable<Key>) => void;
  /** Closes the popover. */
  onClose: () => void;
}

interface TreeChoosingOptions {
  index: TreeIndex<TreeItemData>;
  keys: readonly Key[];
  isMultiple: boolean;
  selectableBranches: boolean;
  isBranch: (key: Key) => boolean;
  onChoose: (keys: Iterable<Key>) => void;
}

/**
 * How the tree's presses and selection changes become choices. A single choice's rows toggle once
 * one is chosen, so pressing the chosen row empties the selection: that keeps the value, and still
 * closes the popover. A press on a branch row opens or closes it instead (UIC-SELECT-FIELD-9.6).
 * Without `selectableBranches`, a branch's checkbox chooses its leaves, never the branch itself.
 */
function useTreeChoosing(options: TreeChoosingOptions) {
  const { index, keys, isMultiple, selectableBranches, isBranch, onChoose } = options;
  const branchPress = useBranchPress({ selectableBranches, isMultiple });
  const choose = (selection: Selection) => {
    if (branchPress.claim()) return;
    const all = selection === 'all' ? [...index.keys()] : [...selection];
    const chosen = selectableBranches ? all : all.filter((key) => !isBranch(key));
    if (isMultiple) onChoose(chosen);
    else onChoose(chosen.length > 0 ? chosen.slice(-1) : keys);
  };
  const act = (key: Key) => {
    if (!branchPress.claim()) onChoose([key]);
  };
  const onItemKeyDown = (item: TreeItemData, event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' || isComposingKey(event.nativeEvent)) return false;
    if (branchPress.claim()) return true;
    if (isMultiple) return false;
    onChoose([item.id]);
    return true;
  };
  return { branchPress, choose, act, onItemKeyDown };
}

/** Focuses the tree's first row, scrolling back to it: a virtualized tree draws only the rows in view. */
function focusFirstRow(tree: HTMLElement | null) {
  if (!tree) return;
  if (tree.scrollTop > 0) {
    tree.scrollTop = 0;
    // The virtualizer draws from its scroll event, which a browser sends only after this task.
    tree.dispatchEvent(new (getOwnerWindow(tree).Event)('scroll'));
  }
  tree.querySelector<HTMLElement>('[role="row"]')?.focus();
}

/**
 * Captured, since a search field with a key handler of its own would keep Escape from closing the
 * popover: Down from the search field moves to the tree's first row, and Escape closes the popover
 * at once, neither clearing the search's text first nor a multiple choice in the tree. A key an
 * input method composition owns (a Down through its candidates, an Escape that drops them) is left
 * to it, and so is a key of an overlay opened from the tree, such as a row's menu.
 */
function handleDialogKey(
  event: KeyboardEvent<HTMLElement>,
  tree: HTMLElement | null,
  onClose: () => void,
) {
  const { target } = event;
  if (isComposingKey(event.nativeEvent) || !isElement(target)) return;
  if (!event.currentTarget.contains(target)) return;
  const isInSearch = target.closest(`.${hooks.slotClass('search')}`) !== null;
  if (event.key === 'ArrowDown' && isInSearch) {
    event.preventDefault();
    focusFirstRow(tree);
  } else if (event.key === 'Escape' && !event.defaultPrevented) {
    event.preventDefault();
    event.stopPropagation();
    onClose();
  }
}

interface TreeSelectSearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/** The search that filters the tree, usable in a read-only container since it sets no value. */
function TreeSelectSearch({ label, value, onChange }: TreeSelectSearchProps) {
  const strings = useText(commonStrings, pickerStrings);
  return (
    <SearchField
      {...hooks.slot('search')}
      label={strings.filterLabel(label)}
      isReadOnly={false}
      placeholder={strings.filterLabel(label)}
      size="sm"
      value={value}
      onChange={onChange}
      autoFocus
    />
  );
}

/**
 * The dialog in a tree select field's popover: a search that filters the tree, keeping the matches'
 * ancestors as context, and the tree itself, opened at the chosen nodes. Down moves from the search
 * to the tree's first row.
 */
function TreeSelectDialog<T extends TreeItemData>({
  label,
  items,
  getTextValue,
  getChildren,
  hasChildItems,
  onLoadChildren,
  virtualized,
  isMultiple,
  keys,
  index,
  cascade,
  selectableBranches,
  onChoose,
  onClose,
}: TreeSelectPopoverProps<T>) {
  const strings = useText(commonStrings, pickerStrings);
  const [filterText, setFilterText] = useState('');
  const treeRef = useRef<HTMLDivElement>(null);
  const isVirtualized = usePickerVirtualized(virtualized, { count: index.size });
  const [expanded] = useState(() => collectAncestorKeys(index, keys));
  const { branchPress, choose, act, onItemKeyDown } = useTreeChoosing({
    index,
    keys,
    isMultiple,
    selectableBranches,
    isBranch: createBranchCheck(index, getChildren, hasChildItems),
    onChoose,
  });
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    branchPress.onKeyDownCapture(event);
    handleDialogKey(event, treeRef.current, onClose);
  };
  return (
    <Dialog
      {...hooks.slot('dialog')}
      aria-label={label}
      render={(props) => (
        <section
          {...props}
          onKeyDownCapture={onKeyDownCapture}
          onPointerDownCapture={branchPress.onPointerDownCapture}
          onClickCapture={branchPress.onClickCapture}
        />
      )}
    >
      <FilterStatus>
        <TreeSelectSearch label={label} value={filterText} onChange={setFilterText} />
        <Tree
          ref={treeRef}
          className={hooks.slotClass('tree')}
          aria-label={label}
          variant="picker"
          items={items}
          getTextValue={getTextValue}
          getChildren={getChildren}
          hasChildItems={hasChildItems}
          onLoadChildren={onLoadChildren}
          selectionMode={isMultiple ? 'multiple' : 'single'}
          selectedKeys={keys}
          onSelectionChange={choose}
          onAction={isMultiple ? undefined : act}
          onItemKeyDown={onItemKeyDown}
          checkboxSelection={isMultiple}
          selectionPropagation={cascade}
          defaultExpandedKeys={expanded}
          filterText={filterText}
          virtualized={isVirtualized}
          emptyState={
            filterText.trim() ? <FilterNotice>{strings.noResults}</FilterNotice> : strings.noItems
          }
        />
      </FilterStatus>
    </Dialog>
  );
}

/**
 * The popover a tree select field opens. Its dialog mounts each time it opens, so the search starts
 * empty and the tree opens at the chosen nodes every time.
 */
export function TreeSelectPopover<T extends TreeItemData>(props: TreeSelectPopoverProps<T>) {
  const { id, ...popoverProps } = props.popoverProps ?? {};
  return (
    <PopoverPanel
      {...popoverProps}
      {...hooks.slot('popover', { mode: 'tree', layer: 'dropdown' }, popoverProps.className)}
      render={id === undefined ? undefined : (panel) => <div {...panel} id={id} />}
      placement="bottom start"
      offset={DEFAULT_DROPDOWN_OFFSET}
      style={triggerWidthProperty}
    >
      <TreeSelectDialog {...props} />
    </PopoverPanel>
  );
}
