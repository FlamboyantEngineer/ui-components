'use client';

import {
  isValidElement,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { Button } from '../button/button.js';
import { CommentItemContext } from './comment-item-context.js';
import type { CommentThreadProps } from './comment-thread.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';
import { FirstCommentMenuContext, type FirstCommentMenuStore } from './first-comment-menu.js';

type CommentListProps = Pick<CommentThreadProps, 'visibleReplies' | 'highlightedId'> & {
  comments: readonly ReactNode[];
  firstMenu: FirstCommentMenuStore | null;
  isCollapsed: boolean;
};

function commentKey(comment: ReactNode, index: number): Key {
  return isValidElement(comment) ? (comment.key ?? index) : index;
}

/** The opener and later comments have the same parents so promotion keeps the editor mounted. */
function CommentItem({
  itemKey,
  firstMenu,
  onEditingChange,
  children,
  isReply,
  isHighlighted,
  isRevealed,
  ref,
}: {
  itemKey: Key;
  firstMenu: FirstCommentMenuStore | null;
  onEditingChange: (key: Key, editing: boolean) => void;
  children: ReactNode;
  isReply: boolean;
  isHighlighted: boolean;
  isRevealed: boolean;
  ref: Ref<HTMLLIElement> | undefined;
}) {
  const item = useMemo(
    () => ({
      setEditing: (editing: boolean) => onEditingChange(itemKey, editing),
    }),
    [itemKey, onEditingChange],
  );
  return (
    <li
      {...hooks.slot('item', { reply: isReply, highlighted: isHighlighted })}
      ref={ref}
      tabIndex={isRevealed ? -1 : undefined}
    >
      <CommentItemContext value={item}>
        <FirstCommentMenuContext value={firstMenu}>{children}</FirstCommentMenuContext>
      </CommentItemContext>
    </li>
  );
}

function countHidden(total: number, limit: number | undefined) {
  if (limit === undefined || !Number.isFinite(limit)) return 0;
  return Math.max(0, total - 1 - Math.max(0, Math.trunc(limit)));
}

function useVisibleComments({ comments, visibleReplies, highlightedId }: CommentListProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState<ReadonlySet<Key>>(() => new Set());
  const onEditingChange = useCallback((key: Key, active: boolean) => {
    setEditing((current) => {
      if (current.has(key) === active) return current;
      const next = new Set(current);
      if (active) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  const highlighted =
    highlightedId === undefined
      ? -1
      : comments.findIndex(
          (comment) =>
            isValidElement<{ id?: string }>(comment) && comment.props.id === highlightedId,
        );
  const hidden = expanded ? 0 : countHidden(comments.length, visibleReplies);
  // A new reply can push an editor out of the window. Reveal it before React unmounts it.
  if (
    hidden > 0 &&
    ((highlighted > 0 && highlighted <= hidden) ||
      (editing.size > 0 &&
        comments.some((comment, i) => i > 0 && i <= hidden && editing.has(commentKey(comment, i)))))
  ) {
    setExpanded(true);
  }
  return { expanded, setExpanded, hidden, highlighted, onEditingChange };
}

export function CommentList(props: CommentListProps) {
  const { comments, firstMenu, highlightedId, isCollapsed } = props;
  const strings = useText(contentStrings);
  const { expanded, setExpanded, hidden, highlighted, onEditingChange } = useVisibleComments(props);
  const revealedRef = useRef<HTMLLIElement>(null);
  const highlightedRef = useRef<HTMLLIElement>(null);
  const requestFocus = useFocusRequest();
  const lastScrolled = useRef<string | undefined>(undefined);
  const target = highlighted === -1 ? undefined : highlightedId;
  useEffect(() => {
    if (target === lastScrolled.current) return;
    lastScrolled.current = isCollapsed ? undefined : target;
    if (!isCollapsed && target !== undefined)
      highlightedRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [target, isCollapsed]);

  if (comments.length === 0) return null;
  const items = [];
  for (const [index, comment] of comments.entries()) {
    if (index === 1 && hidden > 0) {
      items.push(
        <li key="more" {...hooks.slot('more', { reply: true })}>
          <Button
            variant="ghost"
            size="sm"
            className={hooks.slotClass('show-more')}
            onPress={() => {
              setExpanded(true);
              requestFocus(() => revealedRef.current);
            }}
          >
            {strings.showMoreReplies(hidden)}
          </Button>
        </li>,
      );
    }
    if (index > 0 && index <= hidden) continue;
    const itemKey = commentKey(comment, index);
    const isRevealed = expanded && index === 1;
    items.push(
      <CommentItem
        key={itemKey}
        itemKey={itemKey}
        firstMenu={index === 0 ? firstMenu : null}
        isReply={index > 0}
        isHighlighted={highlighted === index}
        isRevealed={isRevealed}
        ref={highlighted === index ? highlightedRef : isRevealed ? revealedRef : undefined}
        onEditingChange={onEditingChange}
      >
        {comment}
      </CommentItem>,
    );
  }
  return <ol {...hooks.slot('comments')}>{items}</ol>;
}
