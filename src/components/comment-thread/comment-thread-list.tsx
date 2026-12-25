'use client';

import {
  Children,
  Fragment,
  isValidElement,
  memo,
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
import { requireDefined } from '../../utils/require-defined.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { Button } from '../button/button.js';
import { CommentItemContext } from './comment-item-context.js';
import type { CommentThreadProps } from './comment-thread.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';
import { FirstCommentMenuContext, type FirstCommentMenuStore } from './first-comment-menu.js';

type CommentListProps = Pick<CommentThreadProps, 'visibleReplies' | 'highlightedId'> & {
  comments: readonly CommentRow[];
  firstMenu: FirstCommentMenuStore | null;
  isCollapsed: boolean;
};

interface CommentRow {
  key: string;
  content: ReactNode;
  id: string | undefined;
}

function isGroup(node: ReactNode): node is Iterable<ReactNode> {
  return typeof node === 'object' && node !== null && Symbol.iterator in node;
}

/** Keep each group's key scope and read IDs before React can assign a positional key. */
export function collectComments(children: ReactNode): CommentRow[] {
  const rows: CommentRow[] = [];
  function visit(nodes: ReactNode, scope: string) {
    const append = (content: ReactNode, index: number) => {
      if (content === null || content === undefined || typeof content === 'boolean') return;
      if (isGroup(content)) return visit(content, scope + 'group:' + String(index) + '/');
      const element = isValidElement<{ id?: string; children?: ReactNode }>(content)
        ? content
        : null;
      const id = element?.props.id;
      const key =
        element && element.key !== null
          ? 'key:' + String(element.key)
          : id !== undefined
            ? 'id:' + id
            : 'index:' + String(index);
      if (element?.type === Fragment) {
        visit(element.props.children, scope + String(key.length) + '/' + key);
      } else {
        rows.push({ content, id, key: scope + key });
      }
    };
    if (isGroup(nodes)) {
      let index = 0;
      for (const child of nodes) append(child, index++);
    } else Children.forEach(nodes, append);
  }
  visit(children, '');
  return rows;
}

/** The opener and later comments have the same parents so promotion keeps the editor mounted. */
function CommentItem({
  itemKey,
  firstMenu,
  onBusyChange,
  children,
  isReply,
  isCollapsed,
  isHighlighted,
  isRevealed,
  ref,
}: {
  itemKey: Key;
  firstMenu: FirstCommentMenuStore | null;
  onBusyChange: (key: Key, busy: boolean) => void;
  children: ReactNode;
  isReply: boolean;
  isCollapsed: boolean;
  isHighlighted: boolean;
  isRevealed: boolean;
  ref: Ref<HTMLLIElement> | undefined;
}) {
  const item = useMemo(
    () => ({
      isCollapsed,
      setBusy: (busy: boolean) => onBusyChange(itemKey, busy),
    }),
    [itemKey, onBusyChange, isCollapsed],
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
  const [busy, setBusy] = useState<ReadonlySet<Key>>(() => new Set());
  const onBusyChange = useCallback((key: Key, active: boolean) => {
    setBusy((current) => {
      if (current.has(key) === active) return current;
      const next = new Set(current);
      if (active) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  const highlighted =
    highlightedId === undefined ? -1 : comments.findIndex((row) => row.id === highlightedId);
  const hidden = expanded ? 0 : countHidden(comments.length, visibleReplies);
  // A new reply can push a busy row out of the window. Reveal it before React unmounts it.
  if (
    hidden > 0 &&
    ((highlighted > 0 && highlighted <= hidden) ||
      (busy.size > 0 &&
        comments.some((comment, i) => i > 0 && i <= hidden && busy.has(comment.key))))
  ) {
    setExpanded(true);
  }
  return { expanded, setExpanded, hidden, highlighted, onBusyChange };
}

export const CommentList = /* @__PURE__ */ memo(function CommentList(props: CommentListProps) {
  const { comments, firstMenu, highlightedId, isCollapsed } = props;
  const strings = useText(contentStrings);
  const { expanded, setExpanded, hidden, highlighted, onBusyChange } = useVisibleComments(props);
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
  for (let index = 0; index < comments.length; index = index === 0 ? hidden + 1 : index + 1) {
    const { key: itemKey, content } = requireDefined(comments[index]);
    const isRevealed = expanded && index === 1;
    items.push(
      <CommentItem
        key={itemKey}
        itemKey={itemKey}
        firstMenu={index === 0 ? firstMenu : null}
        isCollapsed={isCollapsed}
        isReply={index > 0}
        isHighlighted={highlighted === index}
        isRevealed={isRevealed}
        ref={highlighted === index ? highlightedRef : isRevealed ? revealedRef : undefined}
        onBusyChange={onBusyChange}
      >
        {content}
      </CommentItem>,
    );
    if (index === 0 && hidden > 0) {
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
  }
  return <ol {...hooks.slot('comments')}>{items}</ol>;
});
