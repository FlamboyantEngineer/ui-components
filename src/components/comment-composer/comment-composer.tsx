'use client';

import type { RefObject } from 'react';
import { useControlledHandover } from '../../core/controllable-state.js';
import type { BaseProps, CallbackResult, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, tableStrings } from '../../core/strings/index.js';
import { createJsonCodec } from '../../utils/json-codec.js';
import { useDraftStorage } from '../../utils/use-draft-storage.js';
import { useDraftSubmission } from '../../utils/use-draft-submission.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Button } from '../button/button.js';
import { InlineError } from '../inline-error/inline-error.js';
import { commentComposerHooks as hooks } from './comment-composer-hooks.js';
import { AddImageButton, useComposerImages, useStoredImages } from './comment-composer-images.js';
import { handleComposerKey, leaveComposer, useFocusWithin } from './comment-composer-keys.js';
import type { CommentImages } from './comment-images.js';
import type { CommentImageInsert, CommentMentions } from './comment-mentions.js';
import { ComposerField, findTextBox, useMentionsDeferred } from './deferred-mentions.js';

export interface CommentComposerProps extends BaseProps, RefProps<HTMLDivElement> {
  /** The draft, controlled. */
  value?: string | undefined;
  /** The draft a new composer starts with, uncontrolled. Defaults to empty. */
  defaultValue?: string | undefined;
  /** Called with the draft as it changes. */
  onChange?: ((value: string) => void) | undefined;
  /**
   * Called with the full draft, including whitespace. A blank draft cannot be submitted. A returned
   * promise keeps the composer pending until it settles. Acceptance clears only the unchanged
   * draft and a rejection keeps it.
   */
  onSubmit: (text: string) => CallbackResult;
  /**
   * Handles a throw or rejection from `onSubmit`. Omit to show the localized `actionFailed` alert
   * beside the draft. Either way, the draft stays for another try.
   */
  onSubmitError?: ((cause: unknown) => void) | undefined;
  /** Called when the reader cancels, after the draft clears. Shows Cancel even while the draft is empty. */
  onCancel?: (() => void) | undefined;
  /** Names the text box. Defaults to the provider's `addComment` string. */
  label?: string | undefined;
  /** A hint shown while the draft is empty. Defaults to `label`. */
  placeholder?: string | undefined;
  /** The submit button's label. Defaults to the provider's `comment` string. */
  submitLabel?: string | undefined;
  /** Keeps an uncontrolled draft in the provider storage under this key, across remounts. */
  persistKey?: string | undefined;
  /** Refuses typing, submitting and cancelling. */
  isDisabled?: boolean | undefined;
  /** Focuses the text box when the composer mounts. */
  autoFocus?: boolean | undefined;
  /** The rows the text box shows at least; it grows with its text from there. Defaults to 2. */
  minRows?: number | undefined;
  /**
   * Shows Cancel and submit only while focus is in the composer or the draft is not empty. Cancel
   * shows on focus even while the draft is empty, and then also takes focus out of the composer.
   */
  actionsOnFocus?: boolean | undefined;
  /**
   * Lets `@` mention people, from `createCommentMentions`: the draft and the submitted text hold
   * each mention as its token. Keep the object stable: a new one asks its source again.
   */
  mentions?: CommentMentions | undefined;
  /**
   * With `mentions`, draws the plain text box in their field's place until the reader comes to
   * it: while true, focus has not entered the composer and the draft holds no mention. Focus entering
   * hands the draft and focus to the mention field, which then stays. For a composer far from view,
   * such as one of many comment cards, so it costs a text box rather than an editor.
   */
  deferMentions?: boolean | undefined;
  /**
   * Takes images, from `createCommentImages`: pasted and dropped image files and those the add
   * image button chooses are stored through the host and written into the text where they go, as
   * `![alt|size](source)`. Keep the object stable.
   */
  images?: CommentImages | undefined;
}

/** A stored draft, which is a string or falls back to the default. */
const draftCodec = createJsonCodec((value) => {
  if (typeof value !== 'string') throw new TypeError('A comment draft is a string.');
  return value;
});

/** Where the mention field keeps its own state for a stored or controlled draft, if anywhere. */
function toDraftKey(persistKey: string | undefined, isStored: boolean) {
  return persistKey === undefined
    ? undefined
    : `${isStored ? 'stored' : 'controlled'}:${persistKey}`;
}

type ComposerActions = ReturnType<typeof useComposerActions>;

/** Keeps the draft and its submit feedback together when switching threads or storage adapters. */
function useComposerActions(
  {
    value,
    defaultValue = '',
    onChange,
    persistKey,
  }: Pick<CommentComposerProps, 'value' | 'defaultValue' | 'onChange' | 'persistKey'>,
  {
    onSubmit,
    onSubmitError,
    onCancel,
    isDisabled,
    actionsOnFocus,
  }: Pick<
    CommentComposerProps,
    'onSubmit' | 'onSubmitError' | 'onCancel' | 'isDisabled' | 'actionsOnFocus'
  >,
) {
  const [own, setOwn, flush, replaceOwn] = useDraftStorage({
    value,
    persistKey,
    initial: defaultValue,
    codec: draftCodec,
    isEmpty: (draft) => draft === '',
  });
  useControlledHandover(value, persistKey === undefined ? setOwn : undefined);
  const draft = value ?? own;
  const { isFocused, focusHandlers } = useFocusWithin(flush);
  // The storage setter belongs to one key and adapter. A controlled draft bypasses storage.
  const [hasFailed, setFailed] = useStateFor(value === undefined ? setOwn : persistKey, false);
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
  const settled = useStoredImages(draft, submission.setDraft);
  const isPending = submission.isSubmitting;
  const hasText = draft.trim() !== '';
  const canAct = !isDisabled && !isPending;
  const canSubmit = hasText && canAct && !settled.isPending;
  const submit = (onSent?: () => void) => {
    if (!canSubmit) return;
    if (hasFailed) setFailed(false);
    if (settled.text !== draft) submission.setDraft(settled.text);
    submission.send(settled.text, true);
    onSent?.();
  };
  const cancel = () => {
    submission.setDraft('');
    onCancel?.();
  };
  return {
    draft,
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

/** Cancel, while there is something to cancel, and submit. */
function ComposerButtons({
  actions,
  submitLabel,
  cancel,
  onSubmitted,
  images,
  insertRef,
}: {
  actions: ComposerActions;
  submitLabel: string;
  cancel: () => void;
  onSubmitted: () => void;
  images: CommentImages | undefined;
  insertRef: RefObject<((inserts: readonly CommentImageInsert[]) => void) | null>;
}) {
  const strings = useText(commonStrings, contentStrings, tableStrings);
  return (
    <div {...hooks.slot('actions')}>
      {images ? (
        <AddImageButton images={images} insertRef={insertRef} isDisabled={!actions.canAct} />
      ) : null}
      {actions.canCancel ? (
        <Button size="sm" variant="ghost" className={hooks.slotClass('cancel')} onPress={cancel}>
          {strings.cancel}
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="primary"
        className={hooks.slotClass('submit')}
        isDisabled={!actions.canSubmit && !actions.isPending}
        isPending={actions.isPending}
        shortcut="Ctrl+Enter"
        onPress={() => actions.submit(onSubmitted)}
      >
        {submitLabel}
      </Button>
    </div>
  );
}

/** The files the last insertion refused, and a failed submit. */
function ComposerErrors({ refusedCount, hasFailed }: { refusedCount: number; hasFailed: boolean }) {
  const strings = useText(commonStrings, contentStrings);
  return (
    <>
      {refusedCount > 0 ? (
        <InlineError className={hooks.slotClass('error')}>
          {strings.imagesRefused(refusedCount)}
        </InlineError>
      ) : null}
      {hasFailed ? (
        <InlineError className={hooks.slotClass('error')}>{strings.actionFailed}</InlineError>
      ) : null}
    </>
  );
}

/**
 * A plain-text comment box: a multi-line `TextField` with submit and cancel buttons. Ctrl+Enter or
 * Command+Enter submits and Escape cancels. With `mentions`, `@` picks a person, who shows as a chip
 * and is submitted as a token in the text. A host with rich text passes its own composer where this
 * one is the default.
 */
export function CommentComposer({
  value,
  defaultValue,
  onChange,
  onSubmit,
  onSubmitError,
  onCancel,
  label,
  placeholder,
  submitLabel,
  persistKey,
  isDisabled = false,
  autoFocus,
  minRows = 2,
  actionsOnFocus,
  mentions,
  deferMentions,
  images,
  className,
  ref,
  ...rest
}: CommentComposerProps) {
  const strings = useText(commonStrings, contentStrings, tableStrings);
  const [rootRef, setRootRef] = useForwardedRef(ref);
  const requestFocus = useFocusRequest();
  const focusTextBox = () => requestFocus(() => findTextBox(rootRef.current));
  const actions = useComposerActions(
    { value, defaultValue, onChange, persistKey },
    { onSubmit, onSubmitError, onCancel, isDisabled, actionsOnFocus },
  );
  const { draft, isFocused, focusHandlers } = actions;
  // Cancel clears the draft; the focus then moves on to the text box, as the button goes, or out of
  // a composer whose actions show on focus, so they fold away.
  const cancel = () => {
    actions.cancel();
    if (actionsOnFocus) leaveComposer(rootRef.current);
    else focusTextBox();
  };
  const phase = useMentionsDeferred({ mentions, images, deferMentions, draft, isFocused, rootRef });
  const imageIntake = useComposerImages(draft);
  const data = { disabled: isDisabled, pending: actions.isPending, deferred: phase === 'deferred' };
  const fieldLabel = label ?? strings.addComment;
  return (
    <div
      {...rest}
      ref={setRootRef}
      {...hooks.root({ className, data })}
      {...focusHandlers}
      onKeyDown={(event) => handleComposerKey(event, actions, cancel)}
    >
      <ComposerField
        mentions={mentions}
        images={images}
        phase={phase}
        draftKey={toDraftKey(persistKey, value === undefined)}
        field={{
          className: hooks.slotClass('field'),
          label: fieldLabel,
          placeholder: placeholder ?? fieldLabel,
          value: draft,
          onChange: actions.setDraft,
          isDisabled,
          autoFocus,
          minRows,
          imageInsertRef: imageIntake.insertRef,
          onImagesRefused: (files) => imageIntake.setRefusedCount(files.length),
        }}
      />
      {actions.showsActions ? (
        <ComposerButtons
          actions={actions}
          submitLabel={submitLabel ?? strings.comment}
          cancel={cancel}
          onSubmitted={focusTextBox}
          images={images}
          insertRef={imageIntake.queueRef}
        />
      ) : null}
      <ComposerErrors refusedCount={imageIntake.refusedCount} hasFailed={actions.hasFailed} />
    </div>
  );
}
