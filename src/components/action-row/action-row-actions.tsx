'use client';

import { type ReactNode, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { pickDataAttributes } from '../../core/hooks.js';
import type { ControlSize } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Toolbar } from '../../primitives/index.js';
import { mergeRefs } from '../../utils/merge-props.js';
import { toOverflowMenuEntry } from '../../utils/overflow-menu-entry.js';
import { renderCaretKeyToolbar } from '../../utils/toolbar-caret-keys.js';
import { useOverflowFocus } from '../../utils/use-overflow-focus.js';
import { useOverflowItems } from '../../utils/use-overflow-items.js';
import { Button, type ButtonCommandProps } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import {
  Menu,
  type MenuEntry,
  type MenuItemEntry,
  MenuPopover,
  type MenuSize,
  MenuTrigger,
} from '../menu/menu.js';
import { type ActionRowAction, toActionKey } from './action-row-action.js';
import { actionRowHooks as hooks } from './action-row-hooks.js';
import { type ActionPress, useActionPending } from './use-action-pending.js';

interface ActionRowActionsProps extends Pick<AriaLabellingProps, 'aria-label' | 'aria-labelledby'> {
  actions: readonly ActionRowAction[];
  size: ControlSize;
  /** Draws the actions as one toolbar. */
  isToolbar: boolean;
  /** Collapses the actions that do not fit into a "more" menu. */
  isCollapsing: boolean;
}

const focusSelectors = {
  item: `.${hooks.slotClass('action')}`,
  overflow: `.${hooks.slotClass('overflow')} button`,
};

/** An action without a menu presses and states its own popup; a menu trigger leaves both to the menu. */
function toPressProps(
  action: ActionRowAction,
  press: ActionPress,
  hasMenu: boolean,
): Partial<ButtonCommandProps> {
  if (hasMenu) return {};
  return {
    'aria-expanded': action.isExpanded,
    'aria-haspopup': action['aria-haspopup'],
    onPress: press.onPress,
  };
}

/**
 * The action's menu, opened by its button (with the button's tooltip) at the button's end. Every
 * action has one, disabled while it has no entries, so the button keeps its element as entries
 * arrive and leave.
 */
function ActionRowMenu({
  action,
  size,
  hasMenu,
  isLocked,
  children,
}: {
  action: ActionRowAction;
  size: ControlSize;
  hasMenu: boolean;
  /** The action is disabled or pending: its menu does not open, and an open one closes. */
  isLocked: boolean;
  children: ReactNode;
}) {
  const menuSize: MenuSize = size === 'xs' ? 'sm' : size;
  return (
    <MenuTrigger isDisabled={!hasMenu || isLocked}>
      {children}
      <MenuPopover placement="bottom end">
        <Menu items={action.items} onAction={action.onAction} size={menuSize} />
      </MenuPopover>
    </MenuTrigger>
  );
}

/** An action's ref and toggle state, which report `aria-pressed` either way once set. */
function toActionButtonProps(action: ActionRowAction): Partial<ButtonCommandProps> {
  if (action.isSelected === undefined) return { ref: action.ref };
  return { ref: action.ref, isSelected: action.isSelected, 'aria-pressed': action.isSelected };
}

function ActionRowButton({
  action,
  press,
  size,
}: {
  action: ActionRowAction;
  press: ActionPress;
  size: ControlSize;
}) {
  const { icon, label, pendingLabel } = action;
  const hasMenu = Boolean(action.items?.length);
  const button = (
    <Button
      {...pickDataAttributes(action)}
      {...hooks.slot('action')}
      {...toActionButtonProps(action)}
      {...toPressProps(action, press, hasMenu)}
      icon={icon}
      label={label}
      size={size}
      isDisabled={action.isDisabled}
      // A disabled action that explains itself in its tooltip stays focusable so the reason can be read.
      focusableWhenDisabled={action.tooltip !== undefined}
      isPending={press.isPending}
      pendingLabel={pendingLabel}
      aria-controls={action['aria-controls']}
      // A tooltip that only repeats the label names the button already, so it describes nothing.
      tooltip={action.tooltip ?? label}
    />
  );
  return (
    <ActionRowMenu
      action={action}
      size={size}
      hasMenu={hasMenu}
      isLocked={Boolean(action.isDisabled || press.isPending)}
    >
      {button}
    </ActionRowMenu>
  );
}

/**
 * An action's menu entries with each item bound to that action: choosing one calls the item's own
 * `onAction` and the action's `onAction` with the item's `id`, in sections and submenus too. Ids
 * are unique only within one action's menu, so the overflow menu cannot find the owner by id.
 */
function bindMenuEntries(entries: readonly MenuEntry[], action: ActionRowAction): MenuEntry[] {
  return entries.map((entry) => {
    if (entry.type === 'separator') return entry;
    if (entry.type === 'section') return { ...entry, items: bindMenuEntries(entry.items, action) };
    if (entry.items?.length) return { ...entry, items: bindMenuEntries(entry.items, action) };
    return {
      ...entry,
      onAction: () => {
        entry.onAction?.();
        action.onAction?.(entry.id);
      },
    };
  });
}

/** A hidden action as an overflow menu entry: a press, or a submenu of its own menu. */
function toMenuEntry({ action, key, press }: KeyedAction): MenuItemEntry {
  const { icon, label, isDisabled, isSelected } = action;
  const { isPending, onPress } = press;
  if (action.items?.length)
    return {
      id: key,
      label,
      icon,
      isDisabled,
      isPending,
      items: bindMenuEntries(action.items, action),
    };
  // A toggle action stays a toggle: a check item of its own, checked while it is on.
  return toOverflowMenuEntry({ id: key, label, icon, isDisabled, isPending, isSelected, onPress });
}

interface KeyedAction {
  action: ActionRowAction;
  key: string;
  press: ActionPress;
}

/** The menu of the actions that do not fit, at the end of the row. */
function OverflowMenu({ keyed, size }: { keyed: readonly KeyedAction[]; size: ControlSize }) {
  const strings = useText(commonStrings);
  return (
    <div {...hooks.slot('overflow')}>
      <DropdownMenu
        iconOnly
        size={size}
        placement="bottom end"
        label={strings.moreItems(keyed.length)}
        items={keyed.map((entry) => toMenuEntry(entry))}
      />
    </div>
  );
}

const readPriority = (action: ActionRowAction) => action.priority ?? 0;

/**
 * The actions slot: the buttons, optionally as one toolbar, optionally keeping only the
 * actions that fit and listing the others in a "more" menu at the end.
 */
export function ActionRowActions({
  actions,
  size,
  isToolbar,
  isCollapsing,
  ...labels
}: ActionRowActionsProps) {
  const { containerRef, visibleItems, hiddenItems } = useOverflowItems({
    items: isCollapsing ? actions : [],
    getKey: toActionKey,
    getPriority: readPriority,
  });
  const focusRef = useOverflowFocus(focusSelectors);
  const toPress = useActionPending();
  const toKeyed = (action: ActionRowAction): KeyedAction => {
    const key = toActionKey(action);
    return { action, key, press: toPress(action, key) };
  };
  const shown = (isCollapsing ? visibleItems : actions).map(toKeyed);
  const children = (
    <>
      {shown.map(({ action, key, press }) => (
        <ActionRowButton key={key} action={action} press={press} size={size} />
      ))}
      {isCollapsing && hiddenItems.length > 0 ? (
        <OverflowMenu keyed={hiddenItems.map(toKeyed)} size={size} />
      ) : null}
    </>
  );
  const ref = useMemo(
    () => (isCollapsing ? mergeRefs(containerRef, focusRef) : focusRef),
    [isCollapsing, containerRef, focusRef],
  );
  if (isToolbar) {
    return (
      <Toolbar
        {...labels}
        ref={ref}
        className={hooks.slotClass('actions')}
        render={renderCaretKeyToolbar}
      >
        {children}
      </Toolbar>
    );
  }
  return (
    <div ref={ref} {...hooks.slot('actions')}>
      {children}
    </div>
  );
}
