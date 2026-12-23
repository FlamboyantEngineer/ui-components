'use client';

import {
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
} from 'react';
import type { BaseProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { isElement } from '../../utils/is-element.js';
import { isInteractiveTarget } from '../../utils/is-interactive-target.js';
import { mergeProps } from '../../utils/merge-props.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import {
  ContextMenu,
  useContextMenuTarget,
  useMenuController,
} from '../context-menu/context-menu.js';
import { readItemMenuEntries } from '../menu/item-menu-entries.js';
import { Menu } from '../menu/menu.js';
import { renderTreePrimaryKeyRow } from './tree-primary-keys.js';
import type { TreeItemData, TreeProps } from './tree-props.js';

export interface TreeRowActions<T extends TreeItemData> extends Pick<
  TreeProps<T>,
  'itemMenu' | 'onItemMenuAction' | 'onItemDoubleClick'
> {
  item: T;
}

type RowProps = ComponentProps<'div'> & BaseProps;

/** The gridcell holds the whole row. It is itself a widget, so only controls inside it count. */
function isRowTarget(target: EventTarget, row: Element | null) {
  if (!row || !isElement(target) || !row.contains(target)) return false;
  if (target === row) return true;
  const cell = target.closest('[role="gridcell"]');
  return cell?.parentElement === row && !isInteractiveTarget(target, cell);
}

/** A long touch opening the menu must cancel React Aria’s competing long-press selection. */
function cancelTouchPress(node: HTMLElement, pointerId: number) {
  const view = getOwnerWindow(node);
  node.dispatchEvent(
    new view.PointerEvent('pointercancel', { pointerId, pointerType: 'touch', bubbles: true }),
  );
}

function TreeMenuRow<T extends TreeItemData>({
  actions,
  row,
}: {
  actions: TreeRowActions<T>;
  row: RowProps;
}) {
  const { item, itemMenu, onItemMenuAction } = actions;
  const controller = useMenuController();
  const targetRef = useRef<HTMLDivElement>(null);
  const entries = readItemMenuEntries(itemMenu, item);
  const isDisabled = row['aria-disabled'] === true || entries.length === 0;
  const strings = useText(commonStrings);
  useEffect(() => {
    if (isDisabled) controller.close();
  }, [isDisabled, controller]);
  const touch = useRef<number | null>(null);
  const { ref, ...props } = row;
  const target = useContextMenuTarget({
    own: {
      ref,
      onPointerDownCapture(event) {
        touch.current = event.pointerType === 'touch' ? event.pointerId : null;
      },
      onPointerUpCapture: () => {
        touch.current = null;
      },
      onPointerCancelCapture: () => {
        touch.current = null;
      },
    },
    targetRef,
    isDisabled,
    accepts: (target) => isRowTarget(target, targetRef.current),
    controller: {
      ...controller,
      open(anchor) {
        // A roving row can have tabIndex -1. Give focus back to the row that requested the menu.
        const node = targetRef.current;
        if (!node) return;
        if (touch.current !== null) cancelTouchPress(node, touch.current);
        node.focus({ preventScroll: true });
        controller.open(anchor);
      },
    },
  });
  // Some touch devices follow release with a compatibility mouse press on the row.
  const suppressMouse = (event: MouseEvent<HTMLDivElement>) => {
    if (controller.isOpen()) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const rowProps = isDisabled
    ? row
    : mergeProps(props, target, {
        onMouseDownCapture: suppressMouse,
        onClickCapture: suppressMouse,
      });
  return (
    <>
      {renderTreePrimaryKeyRow(rowProps)}
      {isDisabled ? null : (
        <ContextMenu controller={controller} triggerRef={targetRef} aria-label={strings.rowActions}>
          <Menu
            items={entries}
            onAction={(key) => {
              const node = targetRef.current;
              if (node) onItemMenuAction?.(key, item, node);
            }}
          />
        </ContextMenu>
      )}
    </>
  );
}

/** Nested controls keep their own presses, including the double-click that React Aria activates. */
export function renderTreeRowActions<T extends TreeItemData>(
  actions: TreeRowActions<T>,
  props: RowProps,
) {
  const row = {
    ...props,
    onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
      if (
        (event.key === 'Enter' || event.key === ' ') &&
        !isRowTarget(event.target, event.currentTarget)
      ) {
        event.stopPropagation();
        return;
      }
      props.onKeyDown?.(event);
    },
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (isRowTarget(event.target, event.currentTarget)) props.onPointerDown?.(event);
    },
    onMouseDown(event: MouseEvent<HTMLDivElement>) {
      if (isRowTarget(event.target, event.currentTarget)) props.onMouseDown?.(event);
    },
    onClick(event: MouseEvent<HTMLDivElement>) {
      if (isRowTarget(event.target, event.currentTarget)) props.onClick?.(event);
    },
    onDoubleClick(event: MouseEvent<HTMLDivElement>) {
      if (
        props['aria-disabled'] ||
        event.defaultPrevented ||
        !isRowTarget(event.target, event.currentTarget)
      )
        return;
      actions.onItemDoubleClick?.(actions.item, event);
      if (!event.defaultPrevented) props.onDoubleClick?.(event);
    },
  };
  // A virtualizer can reuse the view for another key. Keep focus when a menu changes,
  // but never transfer its controller or a pending touch from one item to the next.
  return <TreeMenuRow key={toKeyIdentity(actions.item.id)} actions={actions} row={row} />;
}
