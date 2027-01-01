'use client';

// The table's one context menu (UIC-TABLE-20.1): a secondary click anywhere on the grid, or the
// Context Menu key and Shift+F10 on its focused row or cell, opens it for the row it is about.

import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { getComposedActiveElement } from '../../utils/composed-focus.js';
import { isElement } from '../../utils/is-element.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import {
  ContextMenu,
  type ContextMenuTargetProps,
  type MenuAnchor,
  useContextMenuTarget,
  useMenuController,
} from '../context-menu/context-menu.js';
import { Menu, type MenuEntry } from '../menu/menu.js';
import type { TableRow } from './table-rows.js';
import type { TableChildRows } from './table-tree.js';

export interface TableMenuOptions<T extends TableRow> {
  /**
   * The entries of the table's context menu, for the row it opens on, or `null` outside the rows
   * (the header, a notice, the summary). No entries leaves the browser's own menu.
   */
  menu?: ((row: T | null) => readonly MenuEntry[]) | undefined;
  /** Called with the chosen entry's key and the row the menu opened on. */
  onMenuAction?: ((key: Key, row: T | null) => void) | undefined;
}

interface TableMenuSource<T extends TableRow> extends TableMenuOptions<T> {
  rows: readonly T[];
  getChildRows?: TableChildRows<T>;
}

/** The row with a collection key, nested rows included, or `null`. */
function findRow<T extends TableRow>(
  rows: readonly T[],
  getChildRows: TableChildRows<T>,
  key: string,
): T | null {
  const pending = [...rows];
  for (let row = pending.pop(); row !== undefined; row = pending.pop()) {
    if (toCollectionKey(row.id) === key) return row;
    pending.push(...(getChildRows?.(row) ?? []));
  }
  return null;
}

/** The body row an event target is in, or `null` outside the rows. */
function readRowOf<T extends TableRow>(target: EventTarget, source: TableMenuSource<T>): T | null {
  if (!isElement(target)) return null;
  const key = target.closest('.ui-table__body [role="row"]')?.getAttribute('data-key');
  return key ? findRow(source.rows, source.getChildRows, key) : null;
}

/** A menu the keys open sits below the focused row or cell, rather than below the whole grid. */
function toFocusedAnchor(anchor: MenuAnchor, container: HTMLElement | null): MenuAnchor {
  if (!isElement(anchor) || !container) return anchor;
  const focused = getComposedActiveElement(container);
  return focused && container.contains(focused) ? focused : anchor;
}

export interface TableMenu {
  /** The props of the element that takes the menu's requests: the grid's scroll area. */
  targetProps: ContextMenuTargetProps | null;
  menu: ReactNode;
}

/** The table's context menu and the props of the element that opens it. */
export function useTableMenu<T extends TableRow>(source: TableMenuSource<T>): TableMenu {
  const strings = useText(commonStrings);
  const controller = useMenuController();
  const targetRef: RefObject<HTMLElement | null> = useRef(null);
  const requested = useRef<T | null>(null);
  const [openedOn, setOpenedOn] = useState<{ row: T | null } | null>(null);
  const { menu, onMenuAction } = source;
  const isDisabled = menu === undefined;
  const opened = openedOn?.row ?? null;
  // A menu for a row closes when its row leaves the table.
  const hasLeft =
    opened !== null &&
    findRow(source.rows, source.getChildRows, toCollectionKey(opened.id)) === null;
  useEffect(() => {
    if (isDisabled || hasLeft) controller.close();
  }, [isDisabled, hasLeft, controller]);
  const targetProps = useContextMenuTarget({
    own: {},
    targetRef,
    isDisabled,
    accepts: (target) => {
      const row = readRowOf(target, source);
      requested.current = row;
      return (menu?.(row).length ?? 0) > 0;
    },
    controller: {
      ...controller,
      open(anchor) {
        setOpenedOn({ row: requested.current });
        controller.open(toFocusedAnchor(anchor, targetRef.current));
      },
    },
  });
  if (isDisabled) return { targetProps: null, menu: null };
  const row = opened;
  return {
    targetProps,
    menu: (
      <ContextMenu controller={controller} triggerRef={targetRef} aria-label={strings.contextMenu}>
        <Menu items={openedOn ? menu(row) : []} onAction={(key) => onMenuAction?.(key, row)} />
      </ContextMenu>
    ),
  };
}
