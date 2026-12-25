'use client';

// The tabs of a list that can open menus and reorder. Only such a list brings them in, so a plain
// list carries neither the menus nor the drag and drop.
import { useRef } from 'react';
import type { Key } from '../../core/props.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { readTabText, TabItem, type TabItemProps } from './tab.js';
import { useIsTabDisabled } from './tab-actions.js';
import { useTabMenuTarget } from './tab-menu.js';
import { type TabReorder, useTabDrag } from './tab-reorder.js';

type ActionTabProps = TabItemProps & { id: Key };

/** A tab that opens its list's menu, while the list has one. */
export function MenuTab({ onContextMenu, ...props }: ActionTabProps) {
  const { id, actions } = props;
  const isDisabled = useIsTabDisabled(id, props.isDisabled);
  const menuTarget = useTabMenuTarget(actions.menu, { tabKey: id, isDisabled, onContextMenu });
  return menuTarget ? (
    <TabItem {...props} menuTarget={menuTarget} />
  ) : (
    <TabItem {...props} onContextMenu={onContextMenu} />
  );
}

function DraggableTab({ reorder, ...props }: ActionTabProps & { reorder: TabReorder }) {
  const ref = useRef<HTMLElement | null>(null);
  const isRenaming = props.actions.rename?.editingKey === props.id;
  const isDisabled = useIsTabDisabled(props.id, props.isDisabled) || isRenaming;
  const textValue =
    readTabText(props.textValue, props.children) ?? String(fromCollectionKey(props.id));
  const drag = useTabDrag({ tabKey: props.id, textValue, isDisabled, ref, reorder });
  return <MenuTab {...props} drag={{ ...drag, ref }} />;
}

/** A tab of a reorderable list: it drags, and takes drops of the list's other tabs. */
export function MovableTab(props: ActionTabProps) {
  const { reorder } = props.actions;
  return reorder ? <DraggableTab {...props} reorder={reorder} /> : <MenuTab {...props} />;
}
