'use client';

import { type ReactNode, type Ref, useContext, useLayoutEffect, useRef, useState } from 'react';
import { DeleteGlyph, EditGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, CallbackResult, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { isFocusLost } from '../../utils/focus-target.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { isThenable } from '../../utils/is-thenable.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { Attribution, type AttributionProps } from '../attribution/attribution.js';
import { type AvatarIdentity, getDisplayName } from '../avatar/avatar.js';
import type { CommentMentions } from '../comment-composer/comment-mentions.js';
import { AlertDialog } from '../dialog/dialog.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { InlineError } from '../inline-error/inline-error.js';
import type { MenuEntry } from '../menu/menu.js';
import { UserIdentity } from '../user-identity/user-identity.js';
import { ReplyEditor, ReplyText } from './comment-reply-body.js';
import { CommentThreadContext } from './comment-thread-context.js';
import { FirstCommentMenuContext, usePublishedMenu } from './first-comment-menu.js';
import { deleteAtOnce } from './report-failure.js';

/** What a comment hands the editor that replaces its body while the reader edits it. */
export interface CommentEditorOptions {
  /** The comment's `text`, where the edit starts. */
  defaultValue: string;
  /**
   * Saves the edited text through `onEdit` and closes the editor once it succeeds. While `onEdit`'s
   * promise is pending the editor stays open; when it throws or rejects, the editor stays open with
   * the failure shown, and this call throws or returns a rejected promise so the editor keeps its
   * text. A custom editor handles that rejection, as `CommentComposer` does.
   */
  onSubmit: (text: string) => CallbackResult;
  /** Closes the editor without saving. */
  onCancel: () => void;
}

export interface CommentThreadReplyProps
  extends
    BaseProps,
    Pick<AttributionProps, 'fallbackAfterDays' | 'getNow' | 'timeZone'>,
    RefProps<HTMLElement> {
  /** Who wrote the comment. */
  author: AvatarIdentity;
  /** When it was posted: an ISO 8601 date and time. Without one, the comment shows no time. */
  time: string | null | undefined;
  /** Marks the comment as changed after it was posted. */
  isEdited?: boolean | undefined;
  /** The comment's plain text: the body when there are no `children`, and where an edit starts. */
  text?: string | undefined;
  /** The body as the caller renders it (plain text, Markdown or rich text). Defaults to `text`. */
  children?: ReactNode;
  /** Content under the body, usually a `ReactionBar`. */
  reactions?: ReactNode;
  /** Entries of the comment's menu, after the built-in Edit and Delete. */
  menuItems?: readonly MenuEntry[] | undefined;
  /** Called with the `id` of an entry of `menuItems` chosen. */
  onAction?: ((key: Key) => void) | undefined;
  /**
   * Offers Edit in the menu, which swaps the body for an editor; called with the saved text. A
   * returned promise keeps the editor open until it settles: it closes once it resolves, and stays
   * open with the failure when it rejects.
   */
  onEdit?: ((text: string) => CallbackResult) | undefined;
  /**
   * Offers Delete in the menu, which asks for confirmation before calling it. A returned promise
   * keeps the confirmation pending until it resolves, and open with the failure when it rejects.
   */
  onDelete?: (() => CallbackResult) | undefined;
  /**
   * Receives a failed `onDelete` called without a confirmation (a throw or a rejected promise);
   * without it the error is rethrown. The confirmation shows its own failure.
   */
  onDeleteError?: ((cause: unknown) => void) | undefined;
  /**
   * Whether Delete asks for confirmation first; with `false` it calls `onDelete` at once.
   * Defaults to the thread's, which defaults to `true`.
   */
  confirmsDelete?: boolean | undefined;
  /** Renders the editor in place of the default `CommentComposer`, for rich text. */
  renderEditor?: ((options: CommentEditorOptions) => ReactNode) | undefined;
  /**
   * Lets `@` mention people in the default editor, which keeps the comment's mentions, and shows
   * the mentions in `text` as chips when there are no `children`. Defaults to the thread's.
   */
  mentions?: CommentMentions | undefined;
}

const hooks = createHooks('comment-thread-reply', [
  'header',
  'author',
  'time',
  'edited',
  'actions',
  'body',
  'editor',
  'error',
  'reactions',
]);

const editKey = 'edit';
const deleteKey = 'delete';

/** The comment's menu entries: Edit and Delete when offered, then the caller's entries. */
function useMenuEntries({
  menuItems = [],
  onEdit,
  onDelete,
}: Pick<CommentThreadReplyProps, 'menuItems' | 'onEdit' | 'onDelete'>): MenuEntry[] {
  const strings = useText(commonStrings, contentStrings);
  return [
    ...(onEdit ? [{ id: editKey, label: strings.edit, icon: EditGlyph }] : []),
    ...(onDelete
      ? [{ id: deleteKey, label: strings.delete, icon: DeleteGlyph, tone: 'danger' as const }]
      : []),
    ...menuItems,
  ];
}

type TimeOptions = Pick<CommentThreadReplyProps, 'fallbackAfterDays' | 'getNow' | 'timeZone'>;

/** The author, the live time and the edited marker. */
function CommentAuthor({
  author,
  time,
  isEdited,
  timeOptions,
}: Pick<CommentThreadReplyProps, 'author' | 'time'> & {
  isEdited: boolean;
  timeOptions: TimeOptions;
}) {
  const strings = useText(commonStrings, contentStrings);
  // A comment without a time, such as a proposed change's own post, shows none.
  const timeLine = time ? (
    <Attribution time={time} {...timeOptions} className={hooks.slotClass('time')} />
  ) : null;
  const edited = isEdited ? <span {...hooks.slot('edited')}>{strings.edited}</span> : null;
  return (
    <UserIdentity
      {...author}
      size="sm"
      className={hooks.slotClass('author')}
      description={
        timeLine || edited ? (
          <>
            {timeLine}
            {timeLine && edited ? ' ' : null}
            {edited}
          </>
        ) : undefined
      }
    />
  );
}

/** The comment's menu, and the confirmation its Delete opens. */
function CommentMenu({
  menuItems,
  onAction,
  onEdit,
  onDelete,
  onDeleteError,
  onEditStart,
  menuRef,
  confirmsDelete,
}: Pick<
  CommentThreadReplyProps,
  'menuItems' | 'onAction' | 'onEdit' | 'onDelete' | 'onDeleteError'
> & {
  confirmsDelete: boolean;
  onEditStart: () => void;
  menuRef: Ref<HTMLButtonElement | HTMLAnchorElement>;
}) {
  const strings = useText(commonStrings, contentStrings);
  const [isConfirming, setIsConfirming] = useState(false);
  // A confirmation whose Delete is withdrawn ends, rather than coming back with it.
  if (isConfirming && !onDelete) setIsConfirming(false);
  const isInHeader = useContext(FirstCommentMenuContext) !== null;
  const entries = useMenuEntries({ menuItems, onEdit, onDelete });
  const runAction = (key: Key) => {
    if (key === editKey && onEdit) onEditStart();
    else if (key === deleteKey && onDelete && confirmsDelete) setIsConfirming(true);
    else if (key === deleteKey && onDelete) deleteAtOnce(onDelete, onDeleteError);
    else onAction?.(key);
  };
  usePublishedMenu(entries, runAction, entries.length > 0);
  if (entries.length === 0) return null;
  return (
    <>
      {isInHeader ? null : (
        <DropdownMenu
          ref={menuRef}
          label={strings.commentActions}
          iconOnly
          size="sm"
          placement="bottom end"
          className={hooks.slotClass('actions')}
          items={entries}
          onAction={runAction}
        />
      )}
      {onDelete && confirmsDelete ? (
        <AlertDialog
          isOpen={isConfirming}
          onOpenChange={setIsConfirming}
          tone="danger"
          title={strings.deleteComment}
          description={strings.deleteCommentMessage}
          cancelAction={{ autoFocus: true }}
          primaryAction={{
            label: strings.delete,
            onPress: (close) => {
              const result = onDelete();
              if (!isThenable(result)) return close();
              return Promise.resolve(result).then(close);
            },
          }}
        />
      ) : null}
    </>
  );
}

/** An open editor: each opening, and each save, is its own, so a late save only settles its own. */
interface EditSession {
  /** Why the last save failed. */
  failure: string | null;
}

/**
 * The open editor, while the reply can be edited: one whose Edit is withdrawn, or whose thread turns
 * read-only, ends with its draft and does not come back with the permission. A save closes the
 * editor once `onEdit` succeeds and keeps it open with the failure when it fails. When the editor
 * closes and takes the focus with it, the focus returns to the reply's menu.
 */
function useReplyEditing(onEdit: CommentThreadReplyProps['onEdit'], canEdit: boolean) {
  const strings = useText(commonStrings, contentStrings);
  const [session, setSession] = useState<EditSession | null>(null);
  if (session && !canEdit) setSession(null);
  const isEditing = session !== null && canEdit;
  const menuRef = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (wasEditing.current && !isEditing && menu && isFocusLost(menu)) menu.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);
  const save = (edited: string) => {
    if (!onEdit) return;
    const current: EditSession = { failure: null };
    setSession(current);
    const settle = (failure: string | null) =>
      setSession((open) => (open === current ? (failure === null ? null : { failure }) : open));
    const fail = (cause: unknown) => {
      settle(toErrorMessage(cause, strings.actionFailed));
      throw cause;
    };
    let result: CallbackResult;
    try {
      result = onEdit(edited);
    } catch (error) {
      return fail(error);
    }
    if (!isThenable(result)) return settle(null);
    return Promise.resolve(result).then(() => settle(null), fail);
  };
  return {
    isEditing,
    failure: session?.failure ?? null,
    openEditor: () => setSession({ failure: null }),
    closeEditor: () => setSession(null),
    save,
    menuRef,
  };
}

/**
 * One comment: its author, a live time, an edited marker, the body as caller content, reactions
 * and a menu of actions with Edit (in place) and Delete (after confirmation).
 */
export function CommentThreadReply({
  author,
  time,
  isEdited = false,
  text = '',
  children,
  reactions,
  menuItems,
  onAction,
  onEdit,
  onDelete,
  onDeleteError,
  confirmsDelete: ownConfirmsDelete,
  renderEditor,
  mentions: ownMentions,
  fallbackAfterDays,
  getNow,
  timeZone,
  className,
  ...rest
}: CommentThreadReplyProps) {
  const thread = useContext(CommentThreadContext);
  const { isReadOnly } = thread;
  const mentions = ownMentions ?? thread.mentions;
  const {
    isEditing: editing,
    failure,
    openEditor,
    closeEditor,
    save,
    menuRef,
  } = useReplyEditing(onEdit, onEdit !== undefined && !isReadOnly);
  const strings = useText(commonStrings, contentStrings);
  return (
    <article
      {...rest}
      {...hooks.root({ className, data: { edited: isEdited, editing } })}
      aria-label={getDisplayName(author.name, strings.unnamed)}
    >
      <div {...hooks.slot('header')}>
        <CommentAuthor
          author={author}
          time={time}
          isEdited={isEdited}
          timeOptions={{ fallbackAfterDays, getNow, timeZone }}
        />
        {isReadOnly ? null : (
          <CommentMenu
            menuItems={menuItems}
            onAction={onAction}
            onEdit={onEdit}
            {...{ onDelete, onDeleteError }}
            onEditStart={openEditor}
            menuRef={menuRef}
            confirmsDelete={ownConfirmsDelete ?? thread.confirmsDelete}
          />
        )}
      </div>
      {editing ? (
        <div {...hooks.slot('editor')}>
          <ReplyEditor
            renderEditor={renderEditor}
            options={{ defaultValue: text, onSubmit: save, onCancel: closeEditor }}
            mentions={mentions}
          />
          {failure === null ? null : (
            <InlineError className={hooks.slotClass('error')}>{failure}</InlineError>
          )}
        </div>
      ) : (
        <div {...hooks.slot('body')}>
          {children ?? <ReplyText text={text} mentions={mentions} />}
        </div>
      )}
      {!isEmptyNode(reactions) && !editing ? (
        <div {...hooks.slot('reactions')}>{reactions}</div>
      ) : null}
    </article>
  );
}
