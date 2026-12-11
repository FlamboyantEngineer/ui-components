'use client';

import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { CommentComposer } from '../comment-composer/comment-composer.js';
import type { CommentThreadProps } from './comment-thread.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';

/**
 * The caller's composer, or the default one when the thread takes replies. While replying is not
 * possible it stays mounted but hidden, so an unsent reply and a pending one outlast a resolve or a
 * read-only spell.
 */
export function ThreadComposer({
  composer,
  onReply,
  onReplyError,
  mentions,
  isFirst,
  isHidden,
}: Pick<CommentThreadProps, 'composer' | 'onReply' | 'onReplyError' | 'mentions'> & {
  isFirst: boolean;
  isHidden: boolean;
}) {
  const strings = useText(contentStrings);
  const content =
    composer ??
    (onReply ? (
      <CommentComposer
        onSubmit={onReply}
        onSubmitError={onReplyError}
        mentions={mentions}
        label={isFirst ? strings.addComment : strings.reply}
        submitLabel={isFirst ? strings.comment : strings.reply}
      />
    ) : null);
  return isEmptyNode(content) ? null : (
    <div {...hooks.slot('composer')} hidden={isHidden || undefined}>
      {content}
    </div>
  );
}
