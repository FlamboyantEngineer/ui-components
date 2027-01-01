'use client';

import { type ReactNode, useContext, useMemo, useState } from 'react';
import type { BaseProps, Key, Orientation, RefProps, Size } from '../../core/props.js';
import {
  TabListStateContext,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
} from '../../primitives/index.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { keyCodec } from '../../utils/json-codec.js';
import { type ElementRender, renderElement } from '../../utils/render-element.js';
import { toCollectionItemKey, toCollectionKey } from '../../utils/to-collection-key.js';
import { useKeySet } from '../../utils/use-key-set.js';
import { useLatest } from '../../utils/use-latest.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { TabsSharedContext, useTabsShared } from './tab-actions.js';
import { tabsHooks as hooks } from './tab-hooks.js';
import { reportsSelection, useSteadyTabListState } from './tab-selection.js';

export type TabsSize = Extract<Size, 'sm' | 'md' | 'lg'>;

/** `fill` gives the unpadded panel the remaining space in a sized container. */
export type TabsLayout = 'content' | 'fill';

/** `automatic` selects a tab when focus reaches it; `manual` waits for Space or Enter. */
export type TabsKeyboardActivation = 'automatic' | 'manual';

/** The state `Tabs` passes to `render` with its root's props. */
export interface TabsRenderState {
  orientation: Orientation;
}

/** The states a `TabsContent` passes to `render` with its element's props. */
export interface TabsContentRenderState {
  isFocused: boolean;
  isFocusVisible: boolean;
  /** A force-mounted panel whose tab is not selected. */
  isInert: boolean;
  isEntering: boolean;
  isExiting: boolean;
}

export interface TabsProps extends BaseProps, RefProps<HTMLDivElement> {
  /** The selected tab's `id` (controlled). */
  selectedKey?: Key | undefined;
  /** The initially selected tab's `id` when uncontrolled. Defaults to the first enabled tab. */
  defaultSelectedKey?: Key | undefined;
  /** Receives the `id` of the tab the reader selects. */
  onSelectionChange?: ((key: Key) => void) | undefined;
  /** Keeps an uncontrolled selection in the provider's storage under this key. */
  persistKey?: string | undefined;
  /** The `id`s of tabs that cannot be selected or focused. */
  disabledKeys?: Iterable<Key> | undefined;
  /** Disables every tab. */
  isDisabled?: boolean | undefined;
  /** Lays the tabs out in a row or a column. Defaults to `horizontal`. */
  orientation?: Orientation | undefined;
  /** Whether focus alone selects a tab. Defaults to `automatic`. */
  keyboardActivation?: TabsKeyboardActivation | undefined;
  /** Sizes panels by their content (default) or fills the available space with a scrolling panel. */
  layout?: TabsLayout | undefined;
  /** Tab block size. Defaults to `md`. */
  size?: TabsSize | undefined;
  /** The `TabsList` and the `TabsContent`s. */
  children?: ReactNode;
  /** Replaces the root `<div>` with the caller's own, given its props and state. */
  render?: ElementRender<'div', TabsRenderState> | undefined;
}

export interface TabsContentProps extends Omit<BaseProps, 'id'>, RefProps<HTMLDivElement> {
  /** Pairs the panel with the `TabsTrigger` of the same `id`. */
  id?: Key | undefined;
  /** Keeps the panel mounted, inert and hidden, while its tab is not selected. */
  shouldForceMount?: boolean | undefined;
  /** The panel's content. */
  children?: ReactNode;
  /** Replaces the panel's `<div>` with the caller's own, given its props and state. */
  render?: ElementRender<'div', TabsContentRenderState> | undefined;
}

type SelectionOptions = Pick<
  TabsProps,
  'persistKey' | 'selectedKey' | 'defaultSelectedKey' | 'onSelectionChange'
>;

/** The building block's selection props, and how many stored keys it started again from. */
interface PersistedSelection {
  selection: Omit<SelectionOptions, 'persistKey'>;
  restore: number | undefined;
}

/**
 * The selection props for the building block: the caller's, or, with `persistKey` and no
 * `selectedKey`, an uncontrolled selection that starts from the provider's storage and is written
 * back on every change. With nothing stored it starts from `defaultSelectedKey`; the building block
 * replaces a key that no enabled tab has with the first enabled tab, which is then stored.
 *
 * `restore` counts the stored keys the building block has to start again from: a key read from the
 * store (the first render after hydration, another `persistKey`) that is not the selection it
 * holds. The selections it reports itself are already held, so they restore nothing.
 */
function usePersistedSelection({ persistKey, ...selection }: SelectionOptions): PersistedSelection {
  const { selectedKey, onSelectionChange } = selection;
  const [storedKey, setStoredKey] = usePersistedValue<Key | null>({
    value: selectedKey,
    defaultValue: selection.defaultSelectedKey ?? null,
    onChange:
      onSelectionChange &&
      ((key) => {
        if (key !== null) onSelectionChange(key);
      }),
    persistKey,
    codec: keyCodec,
  });
  const [held, setHeld] = useState({ key: storedKey, restore: 0 });
  const isPersisted = persistKey !== undefined && selectedKey === undefined;
  let current = held;
  if (isPersisted && held.key !== storedKey) {
    current = { key: storedKey, restore: held.restore + 1 };
    setHeld(current);
  }
  if (!isPersisted) return { selection, restore: undefined };
  return {
    selection: {
      defaultSelectedKey: current.key ?? undefined,
      onSelectionChange: (key: Key) => {
        setHeld((previous) => ({ key, restore: previous.restore }));
        setStoredKey(key);
      },
    },
    restore: current.restore,
  };
}

/** Hands the list, its tabs and the panels React Aria's state only when something they draw changes. */
function SteadyTabListState({ children }: { children: ReactNode }) {
  const state = useSteadyTabListState(useContext(TabListStateContext));
  return <TabListStateContext value={state}>{children}</TabListStateContext>;
}

/**
 * Switches between peer sections of one surface: a `TabsList` of `TabsTrigger`s and their `TabsContent`s. With
 * `persistKey` it remembers the selected tab through the provider's storage.
 */
export function Tabs({
  size = 'md',
  layout = 'content',
  className,
  persistKey,
  selectedKey,
  defaultSelectedKey,
  onSelectionChange,
  ...rest
}: TabsProps) {
  const blocked = useKeySet(rest.disabledKeys);
  const disabledKeys = useMemo(() => blocked && Array.from(blocked, toCollectionKey), [blocked]);
  const shared = useTabsShared({
    orientation: rest.orientation ?? 'horizontal',
    isDisabled: rest.isDisabled ?? false,
    disabledKeys,
    isControlled: selectedKey !== undefined,
    report: (key) => onSelectionChange?.(fromCollectionKey(key)),
  });
  const { selection, restore } = usePersistedSelection({
    persistKey,
    selectedKey,
    defaultSelectedKey,
    // The store keeps every selection; the host hears only the ones it did not already know.
    onSelectionChange:
      onSelectionChange &&
      ((key) => {
        if (reportsSelection(shared, toCollectionKey(key))) onSelectionChange(key);
      }),
  });
  // The list's state is kept from an earlier render (`useSteadyTabListState`) with that render's
  // callback, so the selection is reported through the latest one.
  const report = useLatest(selection.onSelectionChange);
  return (
    <TabsSharedContext value={shared}>
      {/* Tabs in an overlay a tab list opened start apart from that list's state. */}
      <TabListStateContext value={null}>
        <AriaTabs
          // A stored key the list does not hold yet starts it again from that key.
          key={restore}
          {...rest}
          selectedKey={toCollectionItemKey(selection.selectedKey)}
          defaultSelectedKey={toCollectionItemKey(selection.defaultSelectedKey)}
          onSelectionChange={(key) => report.current?.(fromCollectionKey(key))}
          disabledKeys={disabledKeys}
          {...hooks.root({ className, props: rest, data: { size, layout } })}
        >
          <SteadyTabListState>{rest.children}</SteadyTabListState>
        </AriaTabs>
      </TabListStateContext>
    </TabsSharedContext>
  );
}

/** The content shown for the tab with the same `id`. */
export function TabsContent({ className, id, render, ...rest }: TabsContentProps) {
  const { focusedPanelKey } = useContext(TabsSharedContext);
  const key = toCollectionItemKey(id);
  return (
    <AriaTabPanel
      {...rest}
      id={key}
      {...hooks.slot('panel', undefined, className)}
      render={(props, state) => {
        // Inert keeps focus out but a mounted panel still occupies space until hidden.
        const hidden = state.isInert && !state.isExiting;
        const focus = {
          onFocusCapture: () => {
            focusedPanelKey.current = key ?? null;
          },
          onBlurCapture: () => {
            focusedPanelKey.current = null;
          },
        };
        return renderElement('div', { ...props, ...focus, hidden }, { render, state });
      }}
    />
  );
}

export type { TabStatus, TabsTriggerProps } from './tab.js';
export { TabsTrigger } from './tab.js';
export type { TabDragScope } from './tab-actions.js';
export { TabDragScopeContext } from './tab-actions.js';
export type {
  TabMenuAction,
  TabMenuIcons,
  TabMenuItems,
  TabMove,
  TabNameValidate,
  TabRemoval,
  TabsListOverflow,
  TabsListProps,
  TabsListRenderState,
  TabsListVariant,
} from './tab-list.js';
export { TabsList } from './tab-list.js';
export { PlainTabsList } from './tab-list-plain.js';
export { isTabDrag } from './tab-reorder.js';
