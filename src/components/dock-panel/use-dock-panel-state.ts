'use client';

import { type Ref, type RefObject, useImperativeHandle, useState } from 'react';
import type { Key } from '../../core/props.js';
import { isKey } from '../../utils/is-key.js';
import { booleanCodec, keyCodec } from '../../utils/json-codec.js';
import { usePersistedValue } from '../../utils/use-persisted-value.js';
import { useRetainedKey } from '../../utils/use-retained-key.js';
import type { DockPanelOpenState } from './dock-panel-launchers.js';
import { type DockPanelSize, useDockPanelSize } from './use-dock-panel-size.js';

export interface DockPanelHandle {
  /** Selects an enabled pane and reveals it, leaving an already visible pane open. */
  openPane: (key: Key) => void;
  /** Selects an enabled pane without changing visibility. */
  selectPane: (key: Key) => void;
  /** Reveals the selected pane in the dock or its drawer. */
  open: () => void;
  /** Collapses the dock or closes its drawer. */
  close: () => void;
  /** Switches the selected pane between open and closed. */
  toggle: () => void;
}

interface DockPanelOpenOptions {
  isOverlay: boolean;
  isCollapseForced: boolean;
  enabledKeys: readonly Key[];
  handleRef?: Ref<DockPanelHandle> | undefined;
}

interface DockPanelStateOptions {
  rootRef: RefObject<HTMLElement | null>;
  /** The panes that can be selected, in order. */
  enabledKeys: readonly Key[];
  selectedKey?: Key | undefined;
  defaultSelectedKey?: Key | undefined;
  onSelectionChange?: ((key: Key) => void) | undefined;
  isExpanded?: boolean | undefined;
  defaultExpanded: boolean;
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
  size?: number | undefined;
  defaultSize: number;
  onSizeChange?: ((size: number) => void) | undefined;
  onSizeChangeEnd?: ((size: number) => void) | undefined;
  onSizeChangeCancel?: (() => void) | undefined;
  /** The size bounds, in pixels. */
  minSize: number;
  maxSize: number;
  persistKey?: string | undefined;
}

export interface DockPanelState extends DockPanelSize {
  /** The selected pane, kept while the panel is collapsed; `null` without an enabled pane. */
  selectedKey: Key | null;
  setSelectedKey: (key: Key) => void;
  isExpanded: boolean;
  setExpanded: (isExpanded: boolean) => void;
}

/** The first candidate that names an enabled pane. */
function findEnabledKey(candidates: readonly unknown[], enabledKeys: readonly Key[]) {
  const match = candidates.find((key) => isKey(key) && enabledKeys.includes(key));
  return isKey(match) ? match : null;
}

/** The storage key of one persisted value: `<persistKey>:<name>`. */
function toValueKey(persistKey: string | undefined, name: string) {
  return persistKey === undefined ? undefined : `${persistKey}:${name}`;
}

/**
 * The selected pane, the expanded state and the size of an dock panel, each controlled or held by
 * the panel, which restores and saves the values it holds under `persistKey`. Selecting the pane
 * that is already selected changes nothing.
 */
export function useDockPanelState(options: DockPanelStateOptions): DockPanelState {
  const { enabledKeys, onSelectionChange, persistKey } = options;
  const [selectedKey, setSelectedKey] = usePersistedValue<Key | null>({
    value: options.selectedKey,
    defaultValue: options.defaultSelectedKey ?? null,
    onChange:
      onSelectionChange &&
      ((key) => {
        if (key !== null) onSelectionChange(key);
      }),
    persistKey: toValueKey(persistKey, 'selected'),
    codec: keyCodec,
  });
  const [isExpanded, setExpanded] = usePersistedValue({
    value: options.isExpanded,
    defaultValue: options.defaultExpanded,
    onChange: options.onExpandedChange,
    persistKey: toValueKey(persistKey, 'expanded'),
    codec: booleanCodec,
  });
  // With no chosen pane, the pane shown first stays shown while it is enabled.
  const shownKey = useRetainedKey(
    findEnabledKey([selectedKey, options.defaultSelectedKey], enabledKeys),
    (key) => enabledKeys.includes(key),
    enabledKeys[0],
  );
  const size = useDockPanelSize({
    ...options,
    persistKey: toValueKey(persistKey, 'size'),
    isExpanded,
    setExpanded,
  });
  return {
    ...size,
    selectedKey: shownKey,
    setSelectedKey: (key) => {
      if (key !== shownKey) setSelectedKey(key);
    },
    isExpanded,
    setExpanded,
  };
}

/** Launchers, the toggle and external controls share one choice of dock or temporary drawer. */
export function useDockPanelOpenState(
  state: DockPanelState,
  { isOverlay, isCollapseForced, enabledKeys, handleRef }: DockPanelOpenOptions,
): DockPanelOpenState {
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const selectedKey = isCollapseForced ? null : state.selectedKey;
  if (isDrawerOpen && (!isOverlay || selectedKey === null)) setDrawerOpen(false);
  const isOpen = selectedKey !== null && (isOverlay ? isDrawerOpen : state.isExpanded);
  const setOpen = (next: boolean) => {
    if (selectedKey === null || next === isOpen) return;
    if (isOverlay) setDrawerOpen(next);
    else state.setExpanded(next);
  };
  const selectPane = (key: Key) => {
    if (selectedKey === null || !enabledKeys.includes(key)) return false;
    state.setSelectedKey(key);
    return true;
  };
  const openPane = (key: Key) => {
    if (selectPane(key)) setOpen(true);
  };
  useImperativeHandle(handleRef, () => ({
    openPane,
    selectPane,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!isOpen),
  }));
  return { selectedKey, isOpen, setOpen, openPane };
}
