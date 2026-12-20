'use client';

import { memo, useContext } from 'react';
import { CommentText, type CommentTextProps } from '../comment-text.js';
import { CommentThreadContext } from '../comment-thread-context.js';
import {
  CommentThreadReply as Reply,
  type CommentThreadReplyProps as ReplyProps,
} from '../comment-thread-reply.js';

export type CommentThreadReplyProps = ReplyProps & {
  /** How the stored text reads. Caller children take precedence over this body. */
  format?: CommentTextProps['format'];
  /** The preview to open from a mention chip outside a link or task label. */
  renderMentionCard?: CommentTextProps['renderCard'];
};

const FormattedReply = memo(function FormattedReply({
  format,
  renderMentionCard,
  ...reply
}: CommentThreadReplyProps) {
  const thread = useContext(CommentThreadContext);
  const mentions = reply.mentions ?? thread.mentions;
  const images = reply.images ?? thread.images;
  return (
    <Reply {...reply}>
      {reply.children ?? (
        <CommentText
          text={reply.text ?? ''}
          format={format}
          parse={mentions?.parse}
          renderCard={renderMentionCard}
          images={images}
        />
      )}
    </Reply>
  );
});

/** A reply whose body and editor use the same stored text and mention parser. */
export function CommentThreadReply(props: CommentThreadReplyProps) {
  return <FormattedReply key={props.id} {...props} />;
}
