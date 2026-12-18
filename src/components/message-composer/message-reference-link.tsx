'use client';

import {
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useRef,
} from 'react';
import { mergeProps, useFocusRing, useHover } from '../../primitives/index.js';
import {
  ContextMenu,
  type MenuController,
  useContextMenuTarget,
  useMenuController,
  useMenuControllerState,
} from '../context-menu/context-menu.js';
import { Link, linkTextHookProps } from '../link/link.js';
import { Menu, type MenuItemEntry } from '../menu/menu.js';

/** How far a pointer may travel between press and release and still count as a click, in pixels. */
const clickTolerance = 4;

interface ReferenceTextLinkProps {
  /** The reference's text, which the link shows and which names its menu without `menuLabel`. */
  text: string;
  /** The label's destination: followed as an ordinary link when there is no menu. */
  href: string | undefined;
  isExternal: boolean | undefined;
  /** The menu's items, the reference's links: without any, there is no menu. */
  entries: readonly MenuItemEntry[];
  menuLabel: string | undefined;
  /** The `content` slot's hook props, which the text's element takes. */
  slotProps: HTMLAttributes<HTMLSpanElement>;
}

/** Whether the document's selection covers some of `element`, as after dragging across its text. */
function hasSelectionIn(element: Element): boolean {
  const selection = element.ownerDocument.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return false;
  return selection.getRangeAt(0).intersectsNode(element);
}

/** Opens the menu on a click that is not the end of a drag and leaves no text selected in the link. */
function useClickOpens(controller: MenuController) {
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      pressStart.current = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
    },
    onClick(event: MouseEvent<HTMLElement>) {
      const start = pressStart.current;
      pressStart.current = null;
      const at = { x: event.clientX, y: event.clientY };
      const moved = start ? Math.hypot(at.x - start.x, at.y - start.y) > clickTolerance : false;
      if (moved || hasSelectionIn(event.currentTarget)) return;
      event.preventDefault();
      controller.open(at);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key !== 'Enter' || event.defaultPrevented) return;
      event.preventDefault();
      controller.open(event.currentTarget);
    },
  };
}

/**
 * The text of a `link` reference with a menu: a link whose click, Enter, secondary click, long touch,
 * Shift+F10 or Context Menu key opens the menu of its links. It is no pressable control, so a drag
 * across it selects its text; a click that ends a drag, or leaves text selected in it, opens nothing.
 */
function MenuTextLink({
  text,
  entries,
  menuLabel,
  slotProps,
}: Omit<ReferenceTextLinkProps, 'href' | 'isExternal'>) {
  const controller = useMenuController();
  const { isOpen } = useMenuControllerState(controller);
  const targetRef = useRef<HTMLElement | null>(null);
  const targetProps = useContextMenuTarget({ controller, isDisabled: false, own: {}, targetRef });
  const { focusProps, isFocusVisible } = useFocusRing();
  const { hoverProps, isHovered } = useHover({});
  const clickProps = useClickOpens(controller);
  const label = menuLabel ?? text;
  return (
    <>
      <span {...slotProps} {...targetProps}>
        <span
          {...mergeProps(focusProps, hoverProps, clickProps)}
          {...linkTextHookProps({ isHovered, isFocusVisible })}
          role="link"
          tabIndex={0}
          aria-haspopup="menu"
          aria-expanded={isOpen}
        >
          {text}
        </span>
      </span>
      <ContextMenu controller={controller} triggerRef={targetRef} aria-label={label}>
        <Menu aria-label={label} items={entries} />
      </ContextMenu>
    </>
  );
}

/**
 * A `link` reference's text, as an ordinary link in the theme's link style: with links, one that
 * opens their menu; without, one to `href`, or plain text without either.
 */
export function ReferenceTextLink({ href, isExternal, ...props }: ReferenceTextLinkProps) {
  if (props.entries.length > 0) return <MenuTextLink {...props} />;
  return (
    <span {...props.slotProps}>
      {href ? (
        <Link href={href} isExternal={isExternal}>
          {props.text}
        </Link>
      ) : (
        props.text
      )}
    </span>
  );
}
