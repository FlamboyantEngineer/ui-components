'use client';

import { useContext, useLayoutEffect, useRef, useState } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { isFocusLost } from '../../utils/focus-target.js';
import { isThenable } from '../../utils/is-thenable.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { useLatest } from '../../utils/use-latest.js';
import { CommentItemContext } from './comment-item-context.js';
import type { CommentThreadReplyProps } from './comment-thread-reply.js';
import { FirstCommentMenuContext } from './first-comment-menu.js';

type Operation = 'save' | 'delete';

/** One lock per reply, independent of the lifetimes of its editor, menu and confirmation. */
function useReplyOperation() {
  const running = useRef(false);
  const [pending, setPending] = useState<Operation | null>(null);
  const run = (operation: Operation, perform: () => CallbackResult) => {
    if (running.current) return;
    running.current = true;
    let result: CallbackResult;
    try {
      result = perform();
    } catch (error) {
      running.current = false;
      throw error;
    }
    if (!isThenable(result)) {
      running.current = false;
      return;
    }
    setPending(operation);
    return Promise.resolve(result).finally(() => {
      running.current = false;
      setPending(null);
    });
  };
  return { pending, run, isBusy: () => running.current };
}

type ActionProps = Pick<CommentThreadReplyProps, 'onDelete' | 'onDeleteError' | 'onEdit'> & {
  isReadOnly: boolean;
  confirmsDelete: boolean;
};

/** The dialog can disappear during the request. Report its late rejection at the reply instead. */
function useDeletion(
  { onDelete, onDeleteError, confirmsDelete, isReadOnly }: ActionProps,
  operation: ReturnType<typeof useReplyOperation>,
  hidden: boolean,
) {
  const strings = useText(commonStrings);
  const [confirming, setConfirming] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const close = () => {
    setConfirming(false);
    setDialogError(null);
  };
  if (confirming && (isReadOnly || !onDelete || !confirmsDelete || hidden)) close();
  const open = useLatest(confirming);
  const fail: NonNullable<ActionProps['onDeleteError']> = (error) => {
    if (open.current) setDialogError(toErrorMessage(error, strings.actionFailed));
    else if (onDeleteError) onDeleteError(error);
    else setFailed(true);
  };
  const remove = () => {
    if (operation.isBusy() || !onDelete || isReadOnly) return;
    setDialogError(null);
    setFailed(false);
    let result;
    try {
      result = operation.run('delete', onDelete);
    } catch (error) {
      fail(error);
      return;
    }
    if (result) void result.then(close, fail);
    else close();
  };
  const request = () => {
    if (operation.isBusy()) return;
    if (confirmsDelete) setConfirming(true);
    else remove();
  };
  return { confirming, close, dialogError, request, remove, failed };
}

function useEditorFocus(editing: boolean) {
  const menuRef = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (wasEditing.current && !editing && menu && isFocusLost(menu)) menu.focus();
    wasEditing.current = editing;
  }, [editing]);
  return menuRef;
}

/** Pin the row for the entire interaction, including a request whose controls have gone away. */
export function useReplyActions(props: ActionProps) {
  const { onEdit, isReadOnly } = props;
  const item = useContext(CommentItemContext);
  const inHeader = useContext(FirstCommentMenuContext) !== null;
  const hidden = !inHeader && item?.isCollapsed === true;
  const operation = useReplyOperation();
  const deletion = useDeletion(props, operation, hidden);
  const [editing, setEditing] = useState(false);
  if (editing && (isReadOnly || !onEdit)) setEditing(false);
  const menuRef = useEditorFocus(editing);
  const busy = editing || deletion.confirming || operation.pending !== null;
  useLayoutEffect(() => {
    if (!busy || !item) return undefined;
    item.setBusy(true);
    return () => item.setBusy(false);
  }, [busy, item]);
  const startEdit = () => {
    if (!operation.isBusy()) setEditing(true);
  };
  return {
    menuRef,
    editing,
    canShowMenu: !hidden && !isReadOnly,
    startEdit,
    closeEditor: () => setEditing(false),
    save: (text: string) => operation.run('save', () => onEdit?.(text)),
    isBusy: operation.isBusy,
    isSaving: operation.pending === 'save',
    isDeleting: operation.pending === 'delete',
    deletion,
  };
}
