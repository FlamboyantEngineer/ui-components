'use client';

import { type ReactNode, useMemo } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { pickDataAttributes } from '../../core/hooks.js';
import type { BaseProps, CallbackResult, Key, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { AvatarIdentity } from '../avatar/avatar.js';
import type { CommentComposerProps } from '../comment-composer/comment-composer.js';
import type { CommentImages } from '../comment-composer/comment-images.js';
import type { CommentMentions } from '../comment-composer/comment-mentions.js';
import { InlineError } from '../inline-error/inline-error.js';
import type { MenuEntry } from '../menu/menu.js';
import {
  type CommentThreadActivity,
  CommentThreadActivityList,
} from './comment-thread-activity.js';
import { ThreadComposer } from './comment-thread-composer.js';
import { CommentThreadContext, useThreadContext } from './comment-thread-context.js';
import { useThreadExpansion } from './comment-thread-expansion.js';
import { CommentThreadHeader } from './comment-thread-header.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';
import { collectComments, CommentList } from './comment-thread-list.js';
import { useFirstCommentMenuStore } from './first-comment-menu.js';
import { useResolvedState } from './use-resolved-state.js';
import { useThreadFocus } from './use-thread-focus.js';

/** Settings for a thread's built-in reply box. */
export interface CommentThreadReplyOptions extends Pick<
  CommentComposerProps,
  | 'onSubmit'
  | 'onSubmitError'
  | 'persistKey'
  | 'minRows'
  | 'actionsOnFocus'
  | 'deferMentions'
  | 'label'
  | 'placeholder'
  | 'submitLabel'
  | 'defaultValue'
  | 'onChange'
> {
  /** When to show the reply box. Hidden boxes retain their drafts. */
  visibility?: 'always' | 'selected' | undefined;
}

type ReplySlot =
  | { reply: CommentThreadReplyOptions; composer?: never; composerVisibility?: never }
  | {
      reply?: undefined;
      /** A caller's editor in place of the built-in reply box. */
      composer?: ReactNode;
      /** When to show the caller's editor. Defaults to always. */
      composerVisibility?: CommentThreadReplyOptions['visibility'];
    };

export type CommentThreadProps = CommentThreadBaseProps & ReplySlot;

interface CommentThreadBaseProps extends BaseProps, AriaLabellingProps, RefProps<HTMLDivElement> {
  /** Identity of the discussion. Changing it resets local state. Defaults to the thread's DOM id. */
  threadKey?: Key | undefined;
  /** The comments, usually `CommentThreadReply` elements: the opening comment, then the replies. */
  children?: ReactNode;
  /** The commented text or other anchor the thread is about, quoted above the comments. */
  quote?: ReactNode;
  /** Whether the discussion is closed, controlled. */
  isResolved?: boolean | undefined;
  /** Whether the discussion starts closed, uncontrolled. */
  defaultResolved?: boolean | undefined;
  /**
   * Offers Resolve and Reopen; called with the new state. A returned promise holds the button
   * pending, and the state flips once it resolves.
   */
  onResolvedChange?: ((isResolved: boolean) => CallbackResult) | undefined;
  /** Handles failed changes in place of the built-in inline error. */
  onResolvedChangeError?: ((cause: unknown) => void) | undefined;
  /** Shows Resolve and Reopen as icon buttons, named by their label, which their tooltip shows. */
  resolveIconOnly?: boolean | undefined;
  /**
   * Shows the thread's state chips, such as Resolved, as icon-only chips: each is named by its
   * label, which a tooltip shows on hover and keyboard focus. Defaults to text chips.
   */
  statusIconOnly?: boolean | undefined;
  /** Moves Reopen into the header menu while the thread is resolved. */
  resolveInMenu?: boolean | undefined;
  /** The caller's controls in the header, after the resolve button, such as Accept and Reject. */
  headerActions?: ReactNode;
  /**
   * Entries of a "More actions" menu at the header's end, shown also while the thread is resolved
   * or read-only, such as Copy link.
   */
  menuItems?: readonly MenuEntry[] | undefined;
  /** Called with the `id` of an entry of `menuItems` chosen. */
  onAction?: ((key: Key) => void) | undefined;
  /**
   * Moves the opening comment's menu (its Edit, Delete and own actions) into the header menu, before
   * `menuItems`; Edit there opens that comment's editor in place.
   */
  firstInMenu?: boolean | undefined;
  /** Who starts a thread that has no comments yet, such as a change's discussion, shown in the header. */
  author?: AvatarIdentity | undefined;
  /** When `author` started it: an ISO 8601 date and time, shown live; without one, no time shows. */
  time?: string | null | undefined;
  /** Offers a close button at the header's end, such as for a thread being started. */
  onClose?: (() => void) | undefined;
  /** Indents every reply, whole, under the opening comment. */
  indentReplies?: boolean | undefined;
  /** Whether each comment's Delete asks for confirmation first; a comment's own prop wins. */
  confirmsDelete?: boolean | undefined;
  /** Shows the comments without the composer, the resolve button or the comments' menus. */
  isReadOnly?: boolean | undefined;
  /** The thread is the current one, such as when its anchor is selected. */
  isSelected?: boolean | undefined;
  /**
   * Lets the reader collapse the whole thread to its header with an `ExpandToggle` beside the
   * quote, or by clicking the quote. A thread that becomes selected expands.
   */
  isCollapsible?: boolean | undefined;
  /** Whether a collapsible thread shows its comments, activity and composer, controlled. */
  isExpanded?: boolean | undefined;
  /** Whether a collapsible thread starts expanded, uncontrolled. Defaults to `true`. */
  defaultExpanded?: boolean | undefined;
  /** Called with the requested state when the reader expands or collapses the thread. */
  onExpandedChange?: ((isExpanded: boolean) => void) | undefined;
  /**
   * How many of the latest replies a long thread shows; the replies between them and the opening
   * comment hide behind a button that reveals them. Defaults to every reply.
   */
  visibleReplies?: number | undefined;
  /**
   * Lets `@` mention people in the default composer and in each comment's default editor, and shows
   * the mentions of a comment without `children` as chips. From `createCommentMentions`.
   */
  mentions?: CommentMentions | undefined;
  /**
   * Lets the default composer and each comment's default editor take pasted, dropped and chosen
   * images, and shows the images a comment without `children` names. From `createCommentImages`.
   */
  images?: CommentImages | undefined;
  /**
   * Makes each web address written as plain text in the Markdown of its comments a link of the same
   * words (UIC-MARKDOWN-1.15), for each `CommentThreadReply` that does not say otherwise.
   */
  webLinks?: boolean | undefined;
  /**
   * Keeps links of the host's own schemes in the Markdown of its comments (UIC-MARKDOWN-1.16), for
   * each `CommentThreadReply` that does not say otherwise.
   */
  linkSchemes?: readonly string[] | undefined;
  /** A failure to report under the comments, such as a reply that could not be posted. */
  error?: ReactNode;
  /**
   * What is happening after the replies: a reply being posted (`pending`), someone typing
   * (`typing`) or a reply that failed (`error`), each with optional Cancel and Retry.
   */
  activity?: readonly CommentThreadActivity[] | undefined;
  /**
   * The `id` of the comment to point the reader at, such as the one a link opened: its list item
   * publishes `data-highlighted`, hidden replies are shown, and it scrolls into view.
   */
  highlightedId?: string | undefined;
}

/** A discussion whose host supplies the comments in display order and persists changes. */
export function CommentThread(props: CommentThreadProps) {
  const identity = props.threadKey ?? props.id;
  return <Thread key={identity === undefined ? undefined : toKeyIdentity(identity)} {...props} />;
}

function Thread(props: CommentThreadProps) {
  const { ref, children, mentions, isReadOnly = false, isSelected = false, firstInMenu } = props;
  const strings = useText(commonStrings, contentStrings);
  const threadContext = useThreadContext({ ...props, isReadOnly });
  const { resolved, isPending, failed, toggle } = useResolvedState(props);
  const firstMenu = useFirstCommentMenuStore(firstInMenu);
  const comments = useMemo(() => collectComments(children), [children]);
  const expansion = useThreadExpansion(props, isSelected);
  const collapsed = expansion?.isExpanded === false;
  const focus = useThreadFocus();
  const data = {
    resolved,
    readonly: isReadOnly,
    indentReplies: props.indentReplies,
    selected: isSelected,
    collapsed,
  };
  const failure = failed && isEmptyNode(props.error) ? strings.actionFailed : props.error;
  return (
    <div
      {...pickDataAttributes(props)}
      {...hooks.root({ className: props.className, data })}
      ref={ref}
      id={props.id}
      role="group"
      onFocusCapture={focus}
      aria-label={
        props['aria-label'] ?? (props['aria-labelledby'] ? undefined : strings.commentThread)
      }
      aria-labelledby={props['aria-labelledby']}
      aria-describedby={props['aria-describedby']}
      aria-details={props['aria-details']}
    >
      <CommentThreadContext value={threadContext}>
        <CommentThreadHeader
          quote={props.quote}
          statusIconOnly={props.statusIconOnly}
          resolveInMenu={props.resolveInMenu}
          headerActions={props.headerActions}
          menuItems={props.menuItems}
          onAction={props.onAction}
          onClose={props.onClose}
          author={props.author}
          time={props.time}
          isPending={isPending}
          firstMenu={firstMenu}
          expansion={expansion}
          isResolved={resolved}
          onToggle={props.onResolvedChange && !isReadOnly ? toggle : null}
          iconOnly={props.resolveIconOnly}
          hasComments={comments.length > 0}
        />
        <div {...hooks.slot('body')} id={expansion?.bodyId} hidden={collapsed || undefined}>
          <CommentList
            comments={comments}
            visibleReplies={props.visibleReplies}
            highlightedId={props.highlightedId}
            firstMenu={firstMenu}
            isCollapsed={collapsed}
          />
          <CommentThreadActivityList activity={props.activity} />
          {isEmptyNode(failure) ? null : (
            <InlineError className={hooks.slotClass('error')}>{failure}</InlineError>
          )}
          <ThreadComposer
            reply={props.reply}
            composer={props.composer}
            composerVisibility={props.composerVisibility}
            isSelected={isSelected}
            mentions={mentions}
            images={props.images}
            isFirst={comments.length === 0}
            isCollapsed={collapsed}
            canReply={!isReadOnly && !resolved}
          />
        </div>
      </CommentThreadContext>
    </div>
  );
}
