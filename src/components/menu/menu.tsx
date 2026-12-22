'use client';

import {
  cloneElement,
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { useDataSlotHooks } from '../../core/data-slot-names.js';
import type { AriaLabellingProps, SelectionProps } from '../../core/events.js';
import type { BaseProps, Key, LoadingState, RefProps, Selection } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import {
  Autocomplete,
  AutocompleteStateContext,
  Input,
  ListLayout,
  Menu as AriaMenu,
  MenuContext,
  MenuLoadMoreItem,
  RootMenuTriggerStateContext,
  SearchField,
  SubmenuTrigger as AriaSubmenuTrigger,
  useFilter,
  useSlottedContext,
  Virtualizer,
} from '../../primitives/index.js';
import { toCollectionSelectionProps } from '../../utils/collection-selection.js';
import { isFocused } from '../../utils/composed-focus.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { leaveComposingSearchKeys } from '../../utils/is-composing-key.js';
import { isElement } from '../../utils/is-element.js';
import { useItemSnapshot } from '../../utils/memoize-collection.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import { type MenuSize, MenuSizeContext } from './menu-context.js';
import { renderMenuChildren } from './menu-entries.js';
import { menuHooks as hooks } from './menu-hooks.js';
import type { MenuItemProps, MenuItemRenderState, MenuSectionProps } from './menu-item.js';

export { MenuTrigger, type MenuTriggerProps } from './menu-trigger.js';

/** One action described as data. With `items` it opens a submenu of those entries. */
export interface MenuItemEntry extends Omit<MenuItemProps, 'id' | 'children' | 'textValue'> {
  type?: 'item' | undefined;
  id: Key;
  /** The visible label, also used for type-to-select. */
  label: string;
  items?: readonly MenuEntry[] | undefined;
  /** Custom content, drawn instead of the default layout. */
  renderContent?: ((state: MenuItemRenderState) => ReactNode) | undefined;
}

/** A group of entries with an optional title and its own selection. */
export interface MenuSectionEntry extends Omit<MenuSectionProps, 'id' | 'children'> {
  type: 'section';
  id: Key;
  items: readonly MenuEntry[];
}

/** A rule between entries. */
export interface MenuSeparatorEntry {
  type: 'separator';
  id: Key;
}

export type MenuEntry = MenuItemEntry | MenuSectionEntry | MenuSeparatorEntry;

export interface MenuProps
  extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps, SelectionProps {
  /** Entries as data, used when there are no `children`. */
  items?: readonly MenuEntry[] | undefined;
  /** `MenuItem`, `MenuSection`, `MenuSeparator` and `SubmenuTrigger` elements. */
  children?: ReactNode;
  /** Called with the `id` of the item activated. A submenu without its own reports here. */
  onAction?: ((key: Key) => void) | undefined;
  /** Whether activating an item closes the menu. Defaults to true, except in multiple selection. */
  shouldCloseOnSelect?: boolean | undefined;
  /** Shown while the menu has no items. */
  emptyState?: ReactNode;
  /** Row density. Submenus inherit it. Defaults to `md`. */
  size?: MenuSize | undefined;
  /**
   * Where focus goes as the menu shows: the menu itself (`true`), or its `first` or `last` item. A
   * trigger's menu otherwise follows how it opened (UIC-MENU-4.1).
   */
  autoFocus?: boolean | 'first' | 'last' | undefined;
  /** Leads the menu with a search field that narrows the items while focus stays in it. */
  isFilterable?: boolean | undefined;
  /** Marks the text typed in the enclosing search field (its own, or a command palette's) in the labels. */
  highlightMatches?: boolean | undefined;
  /** Renders only the rows in view of the scroll container, for long menus. */
  virtualized?: boolean | undefined;
  /** The height of every row of a virtualized menu, in pixels. Defaults to 24, 28 or 32 by `size`. */
  rowHeight?: number | undefined;
  /** Called when the end of the menu scrolls into view while nothing loads (`loadingState`). */
  onLoadMore?: (() => void) | undefined;
  /**
   * What is loading: `loadingMore` ends the menu with a loading row, `loading` shows the loading row
   * alone while the items are fetched.
   */
  loadingState?: LoadingState | undefined;
}

/** A trigger and the `MenuPopover` it opens. */
/** A `MenuItem` and the submenu it opens. */
export interface SubmenuTriggerProps {
  /** The `MenuItem` that opens the submenu, then the submenu's `MenuPopover`. */
  children: ReactElement[];
}

const MenuActionContext = createContext<MenuProps['onAction']>(undefined);

const noItems: readonly MenuEntry[] = [];

const defaultRowHeights: Record<MenuSize, number> = { sm: 24, md: 28, lg: 32 };

/** The loading sentinel: React Aria calls `onLoadMore` as it scrolls into view and shows the row while loading. */
function MenuLoader({ onLoadMore, loadingState }: Pick<MenuProps, 'onLoadMore' | 'loadingState'>) {
  const strings = useText(commonStrings);
  return (
    <MenuLoadMoreItem
      className={hooks.slotClass('load-more')}
      onLoadMore={onLoadMore}
      isLoading={loadingState !== undefined}
    >
      <Spinner size="sm" className={hooks.slotClass('load-more-spinner')} /> {strings.loading}
    </MenuLoadMoreItem>
  );
}

/**
 * The search field of a filterable menu over the menu (React Aria `Autocomplete`): the arrow keys
 * move through the items while focus stays in the field, which a menu opened from a trigger focuses.
 */
function MenuFilter({
  isOpenedByTrigger,
  children,
}: {
  isOpenedByTrigger: boolean;
  children: ReactNode;
}) {
  const strings = useText(commonStrings);
  const { contains } = useFilter({ sensitivity: 'base' });
  return (
    <Autocomplete filter={contains}>
      <SearchField
        className={hooks.slotClass('search')}
        aria-label={strings.search}
        autoFocus={isOpenedByTrigger}
      >
        <Input
          className={hooks.slotClass('search-input')}
          placeholder={strings.search}
          onKeyDownCapture={leaveComposingSearchKeys}
        />
      </SearchField>
      {children}
    </Autocomplete>
  );
}

/**
 * Hands the text typed in the enclosing React Aria `Autocomplete` to the `TextMatch` labels below,
 * while `isOn`. It wraps every menu, so turning highlighting on or off keeps the menu mounted.
 */
function AutocompleteMatches({ isOn, children }: { isOn: boolean; children: ReactNode }) {
  const query = useContext(AutocompleteStateContext)?.inputValue;
  return (
    <TextMatchProvider query={query} ignoreAccents isInherited={!isOn}>
      {children}
    </TextMatchProvider>
  );
}

/**
 * The selection a menu without `selectedKeys` holds itself, above the React Aria menu, so turning
 * filtering or virtualization on or off, which mounts the list again, keeps it. A menu in a popover
 * holds it above the popover the same way, so closing and reopening the menu keeps it.
 */
export function useMenuSelection({
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
}: Pick<MenuProps, 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange'>) {
  // Never undefined, so the React Aria menu stays controlled from its first selection on.
  const [own, setOwn] = useState<MenuProps['defaultSelectedKeys']>(
    () => defaultSelectedKeys ?? new Set(),
  );
  const isControlled = selectedKeys !== undefined;
  return {
    selectedKeys: isControlled ? selectedKeys : own,
    onSelectionChange: (keys: Selection) => {
      if (!isControlled) setOwn(keys);
      onSelectionChange?.(keys);
    },
  };
}

/** While loading, the loading row stands alone; a filtered menu with no match says so. */
function useEmptyState({ emptyState, loadingState, isFilterable }: MenuProps) {
  const strings = useText(commonStrings);
  if (loadingState !== undefined) return undefined;
  if (emptyState !== undefined) return () => emptyState;
  if (!isFilterable) return undefined;
  return () => <span {...hooks.slot('empty')}>{strings.noResults}</span>;
}

/** Renders only the rows in view (React Aria `Virtualizer` with a list layout). */
function MenuVirtualizer({
  rowHeight,
  children,
}: {
  rowHeight: number | undefined;
  children: ReactElement;
}) {
  const size = useContext(MenuSizeContext);
  const height = rowHeight ?? defaultRowHeights[size];
  return (
    <Virtualizer layout={ListLayout} layoutOptions={{ rowHeight: height, loaderHeight: height }}>
      {children}
    </Virtualizer>
  );
}

/**
 * React Aria follows the next or previous surviving entry when a focused item leaves. If none
 * survived, focus falls back to the menu. Try the new entries once that move has settled.
 */
function useMenuEntryFocus() {
  const close = useLatest(useContext(RootMenuTriggerStateContext)?.close);
  return useCallback(
    (menu: HTMLDivElement | null) => {
      if (!menu) return undefined;
      let previous: Element | null = null;
      const onFocus = (event: FocusEvent) => {
        const lost = previous;
        previous = isElement(event.target) ? event.target : null;
        if (previous !== menu || !lost || menu.contains(lost)) return;
        queueMicrotask(() => {
          if (!isFocused(menu)) return;
          const first = menu.querySelector<HTMLElement>(
            '[role^="menuitem"]:not([aria-disabled="true"])',
          );
          if (first) first.focus();
          else close.current?.();
        });
      };
      menu.addEventListener('focusin', onFocus);
      return () => menu.removeEventListener('focusin', onFocus);
    },
    [close],
  );
}

/**
 * A list of actions or options (React Aria `Menu`), standalone or in a `MenuPopover`. A submenu's
 * `Menu` without its own `onAction` reports to the menu that opens it. It can lead with a search
 * field that filters its items, mark the typed text in their labels, render only the rows in view,
 * and end with a sentinel that loads more of them.
 */
export function Menu(props: MenuProps) {
  const namedHooks = useDataSlotHooks(hooks);
  const {
    items: suppliedItems,
    children,
    size,
    className,
    onAction,
    selectedKeys,
    defaultSelectedKeys,
    disabledKeys,
    onSelectionChange,
    isFilterable,
    highlightMatches = false,
    virtualized = false,
    rowHeight,
    onLoadMore,
    loadingState,
    ...rest
  } = props;
  const ref = useMergedRefs(rest.ref, useMenuEntryFocus());
  const inheritedSize = useContext(MenuSizeContext);
  const inheritedAction = useContext(MenuActionContext);
  const resolvedSize = size ?? inheritedSize;
  const action = onAction ?? inheritedAction;
  const trigger = useSlottedContext(MenuContext);
  const renderEmptyState = useEmptyState(props);
  const selection = useMenuSelection({ selectedKeys, defaultSelectedKeys, onSelectionChange });
  const labelling = useContext(MenuContext);
  const items = useItemSnapshot(suppliedItems ?? noItems);
  // Equal parts give React the same elements, so a render of the menu draws no item again.
  const entries = useMemo(
    () => renderMenuChildren({ children, items, highlightMatches }),
    [children, items, highlightMatches],
  );
  let menu = (
    <AriaMenu
      {...rest}
      ref={ref}
      {...namedHooks.root({ className, props: rest, data: { size: resolvedSize, virtualized } })}
      onAction={action && ((key) => action(fromCollectionKey(key)))}
      {...toCollectionSelectionProps({ ...selection, disabledKeys })}
      renderEmptyState={renderEmptyState}
    >
      {entries}
      {onLoadMore || loadingState ? (
        <MenuLoader onLoadMore={onLoadMore} loadingState={loadingState} />
      ) : null}
    </AriaMenu>
  );
  if (virtualized) menu = <MenuVirtualizer rowHeight={rowHeight}>{menu}</MenuVirtualizer>;
  // An explicit `aria-label` names the menu instead of the trigger that would label it. The provider
  // is always there, so a label that comes or goes keeps the menu mounted.
  let context = labelling;
  if (rest['aria-label'] && trigger && 'aria-labelledby' in trigger) {
    const { 'aria-labelledby': _labelledBy, ...unlabelled } = trigger;
    context = unlabelled;
  }
  menu = <MenuContext value={context}>{menu}</MenuContext>;
  menu = <AutocompleteMatches isOn={highlightMatches}>{menu}</AutocompleteMatches>;
  if (isFilterable) menu = <MenuFilter isOpenedByTrigger={Boolean(trigger)}>{menu}</MenuFilter>;
  return (
    <MenuSizeContext value={resolvedSize}>
      <MenuActionContext value={action}>{menu}</MenuActionContext>
    </MenuSizeContext>
  );
}

/**
 * Makes its `MenuItem` open the `MenuPopover` beside it (React Aria `SubmenuTrigger`). The item
 * ignores `focusableWhenDisabled`: hover and the arrow key would still open the submenu.
 */
export function SubmenuTrigger({ children }: SubmenuTriggerProps) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SubmenuTriggerProps types children as the item and its popover, in that order
  const [item, popover] = children as [ReactElement<MenuItemProps>, ReactElement];
  return (
    <AriaSubmenuTrigger>
      {cloneElement(item, { focusableWhenDisabled: false })}
      {popover}
    </AriaSubmenuTrigger>
  );
}

export type { MenuSize } from './menu-context.js';
export { joinMenuGroups } from './menu-groups.js';
export type {
  MenuItemProps,
  MenuItemRenderState,
  MenuItemTone,
  MenuSectionProps,
  MenuSeparatorProps,
} from './menu-item.js';
import { commonStrings } from '../../core/strings/index.js';
import { Spinner } from '../progress-bar/progress-bar.js';
export { prefixMenuDataSlots } from './menu-hooks.js';
export { MenuItem, MenuSection, MenuSeparator } from './menu-item.js';
export type { MenuOverlayProps, MenuPopoverProps } from './menu-popover.js';
export { MenuOverlay, MenuPopover } from './menu-popover.js';
