'use client';

import {
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { mergeProps, useFocusRing, useHover } from '../../primitives/index.js';
import { getOwnerDocument } from '../../utils/owner-window.js';
import {
  ContextMenu,
  type MenuController,
  useContextMenuTarget,
  useMenuController,
  useMenuControllerState,
} from '../context-menu/context-menu.js';
import { Link, linkTextHookProps } from '../link/link.js';
import { Menu, type MenuItemEntry } from '../menu/menu.js';
import { TextMatch } from '../text-match/text-match.js';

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

/**
 * Whether a primary press is down on the link, from its pointer down until the pointer comes up
 * anywhere. Chromium starts no text selection from a press on a focusable element, so the link
 * leaves the focus order while pressed: a drag that starts on it selects its text.
 */
function usePrimaryPress() {
  const [element, setElement] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!element) return undefined;
    const owner = getOwnerDocument(element);
    const release = () => setElement(null);
    owner.addEventListener('pointerup', release, true);
    owner.addEventListener('pointercancel', release, true);
    return () => {
      owner.removeEventListener('pointerup', release, true);
      owner.removeEventListener('pointercancel', release, true);
    };
  }, [element]);
  return { isPressed: element !== null, press: setElement };
}

/**
 * Opens the menu on a click that is not the end of a drag and leaves no text selected in the link,
 * focusing the link first so that closing the menu returns there.
 */
function useClickOpens(controller: MenuController) {
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const { isPressed, press } = usePrimaryPress();
  const props = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const isPrimary = event.button === 0;
      pressStart.current = isPrimary ? { x: event.clientX, y: event.clientY } : null;
      if (isPrimary && event.pointerType !== 'touch') press(event.currentTarget);
    },
    onClick(event: MouseEvent<HTMLElement>) {
      const start = pressStart.current;
      pressStart.current = null;
      const at = { x: event.clientX, y: event.clientY };
      const moved = start ? Math.hypot(at.x - start.x, at.y - start.y) > clickTolerance : false;
      if (moved || hasSelectionIn(event.currentTarget)) return;
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      controller.open(at);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key !== 'Enter' || event.defaultPrevented) return;
      event.preventDefault();
      controller.open(event.currentTarget);
    },
  };
  return { props, tabIndex: isPressed ? undefined : 0 };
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
  const click = useClickOpens(controller);
  const label = menuLabel ?? text;
  return (
    <>
      <span {...slotProps} {...targetProps}>
        <span
          {...mergeProps(focusProps, hoverProps, click.props)}
          {...linkTextHookProps({ isHovered, isFocusVisible })}
          role="link"
          tabIndex={click.tabIndex}
          aria-haspopup="menu"
          aria-expanded={isOpen}
        >
          <TextMatch>{text}</TextMatch>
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
          <TextMatch>{props.text}</TextMatch>
        </Link>
      ) : (
        <TextMatch>{props.text}</TextMatch>
      )}
    </span>
  );
}
