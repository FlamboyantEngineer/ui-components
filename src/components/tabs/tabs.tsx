'use client';

import { type ReactNode, useContext, useMemo } from 'react';
import type { BaseProps, Key, Orientation, RefProps, Size } from '../../core/props.js';
import {
  TabListStateContext,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
} from '../../primitives/index.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { keyCodec } from '../../utils/json-codec.js';
import type { ElementRender } from '../../utils/render-element.js';
import { toCollectionItemKey, toCollectionKey } from '../../utils/to-collection-key.js';
import { useIsClient } from '../../utils/use-is-client.js';
import { useKeySet } from '../../utils/use-key-set.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { TabsSharedContext, useTabsShared } from './tab-actions.js';
import { tabsHooks as hooks } from './tab-hooks.js';
import { reportsSelection, useSteadyTabListState } from './tab-selection.js';

export type TabsSize = Extract<Size, 'sm' | 'md' | 'lg'>;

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

/**
 * The selection props for the building block: the caller's, or, with `persistKey` and no
 * `selectedKey`, an uncontrolled selection that starts from the provider's storage and is written
 * back on every change. With nothing stored it starts from `defaultSelectedKey`; the building block
 * replaces a key that no enabled tab has with the first enabled tab, which is then stored.
 */
function usePersistedSelection({
  persistKey,
  ...selection
}: SelectionOptions): Omit<SelectionOptions, 'persistKey'> {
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
  if (persistKey === undefined || selectedKey !== undefined) return selection;
  return { defaultSelectedKey: storedKey ?? undefined, onSelectionChange: setStoredKey };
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
  className,
  persistKey,
  selectedKey,
  defaultSelectedKey,
  onSelectionChange,
  ...rest
}: TabsProps) {
  const isClient = useIsClient();
  const blocked = useKeySet(rest.disabledKeys);
  const disabledKeys = useMemo(() => blocked && Array.from(blocked, toCollectionKey), [blocked]);
  const shared = useTabsShared({
    orientation: rest.orientation ?? 'horizontal',
    isDisabled: rest.isDisabled ?? false,
    disabledKeys,
  });
  const selection = usePersistedSelection({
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
  return (
    <TabsSharedContext value={shared}>
      <AriaTabs
        // Another storage key restores that key's selection, as does the first render after
        // hydration, which reads the store for the first time.
        key={persistKey === undefined ? undefined : `${String(isClient)}:${persistKey}`}
        {...rest}
        selectedKey={toCollectionItemKey(selection.selectedKey)}
        defaultSelectedKey={toCollectionItemKey(selection.defaultSelectedKey)}
        onSelectionChange={(key) => selection.onSelectionChange?.(fromCollectionKey(key))}
        disabledKeys={disabledKeys}
        {...hooks.root({ className, props: rest, data: { size } })}
      >
        <SteadyTabListState>{rest.children}</SteadyTabListState>
      </AriaTabs>
    </TabsSharedContext>
  );
}

/** The content shown for the tab with the same `id`. */
export function TabsContent({ className, id, ...rest }: TabsContentProps) {
  return (
    <AriaTabPanel
      {...rest}
      id={toCollectionItemKey(id)}
      {...hooks.slot('panel', undefined, className)}
    />
  );
}

export type { TabsTriggerProps } from './tab.js';
export { TabsTrigger } from './tab.js';
export type {
  TabMenuAction,
  TabMenuIcons,
  TabMenuItems,
  TabMove,
  TabNameValidate,
  TabsListOverflow,
  TabsListProps,
  TabsListRenderState,
  TabsListVariant,
} from './tab-list.js';
export { TabsList } from './tab-list.js';
