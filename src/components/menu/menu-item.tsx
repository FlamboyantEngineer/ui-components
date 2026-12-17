'use client';

import { type ComponentPropsWithRef, type ReactNode, useContext } from 'react';
import { useDataSlotHooks } from '../../core/data-slot-names.js';
import type { PressEventProps, SelectionProps } from '../../core/events.js';
import { CheckGlyph, ChevronLeftGlyph, ChevronRightGlyph } from '../../core/glyphs.js';
import { mergeClassNames } from '../../core/hooks.js';
import type {
  BaseProps,
  Key,
  RefProps,
  SelectableState,
  SelectionMode,
  Tone,
} from '../../core/props.js';
import { Glyph } from '../../core/provider.js';
import {
  Header,
  KeyboardContext,
  MenuItem as AriaMenuItem,
  MenuSection as AriaMenuSection,
  useLocale,
} from '../../primitives/index.js';
import { toCollectionSelectionProps } from '../../utils/collection-selection.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { keyCollectionChildren } from '../../utils/key-collection-children.js';
import { toCollectionItemKey } from '../../utils/to-collection-key.js';
import { Icon, type IconSource, toIconProps } from '../icon/icon.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { Separator } from '../separator/separator.js';
import { Shortcut, type ShortcutProps } from '../shortcut/shortcut.js';
import { MenuFlowContext, MenuSizeContext } from './menu-context.js';
import { menuItemHooks, menuSectionHooks, menuSeparatorHooks } from './menu-hooks.js';

/** Emphasis of a menu item: `danger` marks a destructive action. */
export type MenuItemTone = Extract<Tone, 'neutral' | 'danger'>;

/** The state a menu item hands to custom content (`children` as a function). */
export interface MenuItemRenderState extends SelectableState {
  /** The selection of the menu or section the item belongs to. */
  selectionMode: SelectionMode;
  /** The item opens a submenu. */
  hasSubmenu: boolean;
  /** Its submenu is open. */
  isOpen: boolean;
}

export interface MenuItemProps
  extends RefProps<HTMLDivElement>, Omit<BaseProps, 'id'>, PressEventProps {
  /** Identifies the item in `onAction`, selections and `disabledKeys`. */
  id?: Key | undefined;
  /** Makes the item a link to this URL, navigated through the provider's `navigate` when set. */
  href?: string | undefined;
  /** The label, or a render function for custom content that replaces the default layout. */
  children?: ReactNode | ((state: MenuItemRenderState) => ReactNode);
  /** The text used for type-to-select. Defaults to the label when it is a string. */
  textValue?: string | undefined;
  /** Names the item when its content does not. */
  'aria-label'?: string | undefined;
  /** Called when the item is activated. */
  onAction?: (() => void) | undefined;
  /** Whether activating the item closes the menu. Defaults to the menu's setting. */
  shouldCloseOnSelect?: boolean | undefined;
  /** Drawn before the label. */
  icon?: IconSource;
  /** Secondary text after the label. */
  description?: ReactNode;
  /** A keyboard chord shown after the label. */
  shortcut?: ShortcutProps['chord'] | undefined;
  /**
   * Non-interactive content at the row's trailing edge, after the shortcut and before the submenu
   * arrow, such as a count `Badge`. Its text joins the item's accessible name.
   */
  trailing?: ReactNode;
  /** Defaults to `neutral`. */
  tone?: MenuItemTone | undefined;
  /** Starts the label where an icon's label would start, for a row without an icon (shadcn/ui's `inset`). */
  inset?: boolean | undefined;
  /** Keeps the item visible but out of reach. */
  isDisabled?: boolean | undefined;
  /** Keeps a disabled item in keyboard navigation, with `aria-disabled="true"`, refusing activation. */
  focusableWhenDisabled?: boolean | undefined;
  /** Draws a busy indicator instead of the icon and refuses activation. */
  isPending?: boolean | undefined;
  /**
   * Makes the item a check item of its own (`menuitemcheckbox`), checked while true, in a menu or
   * section without selection. Activating it calls `onAction`, for the caller to flip it.
   */
  isSelected?: boolean | undefined;
}

export interface MenuSectionProps
  extends RefProps<HTMLElement>, Omit<BaseProps, 'id'>, Omit<SelectionProps, 'disabledKeys'> {
  /** Identifies the section among the menu's entries. */
  id?: Key | undefined;
  /** A heading drawn above the section's items, which also names the group. */
  title?: ReactNode;
  /**
   * Info text drawn in the heading after the title, such as what the section's choices trade. It
   * wraps, takes no focus and joins the group's name.
   */
  description?: ReactNode;
  /** Names the group when it has no `title`. */
  'aria-label'?: string | undefined;
  /** Starts the title where an icon item's label starts (shadcn/ui's `inset` label). */
  inset?: boolean | undefined;
  /** Whether activating one of its items closes the menu. Defaults to the menu's setting. */
  shouldCloseOnSelect?: boolean | undefined;
  children?: ReactNode;
}

export type MenuSeparatorProps = RefProps<HTMLElement> & Omit<BaseProps, 'id'>;

interface MenuItemContentProps extends Pick<
  MenuItemProps,
  'icon' | 'description' | 'shortcut' | 'trailing'
> {
  state: MenuItemRenderState;
  /** Draws the check slot: the item belongs to a selection or is a check item of its own. */
  hasCheck: boolean;
  isPending: boolean;
  children: ReactNode;
}

type ItemDomProps = ComponentPropsWithRef<'div'> | ComponentPropsWithRef<'a'>;

/** What the item states itself, over the building block's state. */
interface OwnItemState {
  /** A focusable disabled item, which is enabled for the building block. */
  focusableDisabled: boolean;
  /** A check item's own state, which applies only outside a selection. */
  isSelected: boolean | undefined;
}

/** A check item's own state: a selection, where there is one, owns the check instead. */
function toOwnCheck(isSelected: boolean | undefined, selectionMode: SelectionMode) {
  return selectionMode === 'none' ? isSelected : undefined;
}

/**
 * The building block's item state, narrowed to the states the library publishes, with the
 * disabled and checked states the item holds itself.
 */
function toRenderState(state: MenuItemRenderState, own: OwnItemState): MenuItemRenderState {
  const { isHovered, isFocused, isFocusVisible, isPressed } = state;
  const { selectionMode, hasSubmenu, isOpen } = state;
  return {
    isHovered,
    isFocused,
    isFocusVisible,
    isPressed,
    isSelected: toOwnCheck(own.isSelected, selectionMode) ?? state.isSelected,
    isDisabled: own.focusableDisabled || state.isDisabled,
    selectionMode,
    hasSubmenu,
    isOpen,
  };
}

/**
 * Draws the row itself where the building block's row will not do: a check item of its own takes
 * `menuitemcheckbox`, `aria-checked` and `data-selected`, since React Aria knows check items only
 * inside a selection; a focusable disabled item drops its activation handlers. Neither is a link.
 */
function createRowRender(own: OwnItemState) {
  if (own.isSelected === undefined && !own.focusableDisabled) return undefined;
  return (domProps: ItemDomProps, state: { selectionMode: SelectionMode }) => {
    const checked = toOwnCheck(own.isSelected, state.selectionMode);
    const row =
      checked === undefined
        ? domProps
        : {
            ...domProps,
            role: 'menuitemcheckbox',
            'aria-checked': checked,
            'data-selected': checked || undefined,
          };
    if (own.focusableDisabled) return renderFocusableDisabled(row);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria's menu item hands DOM props for the div this branch renders
    return <div {...(row as ComponentPropsWithRef<'div'>)} />;
  };
}

/**
 * Draws a focusable disabled item. The building block keeps it enabled so arrow keys, Home, End,
 * type-to-select and hover still reach it (React Aria skips disabled items), so the row states
 * `aria-disabled` itself and drops the handlers that would press, select or activate it. Enter and
 * Space are refused without stopping them, so a search field's simulated key reports them cancelled.
 */
function renderFocusableDisabled(domProps: ItemDomProps) {
  // Without `href` the building block draws a `<div>`.
  const {
    onPointerDown: _onPointerDown,
    onPointerUp: _onPointerUp,
    onMouseDown: _onMouseDown,
    onClick: _onClick,
    onKeyDown,
    ...props
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React Aria's menu item hands DOM props for the div this branch renders
  } = domProps as ComponentPropsWithRef<'div'>;
  return (
    <div
      {...props}
      aria-disabled="true"
      data-disabled="true"
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') event.preventDefault();
        else onKeyDown?.(event);
      }}
    />
  );
}

/**
 * The default row layout. The row is named by its text, so each part sits in plain elements
 * separated by spaces and its accessible name holds everything it shows.
 */
function MenuItemContent({
  state,
  hasCheck,
  icon,
  description,
  shortcut,
  trailing,
  isPending,
  children,
}: MenuItemContentProps) {
  const itemHooks = useDataSlotHooks(menuItemHooks);
  const size = useContext(MenuSizeContext);
  const { direction } = useLocale();
  // The chevron points to the side its submenu opens on: the reading end, or the start when the
  // menu has no room there.
  const pointsLeft = (direction === 'rtl') !== (useContext(MenuFlowContext) === 'start');
  const iconBox = icon ? (
    <Icon {...toIconProps(icon)} size={size} className={itemHooks.slotClass('icon')} />
  ) : null;
  return (
    <>
      {!hasCheck ? null : (
        <span {...itemHooks.slot('check')} aria-hidden="true">
          {state.isSelected ? <Glyph icon={CheckGlyph} /> : null}
        </span>
      )}
      {isPending ? <Spinner size="sm" className={itemHooks.slotClass('spinner')} /> : iconBox}
      <span {...itemHooks.slot('label')}>{children}</span>
      {isEmptyNode(description) ? null : (
        <>
          {' '}
          <span {...itemHooks.slot('description')}>{description}</span>
        </>
      )}
      {shortcut ? (
        // The chord is part of the row's text, so it must not also become its description.
        <KeyboardContext value={null}>
          {' '}
          <Shortcut chord={shortcut} {...itemHooks.slot('shortcut')} />
        </KeyboardContext>
      ) : null}
      {isEmptyNode(trailing) ? null : (
        <>
          {' '}
          <span {...itemHooks.slot('trailing')}>{trailing}</span>
        </>
      )}
      {state.hasSubmenu ? (
        <Glyph
          icon={pointsLeft ? ChevronLeftGlyph : ChevronRightGlyph}
          className={itemHooks.slotClass('submenu-indicator')}
        />
      ) : null}
    </>
  );
}

/** One menu row: selection check, icon, label, description, shortcut, trailing content and submenu arrow. */
export function MenuItem({
  id,
  children,
  icon,
  description,
  shortcut,
  trailing,
  tone = 'neutral',
  isPending = false,
  inset = false,
  isDisabled = false,
  focusableWhenDisabled = false,
  isSelected,
  textValue,
  className,
  href,
  ...rest
}: MenuItemProps) {
  const itemHooks = useDataSlotHooks(menuItemHooks);
  const own = { focusableDisabled: isDisabled && focusableWhenDisabled && !isPending, isSelected };
  const render = createRowRender(own);
  return (
    <AriaMenuItem
      {...rest}
      {...(render ? { render } : { href })}
      id={toCollectionItemKey(id)}
      {...itemHooks.root({ className, props: rest, data: { tone, pending: isPending, inset } })}
      textValue={textValue ?? (typeof children === 'string' ? children : undefined)}
      isDisabled={isPending || (isDisabled && !own.focusableDisabled) || undefined}
    >
      {(ariaState) => {
        const state = toRenderState(ariaState, own);
        if (typeof children === 'function') return children(state);
        const isCheckItem = toOwnCheck(isSelected, state.selectionMode) !== undefined;
        return (
          <MenuItemContent
            state={state}
            hasCheck={isCheckItem || state.selectionMode !== 'none'}
            icon={icon}
            description={description}
            shortcut={shortcut}
            trailing={trailing}
            isPending={isPending}
          >
            {children}
          </MenuItemContent>
        );
      }}
    </AriaMenuItem>
  );
}

/** A group of menu items with an optional heading and its own selection mode. */
export function MenuSection({
  id,
  title,
  description,
  children,
  className,
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
  inset = false,
  ...rest
}: MenuSectionProps) {
  const sectionHooks = useDataSlotHooks(menuSectionHooks);
  return (
    <AriaMenuSection
      {...rest}
      id={toCollectionItemKey(id)}
      {...sectionHooks.root({ className, props: rest })}
      {...toCollectionSelectionProps({ selectedKeys, defaultSelectedKeys, onSelectionChange })}
    >
      {isEmptyNode(title) && isEmptyNode(description) ? null : (
        <Header {...sectionHooks.slot('header', { inset })}>
          {title}
          {isEmptyNode(description) ? null : (
            <>
              {isEmptyNode(title) ? null : ' '}
              <span {...sectionHooks.slot('description')}>{description}</span>
            </>
          )}
        </Header>
      )}
      {keyCollectionChildren(children)}
    </AriaMenuSection>
  );
}

/** A rule between menu items or sections: a `Separator` with the menu's hook. */
export function MenuSeparator({ className, ...rest }: MenuSeparatorProps) {
  const separatorHooks = useDataSlotHooks(menuSeparatorHooks);
  return (
    <Separator
      data-slot={separatorHooks.dataSlot('root')}
      {...rest}
      className={mergeClassNames(separatorHooks.className, className)}
    />
  );
}
