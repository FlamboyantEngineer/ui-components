'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { isThenable } from '../../utils/is-thenable.js';
import { toErrorMessage } from '../../utils/to-error-message.js';
import { useLatest } from '../../utils/use-latest.js';
import { CommentComposer } from '../comment-composer/comment-composer.js';
import type { CommentImages } from '../comment-composer/comment-images.js';
import type { CommentMentions } from '../comment-composer/comment-mentions.js';
import { InlineError } from '../inline-error/inline-error.js';
import type { CommentEditorOptions, CommentThreadReplyProps } from './comment-thread-reply.js';
import { PlainCommentText } from './plain-comment-text.js';

/** The editor owns the alert for both the built-in and the caller's editor. */
const showsFailureBelow = () => undefined;

interface ReplyEditorProps extends Pick<
  CommentThreadReplyProps,
  'renderEditor' | 'mentions' | 'images'
> {
  text: string;
  onEdit: NonNullable<CommentThreadReplyProps['onEdit']>;
  onClose: () => void;
  isBusy: () => boolean;
  isDeleting: boolean;
  errorClassName: string;
}

/**
 * Each opening mounts its own editor. A caller may keep callbacks during an upload, so closing
 * retires them immediately, even if another editor has since opened for the same reply.
 */
function useEditSession({ onEdit, onClose, isBusy, text }: ReplyEditorProps) {
  const strings = useText(commonStrings);
  const latest = useLatest({ onEdit, onClose, isBusy });
  const [accepted, setAccepted] = useState(false);
  const [defaultValue] = useState(text);
  const [failure, setFailure] = useState<string | null>(null);
  const live = useRef(true);
  const saving = useRef(false);
  const changed = useRef(false);
  useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // Activity pauses effects but preserves state. Only a still-mounted editor can consume acceptance.
  useLayoutEffect(() => {
    if (accepted) latest.current.onClose();
  }, [accepted, latest]);
  const onCancel = () => {
    if (!live.current) return;
    live.current = false;
    latest.current.onClose();
  };
  const onChange = () => {
    if (saving.current) changed.current = true;
  };
  const onSubmit = (edited: string) => {
    if (!live.current || saving.current || latest.current.isBusy()) return;
    saving.current = true;
    changed.current = false;
    setFailure(null);
    const succeed = () => {
      if (changed.current) saving.current = false;
      else setAccepted(true);
    };
    const fail = (cause: unknown) => {
      saving.current = false;
      setFailure(toErrorMessage(cause, strings.actionFailed));
      throw cause;
    };
    let result: CallbackResult;
    try {
      result = latest.current.onEdit(edited);
    } catch (error) {
      return fail(error);
    }
    if (!isThenable(result)) return succeed();
    return Promise.resolve(result).then(succeed, fail);
  };
  const options: CommentEditorOptions = { defaultValue, onSubmit, onCancel };
  return { options, onChange, failure };
}

export function ReplyEditor(props: ReplyEditorProps) {
  const strings = useText(commonStrings, contentStrings);
  const { options, onChange, failure } = useEditSession(props);
  return (
    <>
      {props.renderEditor ? (
        props.renderEditor(options)
      ) : (
        <CommentComposer
          {...options}
          onChange={onChange}
          onSubmitError={showsFailureBelow}
          isDisabled={props.isDeleting}
          mentions={props.mentions}
          images={props.images}
          label={strings.editComment}
          submitLabel={strings.save}
          autoFocus
        />
      )}
      {failure === null ? null : (
        <InlineError className={props.errorClassName}>{failure}</InlineError>
      )}
    </>
  );
}

/**
 * The comment's text as its body, with its mentions as chips when there are mentions and its
 * images when there are images.
 */
export function ReplyText({
  text,
  mentions,
  images,
}: {
  text: string;
  mentions: CommentMentions | undefined;
  images: CommentImages | undefined;
}) {
  if (!mentions && !images) return text;
  return <PlainCommentText text={text} parse={mentions?.parse} images={images} />;
}
