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
  /** Reads `$…$` and `$$…$$` as math in the Markdown formats. On by default. */
  math?: CommentTextProps['math'];
  /** Typesets math to MathML. Defaults to the provider's `renderMath`. */
  renderMath?: CommentTextProps['renderMath'];
  /** Web addresses written as plain text become links in the Markdown formats. Defaults to the thread's. */
  webLinks?: CommentTextProps['webLinks'];
  /** Links of the host's own schemes kept in the Markdown formats. Defaults to the thread's. */
  linkSchemes?: CommentTextProps['linkSchemes'];
};

const FormattedReply = /* @__PURE__ */ memo(function FormattedReply({
  format,
  renderMentionCard,
  math,
  renderMath,
  webLinks,
  linkSchemes,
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
          math={math}
          renderMath={renderMath}
          images={images}
          webLinks={webLinks ?? thread.webLinks}
          linkSchemes={linkSchemes ?? thread.linkSchemes}
        />
      )}
    </Reply>
  );
});

/** A reply whose body and editor use the same stored text and mention parser. */
export function CommentThreadReply(props: CommentThreadReplyProps) {
  return <FormattedReply key={props.id} {...props} />;
}
