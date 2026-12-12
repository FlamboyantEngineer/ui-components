'use client';

import { useState } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { CommentComposer } from '../comment-composer/comment-composer.js';
import type { CommentThreadProps } from './comment-thread.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';

type ThreadComposerProps = Pick<
  CommentThreadProps,
  'composer' | 'composerVisibility' | 'reply' | 'mentions' | 'isSelected'
> & {
  isFirst: boolean;
  canReply: boolean;
};

function DefaultComposer({ reply, mentions, isFirst }: ThreadComposerProps) {
  const strings = useText(contentStrings);
  if (!reply) return null;
  const { visibility: _visibility, ...options } = reply;
  return (
    <CommentComposer
      {...options}
      mentions={mentions}
      deferMentions={reply.deferMentions ?? true}
      label={reply.label ?? (isFirst ? strings.addComment : strings.reply)}
      submitLabel={reply.submitLabel ?? (isFirst ? strings.comment : strings.reply)}
    />
  );
}

/** A closed thread keeps a previously mounted composer and its draft, including a caller's own editor. */
export function ThreadComposer(props: ThreadComposerProps) {
  const { reply, composer, composerVisibility, isSelected, canReply } = props;
  const supplied = reply !== undefined || !isEmptyNode(composer);
  const [mounted, setMounted] = useState(supplied && canReply);
  const keep = supplied && (canReply || mounted);
  if (keep !== mounted) setMounted(keep);
  if (!keep) return null;
  const visibility = reply?.visibility ?? composerVisibility;
  const hidden = !canReply || (visibility === 'selected' && !isSelected);
  return (
    <div {...hooks.slot('composer')} hidden={hidden || undefined}>
      {reply ? <DefaultComposer {...props} /> : composer}
    </div>
  );
}
