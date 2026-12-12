'use client';

// The plain text area a comment composer draws in its mention field's place until the reader comes
// to it (UIC-COMMENT-COMPOSER-2.6), and how it hands the field focus then.

import { type RefObject, useLayoutEffect, useState } from 'react';
import { containsFocus, getComposedActiveElement } from '../../utils/composed-focus.js';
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
      autoFocus={field.autoFocus}
      onChange={(event) => field.onChange(event.target.value)}
    />
  );
}

const holdsMention = (mentions: CommentMentions, draft: string) =>
  mentions.parse(draft).some((segment) => segment.kind === 'mention');

/** Which text box a deferring composer draws: the plain one, both while handing over, or the field. */
type DeferredPhase = 'deferred' | 'handing' | 'field';

/** Whether focus has gone from the plain box into the field, or elsewhere in the composer. */
const fieldHoldsFocus = (root: HTMLElement) =>
  containsFocus(root) && getComposedActiveElement(root)?.tagName !== 'TEXTAREA';

/**
 * Which text box the composer draws now (UIC-COMMENT-COMPOSER-2.6). Focus entering the plain box
 * draws the field beside it, which focuses itself once its editor exists; the plain box keeps focus
 * and typing until then, so no key is lost in between, and goes once focus has moved on.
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
}): DeferredPhase {
  const [reached, setReached] = useState<DeferredPhase>('deferred');
  const defers =
    reached !== 'field' &&
    mentions !== undefined &&
    deferMentions &&
    !holdsMention(mentions, draft);
  const phase = defers ? reached : 'field';
  if (mentions && isFocused && reached !== 'field') {
    if (!defers) setReached('field');
    else if (reached === 'deferred') setReached('handing');
  }
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (phase !== 'handing' || !root) return undefined;
    const moveOn = () => {
      if (fieldHoldsFocus(root)) setReached('field');
    };
    moveOn();
    root.addEventListener('focusin', moveOn);
    return () => root.removeEventListener('focusin', moveOn);
  }, [phase, rootRef]);
  return phase;
}
