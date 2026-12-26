'use client';

import { useContext } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { type TabListModel, TabsSharedContext } from './tab-actions.js';

export interface TabOverflowMenuProps {
  state: TabListModel;
  /** The keys of the hidden tabs. */
  keys: readonly Key[];
}

/** The menu entries of the hidden tabs: their text, disabled state and link. */
function toMenuEntries(state: TabListModel, keys: readonly Key[], isDisabled: boolean) {
  return keys.map((key) => {
    const node = state.collection.getItem(key);
    const props = (node?.props ?? {}) as { isDisabled?: boolean; href?: string };
    return {
      id: key,
      label: node?.textValue || String(key),
      isDisabled: isDisabled || state.disabledKeys.has(key) || props.isDisabled === true,
      href: props.href,
    };
  });
}

/** The "more" menu of the tabs that a menu list hides; choosing one selects it. */
export function TabOverflowMenu({ state, keys }: TabOverflowMenuProps) {
  const strings = useText(commonStrings);
  const { isDisabled } = useContext(TabsSharedContext);
  return (
    <DropdownMenu
      iconOnly
      size="sm"
      placement="bottom end"
      label={strings.moreItems(keys.length)}
      isDisabled={isDisabled}
      items={toMenuEntries(state, keys, isDisabled)}
      onAction={(key) => state.setSelectedKey(key)}
    />
  );
}
