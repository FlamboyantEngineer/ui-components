'use client';

// The plain text area a comment composer draws in its mention field's place until the reader comes
// to it (UIC-COMMENT-COMPOSER-2.6), and the focus it hands the field then.

import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { focusWithRetry } from '../../utils/use-focus-request.js';
import type { CommentMentionFieldProps, CommentMentions } from './comment-mentions.js';

/** The composer's text box, whichever field draws it. */
export function findTextBox(root: HTMLElement | null) {
  return root?.querySelector<HTMLElement>('textarea, [role="textbox"]');
}

/**
 * The plain text box standing in for the mention field (UIC-COMMENT-COMPOSER-2.6): a bare text
 * area rather than a `TextField`, as hundreds of them stand in a margin of comments, so none has a
 * field's parts or measures its rows. It lives until focus enters it, so it needs no more.
 */
export function StandInField({ field }: { field: CommentMentionFieldProps }) {
  return (
    <textarea
      className={field.className}
      aria-label={field.label}
      placeholder={field.placeholder}
      rows={field.minRows}
      value={field.value}
      disabled={field.isDisabled}
      onChange={(event) => field.onChange(event.target.value)}
    />
  );
}

const holdsMention = (mentions: CommentMentions, draft: string) =>
  mentions.parse(draft).some((segment) => segment.kind === 'mention');

/**
 * Whether the plain box stands in for the mention field now (UIC-COMMENT-COMPOSER-2.6). Once
 * focus enters, the field stays, and it takes the focus from the plain box as it is drawn.
 */
export function useMentionsDeferred({
  mentions,
  deferMentions = false,
  draft,
  isFocused,
  rootRef,
}: {
  mentions: CommentMentions | undefined;
  deferMentions?: boolean | undefined;
  draft: string;
  isFocused: boolean;
  rootRef: RefObject<HTMLElement | null>;
}) {
  const [isReached, setIsReached] = useState(false);
  const isDeferred =
    mentions !== undefined && deferMentions && !isReached && !holdsMention(mentions, draft);
  if (isDeferred && isFocused) setIsReached(true);
  const wasDeferred = useRef(isDeferred);
  useLayoutEffect(() => {
    const handsFocus = wasDeferred.current && !isDeferred && isReached;
    wasDeferred.current = isDeferred;
    return handsFocus ? focusWithRetry(() => findTextBox(rootRef.current)) : undefined;
  });
  return isDeferred;
}
