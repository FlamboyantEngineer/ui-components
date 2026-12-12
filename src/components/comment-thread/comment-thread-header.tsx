'use client';

import { type MouseEvent, type ReactNode, type RefCallback, useRef } from 'react';
import { CheckGlyph, CloseGlyph, UndoGlyph } from '../../core/glyphs.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { Focusable } from '../../primitives/index.js';
import { nodeOf } from '../../utils/is-element.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { isInteractiveTarget } from '../../utils/is-interactive-target.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Attribution } from '../attribution/attribution.js';
import type { AvatarIdentity } from '../avatar/avatar.js';
import { Badge } from '../badge/badge.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { ExpandToggle } from '../expand-toggle/expand-toggle.js';
import type { MenuEntry } from '../menu/menu.js';
import { Tooltip } from '../tooltip/tooltip.js';
import { UserIdentity } from '../user-identity/user-identity.js';
import type { ThreadExpansion } from './comment-thread-expansion.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';
import {
  createCommentMenu,
  type FirstCommentMenu,
  type FirstCommentMenuStore,
  useFirstCommentMenu,
} from './first-comment-menu.js';

/** What the header shows and does. */
interface CommentThreadHeaderProps {
  quote: ReactNode;
  isResolved: boolean;
  /** Resolves or reopens, when the thread offers it. */
  onToggle: (() => void) | null;
  isPending: boolean;
  iconOnly: boolean | undefined;
  statusIconOnly: boolean | undefined;
  /** Reopen is an entry of the header menu, not a button, while the thread is resolved. */
  resolveInMenu: boolean | undefined;
  /** The caller's controls after the resolve button. */
  headerActions: ReactNode;
  /** The caller's entries of the header menu. */
  menuItems: readonly MenuEntry[] | undefined;
  onAction: ((key: Key) => void) | undefined;
  /** The opening comment's menu, moved here. */
  firstMenu: FirstCommentMenuStore | null;
  onClose: (() => void) | undefined;
  /** Who starts the thread, and when: shown while it has no comments. */
  author: AvatarIdentity | undefined;
  time: string | null | undefined;
  hasComments: boolean;
  /** The expansion of a collapsible thread, or `null`. */
  expansion: ThreadExpansion | null;
}

/**
 * A click on a collapsible thread's quote toggles it, unless it lands on a link or another control
 * in the quote, or ends a text selection.
 */
function toggleFromQuote(event: MouseEvent<HTMLElement>, toggle: () => void) {
  const { target, currentTarget } = event;
  // React also bubbles clicks from a mention's preview portal back to the quote.
  if (!currentTarget.contains(nodeOf(target))) return;
  if (event.defaultPrevented || isInteractiveTarget(target, currentTarget)) return;
  const selection = currentTarget.ownerDocument.getSelection();
  if (selection && !selection.isCollapsed && currentTarget.contains(selection.anchorNode)) return;
  toggle();
}

/** The quote; a collapsible thread's toggles the thread on a click (the toggle beside it is the keyboard way). */
function Quote({ quote, expansion }: Pick<CommentThreadHeaderProps, 'quote' | 'expansion'>) {
  if (isEmptyNode(quote)) return null;
  if (!expansion) return <blockquote {...hooks.slot('quote')}>{quote}</blockquote>;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a pointer shortcut; the ExpandToggle beside it is the keyboard control
    <blockquote
      {...hooks.slot('quote', { toggles: true })}
      onClick={(event) => toggleFromQuote(event, expansion.toggle)}
    >
      {quote}
    </blockquote>
  );
}

const reopenKey = 'reopen';

/**
 * The Resolved state chip: a text badge, or an icon-only one named by its label, focusable so the
 * tooltip that shows the label reaches keyboard readers too. It is an image, not a button.
 */
function ResolvedStatus({ iconOnly }: { iconOnly: boolean | undefined }) {
  const strings = useText(commonStrings, contentStrings);
  if (!iconOnly) {
    return (
      <Badge tone="success" size="sm" className={hooks.slotClass('status')}>
        {strings.resolved}
      </Badge>
    );
  }
  return (
    <Tooltip content={strings.resolved}>
      <Focusable>
        <span
          {...hooks.slot('status', { iconOnly: true })}
          role="img"
          aria-label={strings.resolved}
          aria-describedby=""
          tabIndex={0}
        >
          <Badge tone="success" size="sm" startIcon={CheckGlyph} aria-hidden>
            {null}
          </Badge>
        </span>
      </Focusable>
    </Tooltip>
  );
}

/** The header menu combines the opening comment's entries, Reopen and the thread's own entries. */
function HeaderMenu({
  menuItems,
  onAction,
  opening,
  reopen,
  isPending,
  handoverRef,
}: Pick<CommentThreadHeaderProps, 'menuItems' | 'onAction' | 'isPending'> & {
  opening: FirstCommentMenu | null;
  reopen: (() => void) | null;
  handoverRef: RefCallback<HTMLElement>;
}) {
  const strings = useText(commonStrings, contentStrings);
  const menuRef = useMergedRefs(opening?.menuRef, handoverRef);
  const thread = createCommentMenu(menuItems, onAction, 'thread');
  const items = [
    ...(opening?.entries ?? []),
    ...(reopen
      ? [{ id: reopenKey, label: strings.reopen, icon: UndoGlyph, isPending, ref: handoverRef }]
      : []),
    ...thread.entries,
  ];
  // Neither a replaced opener nor a reappearing menu inherits a focused action.
  const [isOpen, onOpenChange] = useStateFor(items.length === 0 ? null : opening?.menuRef, false);
  if (items.length === 0) return null;
  return (
    <DropdownMenu
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      ref={menuRef}
      label={strings.moreActions}
      iconOnly
      size="sm"
      placement="bottom end"
      className={hooks.slotClass('menu')}
      items={items}
      onAction={(key) => {
        if (key === reopenKey) reopen?.();
        else if (!thread.run(key)) opening?.run(key);
      }}
    />
  );
}

/** The resolve or reopen button. */
function ResolveButton({
  isResolved,
  onToggle,
  isPending,
  iconOnly,
  ref,
}: Pick<CommentThreadHeaderProps, 'isResolved' | 'isPending' | 'iconOnly'> & {
  onToggle: () => void;
  ref: RefCallback<HTMLButtonElement>;
}) {
  const strings = useText(commonStrings, contentStrings);
  const label = isResolved ? strings.reopen : strings.resolve;
  const icon = isResolved ? UndoGlyph : CheckGlyph;
  return (
    <Button
      ref={ref}
      variant="ghost"
      size="sm"
      className={hooks.slotClass('resolve')}
      onPress={onToggle}
      isPending={isPending}
      {...(iconOnly ? { icon, label, tooltip: label } : { startIcon: icon, children: label })}
    />
  );
}

/** Whether the header has anything to show. */
function hasContent(
  props: CommentThreadHeaderProps,
  showsAuthor: boolean,
  opening: FirstCommentMenu | null,
): boolean {
  const { quote, isResolved, onToggle, headerActions, menuItems = [], onClose } = props;
  return (
    props.expansion !== null ||
    !isEmptyNode(quote) ||
    isResolved ||
    onToggle !== null ||
    !isEmptyNode(headerActions) ||
    menuItems.length > 0 ||
    opening !== null ||
    onClose !== undefined ||
    showsAuthor
  );
}

/**
 * The thread's header: the author of a thread with no comments yet, the quote, the resolved chip,
 * the resolve button, the caller's controls, the header menu and the close button.
 */
export function CommentThreadHeader(props: CommentThreadHeaderProps) {
  const { quote, isResolved, onToggle, headerActions, author, onClose } = props;
  const strings = useText(commonStrings, contentStrings);
  const opening = useFirstCommentMenu(props.firstMenu, props.expansion);
  const headerRef = useRef<HTMLDivElement>(null);
  // Reopening may remove both the focused menu item and its trigger.
  const handoverRef = useFocusHandover<HTMLElement>(
    () =>
      headerRef.current?.querySelector<HTMLElement>(`.${hooks.slotClass('menu')}`) ??
      headerRef.current?.querySelector<HTMLElement>(`.${hooks.slotClass('resolve')}`),
  );
  // Resolve moving into the header menu takes focus to the menu's button.
  const resolveRef = useFocusHandover<HTMLButtonElement>((header) =>
    header?.querySelector<HTMLElement>(`.${hooks.slotClass('menu')}`),
  );
  const showsAuthor = author !== undefined && !props.hasComments;
  if (!hasContent(props, showsAuthor, opening)) return null;
  const isReopenInMenu = props.resolveInMenu === true && isResolved && onToggle !== null;
  return (
    <div ref={headerRef} {...hooks.slot('header')}>
      {author && showsAuthor ? (
        <UserIdentity
          {...author}
          size="sm"
          className={hooks.slotClass('author')}
          description={props.time ? <Attribution time={props.time} /> : undefined}
        />
      ) : null}
      {props.expansion ? (
        <ExpandToggle
          className={hooks.slotClass('expand')}
          isExpanded={props.expansion.isExpanded}
          onExpandedChange={props.expansion.toggle}
          aria-controls={props.expansion.bodyId}
        />
      ) : null}
      <Quote quote={quote} expansion={props.expansion} />
      {isResolved ? <ResolvedStatus iconOnly={props.statusIconOnly} /> : null}
      {onToggle && !isReopenInMenu ? (
        <ResolveButton {...props} onToggle={onToggle} ref={resolveRef} />
      ) : null}
      {isEmptyNode(headerActions) ? null : (
        <div {...hooks.slot('header-actions')}>{headerActions}</div>
      )}
      <HeaderMenu
        {...props}
        opening={opening}
        handoverRef={handoverRef}
        reopen={isReopenInMenu ? onToggle : null}
      />
      {onClose ? (
        <Button
          variant="ghost"
          size="sm"
          className={hooks.slotClass('close')}
          icon={CloseGlyph}
          label={strings.close}
          tooltip={strings.close}
          onPress={onClose}
        />
      ) : null}
    </div>
  );
}
