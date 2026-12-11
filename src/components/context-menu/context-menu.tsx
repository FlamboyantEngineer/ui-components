'use client';

import {
  Children,
  cloneElement,
  isValidElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DataSlotNames } from '../../core/data-slot-names.js';
import type { BaseProps, Key, Placement, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import {
  MenuContext,
  type RootMenuTriggerState,
  RootMenuTriggerStateContext,
} from '../../primitives/index.js';
import {
  Menu,
  type MenuEntry,
  MenuOverlay,
  type MenuPopoverProps,
  prefixMenuDataSlots,
} from '../menu/menu.js';
import { type ContextMenuTargetProps, useContextMenuTarget } from './context-menu-target.js';
import { useMenuAnchor } from './menu-anchor.js';
import {
  type MenuController,
  useMenuController,
  useMenuControllerState,
} from './menu-controller.js';
import { useCloseOnSecondaryPress } from './menu-state.js';

export type { ContextMenuTargetProps } from './context-menu-target.js';
export { useContextMenuTarget } from './context-menu-target.js';
export type { MenuAnchor, MenuController, MenuPoint } from './menu-controller.js';
export {
  createMenuController,
  useMenuController,
  useMenuControllerState,
} from './menu-controller.js';

export interface ContextMenuProps extends RefProps<HTMLElement>, BaseProps {
  /** Holds the open state and anchor; open, move and close the menu through it. */
  controller: MenuController;
  /** The `Menu` to show. Defaults to a `Menu` of the controller's entries. */
  children?: ReactNode;
  /** The overlay layer. Defaults to `context-menu`. */
  layer?: MenuPopoverProps['layer'];
  /**
   * Placement against an element anchor. By default the menu opens at the element's bottom start
   * corner and slides up until it fits, as at a point.
   */
  placement?: Placement | undefined;
  /**
   * Placement at the pointer of a secondary click or a long press. Defaults to `end top`: after the
   * point with its top edge on it, as native menus open, which covers the rest of the pressed line;
   * `bottom start` opens below the point and keeps that line in view.
   */
  pointPlacement?: Placement | undefined;
  /** Leaves outside content reachable and selectable without locking page scroll. Defaults to false. */
  isNonModal?: boolean | undefined;
  /**
   * The element a point menu belongs to: scrolling one of its scroll parents closes the menu.
   * Defaults to an empty element where the `ContextMenu` renders.
   */
  triggerRef?: RefObject<Element | null> | undefined;
  /** Names the popover and, unless its `Menu` has its own, the menu. Defaults to `contextMenu`. */
  'aria-label'?: string | undefined;
}

export interface ContextMenuTriggerProps extends Omit<
  ContextMenuProps,
  'controller' | 'children' | 'layer' | 'triggerRef'
> {
  /** The target element (it must take event handlers and a ref), then the `Menu` it opens. */
  children: ReactNode;
  /** Leaves the target's own context menu alone. */
  isDisabled?: boolean | undefined;
  /**
   * Opens the menu from a text control inside the target too (a text input, a text area or
   * editable content), by secondary click, long touch, Shift+F10 or the Context Menu key, for a menu
   * about that control, such as a field's. By default the control keeps the browser's own menu.
   */
  opensInsideText?: boolean | undefined;
}

interface ContextMenuTriggerOptions {
  isDisabled: boolean;
  opensInsideText?: boolean | undefined;
  own: ContextMenuTargetProps;
}

interface ItemContextMenuOptions {
  entries: readonly MenuEntry[];
  getLabel: () => string;
  own: ContextMenuTargetProps;
  onAction: (key: Key, target: HTMLElement | null) => void;
}

interface ItemContextMenu {
  controller: MenuController;
  targetProps: ReturnType<typeof useContextMenuTarget>;
  menu: ReactNode;
}

/**
 * The root menu state React Aria reads for submenus and to close a whole menu tree, for a menu
 * whose open state lives elsewhere. `close` empties the submenu stack, then calls `onClose`.
 */
/** Its menus' parts are named `context-menu-*` (UIC-CONTEXT-MENU-3.2). */
const contextMenuSlotNames = prefixMenuDataSlots({ to: 'context-menu' });

function useRootMenuState(isOpen: boolean, onClose: () => void): RootMenuTriggerState {
  const [expandedKeysStack, setExpandedKeysStack] = useState<Key[]>([]);
  const close = useCallback(() => {
    setExpandedKeysStack([]);
    onClose();
  }, [onClose]);
  return useMemo<RootMenuTriggerState>(
    () => ({
      isOpen,
      focusStrategy: 'first',
      point: null,
      setPoint: () => {},
      setOpen: (open) => {
        if (!open) close();
      },
      open: () => {},
      toggle: close,
      close,
      expandedKeysStack,
      openSubmenu: (triggerKey, level) =>
        setExpandedKeysStack((stack) =>
          level > stack.length ? stack : [...stack.slice(0, level), triggerKey],
        ),
      closeSubmenu: (triggerKey, level) =>
        setExpandedKeysStack((stack) =>
          stack[level] === triggerKey ? stack.slice(0, level) : stack,
        ),
    }),
    [isOpen, close, expandedKeysStack],
  );
}

function useContextMenuTrigger({ isDisabled, opensInsideText, own }: ContextMenuTriggerOptions) {
  const controller = useMenuController();
  const targetRef = useRef<HTMLElement | null>(null);
  const targetProps = useContextMenuTarget({
    controller,
    isDisabled,
    opensInsideText,
    own,
    targetRef,
  });
  useEffect(() => {
    if (isDisabled) controller.close();
  }, [isDisabled, controller]);
  return { controller, targetRef, targetProps };
}

/**
 * A menu opened, moved and closed through a `MenuController`, at a viewport point or against an
 * element. Focus enters the first item on open and returns where it was on close.
 */
export function ContextMenu({
  controller,
  children,
  layer = 'context-menu',
  placement,
  pointPlacement,
  isNonModal = false,
  triggerRef,
  'aria-label': ariaLabel,
  ...rest
}: ContextMenuProps) {
  const strings = useText(commonStrings);
  const label = ariaLabel ?? strings.contextMenu;
  const { isOpen, anchor, items } = useMenuControllerState(controller);
  const fallbackRef = useRef<HTMLSpanElement>(null);
  const state = useRootMenuState(isOpen, controller.close);
  const anchorProps = useMenuAnchor({
    anchor,
    placement,
    pointPlacement,
    owner: triggerRef ?? fallbackRef,
  });
  useCloseOnSecondaryPress(isOpen, state.close, triggerRef ?? fallbackRef);
  const menuDefaults = useMemo(
    () => ({ onClose: state.close, autoFocus: 'first' as const, 'aria-label': label }),
    [state.close, label],
  );
  return (
    <>
      {triggerRef ? null : <span ref={fallbackRef} hidden />}
      <RootMenuTriggerStateContext value={state}>
        <MenuOverlay
          {...rest}
          {...anchorProps}
          aria-label={label}
          layer={layer}
          isNonModal={isNonModal}
          isOpen={isOpen}
          onOpenChange={(open) => state.setOpen(open)}
          onContextMenu={(event) => event.preventDefault()}
        >
          <DataSlotNames names={contextMenuSlotNames}>
            <MenuContext value={menuDefaults}>
              {children ?? <Menu items={items ?? []} />}
            </MenuContext>
          </DataSlotNames>
        </MenuOverlay>
      </RootMenuTriggerStateContext>
    </>
  );
}

/**
 * Opens a `ContextMenu` from any element: at the pointer on a secondary click or a long touch, and
 * below the element on the Context Menu key or Shift+F10.
 */
export function ContextMenuTrigger({
  children,
  isDisabled = false,
  opensInsideText = false,
  ...rest
}: ContextMenuTriggerProps) {
  const [target, ...menu] = Children.toArray(children);
  const own: ContextMenuTargetProps = isValidElement<ContextMenuTargetProps>(target)
    ? target.props
    : {};
  const { controller, targetRef, targetProps } = useContextMenuTrigger({
    isDisabled,
    opensInsideText,
    own,
  });
  if (!isValidElement<ContextMenuTargetProps>(target)) {
    throw new Error('ContextMenuTrigger needs a target element as its first child.');
  }
  // A disabled target opens no menu, so it mounts none.
  return (
    <>
      {cloneElement(target, targetProps)}
      {isDisabled ? null : (
        <ContextMenu {...rest} controller={controller} triggerRef={targetRef}>
          {menu.length > 0 ? menu : undefined}
        </ContextMenu>
      )}
    </>
  );
}

/** Binds a menu to an existing target and leaves the browser menu in place when it has no entries. */
export function useItemContextMenu({
  entries,
  getLabel,
  own,
  onAction,
}: ItemContextMenuOptions): ItemContextMenu {
  const isDisabled = entries.length === 0;
  const { controller, targetRef, targetProps } = useContextMenuTrigger({ isDisabled, own });
  const menu = isDisabled ? null : (
    <ContextMenu controller={controller} triggerRef={targetRef} aria-label={getLabel()}>
      <Menu items={entries} onAction={(key) => onAction(key, targetRef.current)} />
    </ContextMenu>
  );
  return { controller, targetProps, menu };
}
