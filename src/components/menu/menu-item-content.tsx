'use client';

import { type ReactNode, useContext } from 'react';
import { useDataSlotHooks } from '../../core/data-slot-names.js';
import {
  CheckGlyph,
  ChevronLeftGlyph,
  ChevronRightGlyph,
  ExternalLinkGlyph,
} from '../../core/glyphs.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { KeyboardContext, useLocale } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { Shortcut } from '../shortcut/shortcut.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { MenuFlowContext, MenuSizeContext } from './menu-context.js';
import { menuItemHooks } from './menu-hooks.js';
import type { MenuItemProps, MenuItemRenderState } from './menu-item.js';

interface MenuItemContentProps extends Pick<
  MenuItemProps,
  'icon' | 'description' | 'shortcut' | 'trailing'
> {
  state: MenuItemRenderState;
  /** Draws the check slot: the item belongs to a selection or is a check item of its own. */
  hasCheck: boolean;
  isPending: boolean;
  /** The row is a link that opens a new tab. */
  opensNewTab: boolean;
  children: ReactNode;
}

/**
 * The default row layout. The row is named by its text, so each part sits in plain elements
 * separated by spaces and its accessible name holds everything it shows.
 */
export function MenuItemContent({
  state,
  hasCheck,
  icon,
  description,
  shortcut,
  trailing,
  isPending,
  opensNewTab,
  children,
}: MenuItemContentProps) {
  const strings = useText(commonStrings);
  const itemHooks = useDataSlotHooks(menuItemHooks);
  const size = useContext(MenuSizeContext);
  const { direction } = useLocale();
  // The chevron points to the side its submenu opens on: the reading end, or the start when the
  // menu has no room there.
  const pointsLeft = (direction === 'rtl') !== (useContext(MenuFlowContext) === 'start');
  const iconBox = icon ? (
    <Icon {...toIconProps(icon)} size={size} className={itemHooks.slotClass('icon')} />
  ) : null;
  const end = trailing ?? (opensNewTab ? <Icon icon={ExternalLinkGlyph} size={size} /> : null);
  return (
    <>
      {!hasCheck ? null : (
        <span {...itemHooks.slot('check')} aria-hidden="true">
          {state.isSelected ? <Glyph icon={CheckGlyph} /> : null}
        </span>
      )}
      {isPending ? <Spinner size="sm" className={itemHooks.slotClass('spinner')} /> : iconBox}
      <span {...itemHooks.slot('label')}>
        {children}
        {opensNewTab ? (
          <>
            {' '}
            <VisuallyHidden as="span">{strings.opensInNewTab}</VisuallyHidden>
          </>
        ) : null}
      </span>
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
      {isEmptyNode(end) ? null : (
        <>
          {' '}
          <span {...itemHooks.slot('trailing')}>{end}</span>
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
