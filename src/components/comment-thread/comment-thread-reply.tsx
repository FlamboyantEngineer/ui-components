'use client';

import { memo, type ReactNode, useContext } from 'react';
import { DeleteGlyph, EditGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, CallbackResult, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Attribution, type AttributionProps } from '../attribution/attribution.js';
import { type AvatarIdentity, getDisplayName } from '../avatar/avatar.js';
import type { CommentImages } from '../comment-composer/comment-images.js';
import type { CommentMentions } from '../comment-composer/comment-mentions.js';
import { AlertDialog } from '../dialog/dialog.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { InlineError } from '../inline-error/inline-error.js';
import type { MenuEntry } from '../menu/menu.js';
import { UserIdentity } from '../user-identity/user-identity.js';
import { ReplyEditor, ReplyText } from './comment-reply-body.js';
import { CommentThreadContext } from './comment-thread-context.js';
import { createCommentMenu, editKey, usePublishedMenu } from './first-comment-menu.js';
import { useReplyActions } from './use-reply-actions.js';

/** What a comment hands the editor that replaces its body while the reader edits it. */
export interface CommentEditorOptions {
  /** The comment's `text`, where the edit starts. */
  defaultValue: string;
  /**
   * Saves the edited text through `onEdit` and closes the editor once it succeeds. While `onEdit`'s
   * promise is pending the editor stays open; when it throws or rejects, the editor stays open with
   * the failure shown, and this call throws or returns a rejected promise so the editor keeps its
   * text. A custom editor handles that rejection. Calls while saving or after the editor closes do nothing.
   */
  onSubmit: (text: string) => CallbackResult;
  /** Closes the editor without saving. */
  onCancel: () => void;
}

interface ReplyProps
  extends
    BaseProps,
    Pick<AttributionProps, 'fallbackAfterDays' | 'getNow' | 'timeZone'>,
    RefProps<HTMLElement> {
  /** Who wrote the comment. */
  author: AvatarIdentity;
  /** When it was posted: an ISO 8601 date and time. Without one, the comment shows no time. */
  time?: string | null | undefined;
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
   * successful save closes the default editor unless the reader has typed since submission.
   */
  onEdit?: ((text: string) => CallbackResult) | undefined;
  /**
   * Offers Delete in the menu, which asks for confirmation before calling it. A returned promise
   * keeps the confirmation pending until it resolves, and open with the failure when it rejects.
   */
  onDelete?: (() => CallbackResult) | undefined;
  /**
   * Handles a failed deletion when no confirmation remains open. Without this handler the reply
   * shows a localized error. An open confirmation shows its own failure.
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
  /**
   * Lets the default editor take images, which keeps the comment's images, and shows the images in
   * `text` when there are no `children`. Defaults to the thread's.
   */
  images?: CommentImages | undefined;
}

/** The built-in editor needs source text even when children render the body. */
export type CommentThreadReplyProps = ReplyProps &
  (
    | { text: string }
    | { onEdit?: undefined }
    | { renderEditor: (options: CommentEditorOptions) => ReactNode }
  );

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

const deleteKey = 'delete';

type MenuProps = Pick<ReplyProps, 'menuItems' | 'onAction' | 'onEdit' | 'onDelete'> & {
  actions: ReturnType<typeof useReplyActions>;
};

function useReplyMenu({ menuItems, onAction, onEdit, onDelete, actions }: MenuProps) {
  const strings = useText(commonStrings, contentStrings);
  const caller = createCommentMenu(menuItems, onAction, 'reply');
  const entries: MenuEntry[] = [];
  if (onEdit)
    entries.push({
      id: editKey,
      label: strings.edit,
      icon: EditGlyph,
      isDisabled: actions.editing || actions.isSaving || actions.isDeleting,
    });
  if (onDelete)
    entries.push({
      id: deleteKey,
      label: strings.delete,
      icon: DeleteGlyph,
      tone: 'danger',
      isPending: actions.isDeleting,
      isDisabled: actions.isSaving,
    });
  entries.push(...caller.entries);
  const runAction = (key: Key) => {
    if (key === editKey && onEdit) actions.startEdit();
    else if (key === deleteKey && onDelete) actions.deletion.request();
    else caller.run(key);
  };
  const isInHeader = usePublishedMenu(entries, runAction, actions.menuRef);
  return { entries, runAction, isInHeader };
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
function CommentMenu(props: MenuProps) {
  const strings = useText(commonStrings, contentStrings);
  const { menuRef, deletion, isDeleting } = props.actions;
  const { entries, runAction, isInHeader } = useReplyMenu(props);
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
      {props.onDelete ? (
        <AlertDialog
          isOpen={deletion.confirming}
          onOpenChange={deletion.close}
          tone="danger"
          title={strings.deleteComment}
          description={strings.deleteCommentMessage}
          cancelAction={{ autoFocus: true }}
          primaryAction={{ label: strings.delete, isPending: isDeleting, onPress: deletion.remove }}
          error={deletion.dialogError}
        />
      ) : null}
    </>
  );
}

function hasMenu({
  menuItems,
  onEdit,
  onDelete,
}: Pick<ReplyProps, 'menuItems' | 'onEdit' | 'onDelete'>) {
  return Boolean(onEdit || onDelete || menuItems?.length);
}

/** The reply's own mentions, images and delete confirmation, else its thread's. */
function useThreadDefaults(own: Pick<ReplyProps, 'mentions' | 'images' | 'confirmsDelete'>) {
  const thread = useContext(CommentThreadContext);
  return {
    isReadOnly: thread.isReadOnly,
    mentions: own.mentions ?? thread.mentions,
    images: own.images ?? thread.images,
    confirmsDelete: own.confirmsDelete ?? thread.confirmsDelete,
  };
}

const Reply = /* @__PURE__ */ memo(function Reply({
  author,
  time,
  isEdited = false,
  text,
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
  images: ownImages,
  fallbackAfterDays,
  getNow,
  timeZone,
  className,
  ...rest
}: CommentThreadReplyProps) {
  const own = { mentions: ownMentions, images: ownImages, confirmsDelete: ownConfirmsDelete };
  const { isReadOnly, mentions, images, confirmsDelete } = useThreadDefaults(own);
  const edit = text !== undefined || renderEditor ? onEdit : undefined;
  const source = text ?? '';
  const actions = useReplyActions({
    onEdit: edit,
    onDelete,
    onDeleteError,
    confirmsDelete,
    isReadOnly,
  });
  const { editing, deletion } = actions;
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
        {!actions.canShowMenu || !hasMenu({ menuItems, onEdit: edit, onDelete }) ? null : (
          <CommentMenu {...{ menuItems, onAction, onDelete, actions }} onEdit={edit} />
        )}
      </div>
      {editing && edit ? (
        <div {...hooks.slot('editor')}>
          <ReplyEditor
            {...{ renderEditor, mentions, images }}
            text={source}
            onEdit={actions.save}
            isBusy={actions.isBusy}
            isDeleting={actions.isDeleting}
            onClose={actions.closeEditor}
            errorClassName={hooks.slotClass('error')}
          />
        </div>
      ) : (
        <div {...hooks.slot('body')}>
          {children ?? <ReplyText text={source} mentions={mentions} images={images} />}
        </div>
      )}
      {deletion.failed ? (
        <InlineError className={hooks.slotClass('error')}>{strings.actionFailed}</InlineError>
      ) : null}
      {!isEmptyNode(reactions) && !editing ? (
        <div {...hooks.slot('reactions')}>{reactions}</div>
      ) : null}
    </article>
  );
});

/** One comment with its author, body, reactions and actions. */
export function CommentThreadReply(props: CommentThreadReplyProps) {
  return <Reply key={props.id} {...props} />;
}
