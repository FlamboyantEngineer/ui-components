'use client';

// The comment composer's draft: where it is kept, sending and cancelling it, and which actions show
// for it (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-1).

import { useMemo, useState } from 'react';
import { useControlledHandover } from '../../core/controllable-state.js';
import { createJsonCodec } from '../../utils/json-codec.js';
import { useDraftStorage } from '../../utils/use-draft-storage.js';
import { useDraftSubmission } from '../../utils/use-draft-submission.js';
import { useStateFor } from '../../utils/use-state-for.js';
import type { CommentComposerProps } from './comment-composer.js';
import { createImageQueue, useStoredImages, useUploadRelease } from './comment-composer-images.js';
import { useFocusWithin } from './comment-composer-keys.js';

/** A stored draft, which is a string or falls back to the default. */
const draftCodec = createJsonCodec((value) => {
  if (typeof value !== 'string') throw new TypeError('A comment draft is a string.');
  return value;
});

type DraftActionProps = Pick<
  CommentComposerProps,
  'onSubmit' | 'onSubmitError' | 'onCancel' | 'isDisabled' | 'actionsOnFocus'
>;

export type ComposerActions = ReturnType<typeof useComposerActions>;

/** The draft where it is kept: the host's value, the provider's storage or the composer itself. */
function useKeptDraft({
  value,
  defaultValue = '',
  persistKey,
}: Pick<CommentComposerProps, 'value' | 'defaultValue' | 'persistKey'>) {
  const [own, setOwn, flush, replaceOwn] = useDraftStorage({
    value,
    persistKey,
    initial: defaultValue,
    codec: draftCodec,
    isEmpty: (draft) => draft === '',
  });
  useControlledHandover(value, persistKey === undefined ? setOwn : undefined);
  // The storage setter belongs to one key and adapter. A controlled draft bypasses storage.
  const draftOwner = value === undefined ? setOwn : persistKey;
  const [sent, setSent] = useState(0);
  return {
    draft: value ?? own,
    draftOwner,
    /** Stays the same object while the composer shows one draft, up to its sending or cancelling. */
    draftVisit: useMemo(() => ({ draftOwner, sent }), [draftOwner, sent]),
    startVisit: () => setSent((count) => count + 1),
    setOwn,
    flush,
    replaceOwn,
  };
}

/** Keeps the draft and its submit feedback together when switching threads or storage adapters. */
export function useComposerActions(
  {
    value,
    defaultValue,
    onChange,
    persistKey,
  }: Pick<CommentComposerProps, 'value' | 'defaultValue' | 'onChange' | 'persistKey'>,
  { onSubmit, onSubmitError, onCancel, isDisabled, actionsOnFocus }: DraftActionProps,
) {
  const kept = useKeptDraft({ value, defaultValue, persistKey });
  const { draft, draftOwner, draftVisit, setOwn, flush, replaceOwn } = kept;
  const { isFocused, focusHandlers } = useFocusWithin(flush);
  const [hasFailed, setFailed] = useStateFor(draftOwner, false);
  const releaseUploads = useUploadRelease(draft, draftOwner);
  const submission = useDraftSubmission({
    onSubmit,
    onSubmitError: onSubmitError ?? (() => setFailed(true)),
    persistKey,
    empty: '',
    codec: draftCodec,
    isControlled: value !== undefined,
    storedDraft: {
      flush,
      clear: () => {
        replaceOwn('');
        onChange?.('');
      },
    },
    draft,
    setDraft: (next) => {
      if (hasFailed) setFailed(false);
      if (value === undefined) setOwn(next);
      onChange?.(next);
    },
  });
  const [imageQueue] = useState(createImageQueue);
  const settled = useStoredImages(draft, submission.setDraft, imageQueue);
  const isPending = submission.isSubmitting;
  const hasText = draft.trim() !== '';
  const canAct = !isDisabled && !isPending;
  const canSubmit = hasText && canAct && !settled.isPending;
  const submit = (onSent?: () => void) => {
    if (!canSubmit) return;
    if (hasFailed) setFailed(false);
    if (settled.text !== draft) submission.setDraft(settled.text);
    submission.send(settled.text, true);
    // Undo no longer reaches an image deleted from what was sent; the images it names are stored.
    releaseUploads();
    kept.startVisit();
    onSent?.();
  };
  const cancel = () => {
    releaseUploads();
    kept.startVisit();
    submission.setDraft('');
    onCancel?.();
  };
  return {
    draft,
    draftVisit,
    imageQueue,
    isFocused,
    focusHandlers,
    ...showActions({ canAct, hasText, isPending, isFocused, onCancel, actionsOnFocus }),
    canAct,
    isPending,
    hasFailed,
    setDraft: submission.setDraft,
    canSubmit,
    submit,
    cancel,
  };
}

/**
 * Whether the actions show, and Cancel among them: Cancel shows while there is something to
 * cancel, a draft, `onCancel`, or focus in a composer whose actions show on focus.
 */
function showActions({
  canAct,
  hasText,
  isPending,
  isFocused,
  onCancel,
  actionsOnFocus,
}: Pick<CommentComposerProps, 'onCancel' | 'actionsOnFocus'> & {
  canAct: boolean;
  hasText: boolean;
  isPending: boolean;
  isFocused: boolean;
}) {
  return {
    showsActions: !actionsOnFocus || isFocused || hasText || isPending,
    canCancel:
      canAct && (hasText || onCancel !== undefined || (actionsOnFocus === true && isFocused)),
  };
}
