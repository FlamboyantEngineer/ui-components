'use client';

import { memo, useState } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { CommentComposer } from '../comment-composer/comment-composer.js';
import type { CommentThreadProps, CommentThreadReplyOptions } from './comment-thread.js';
import { commentThreadHooks as hooks } from './comment-thread-hooks.js';

type ThreadComposerProps = Pick<
  CommentThreadProps,
  'composer' | 'composerVisibility' | 'reply' | 'mentions' | 'images' | 'isSelected'
> & {
  isFirst: boolean;
  canReply: boolean;
  isCollapsed: boolean;
};

const DefaultComposer = /* @__PURE__ */ memo(function DefaultComposer({
  visibility: _visibility,
  isFirst,
  ...options
}: CommentThreadReplyOptions & Pick<ThreadComposerProps, 'isFirst' | 'mentions' | 'images'>) {
  const strings = useText(contentStrings);
  return (
    <CommentComposer
      {...options}
      deferMentions={options.deferMentions ?? true}
      label={options.label ?? (isFirst ? strings.addComment : strings.reply)}
      submitLabel={options.submitLabel ?? (isFirst ? strings.comment : strings.reply)}
    />
  );
});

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
  const slot = { ...hooks.slot('composer'), hidden: hidden || undefined };
  if (!reply) {
    // A disabled fieldset excludes hidden controls from validation and submission. Keep any
    // caller-supplied legend below the wrapper so none of its descendants are exempt.
    return (
      <fieldset {...slot} role="presentation" disabled={hidden || props.isCollapsed}>
        <div>{composer}</div>
      </fieldset>
    );
  }
  return (
    <div {...slot}>
      <DefaultComposer
        {...reply}
        isFirst={props.isFirst}
        mentions={props.mentions}
        images={props.images}
      />
    </div>
  );
}
