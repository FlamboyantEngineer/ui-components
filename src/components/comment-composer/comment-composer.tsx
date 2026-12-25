'use client';

import { useLayoutEffect } from 'react';
import type { BaseProps, CallbackResult, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, tableStrings } from '../../core/strings/index.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Button } from '../button/button.js';
import { useScopedLock } from '../field/field.js';
import { InlineError } from '../inline-error/inline-error.js';
import { commentComposerHooks as hooks } from './comment-composer-hooks.js';
import { AddImageButton, type ImageQueue, type InsertImages } from './comment-composer-images.js';
import { handleComposerKey, leaveComposer } from './comment-composer-keys.js';
import type { CommentImages } from './comment-images.js';
import type { CommentMentions } from './comment-mentions.js';
import { ComposerField, findTextBox, useMentionsDeferred } from './deferred-mentions.js';
import { type ComposerActions, useComposerActions } from './use-comment-draft.js';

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

/** Where the mention field keeps its own state for a stored or controlled draft, if anywhere. */
function toDraftKey(persistKey: string | undefined, isStored: boolean) {
  return persistKey === undefined
    ? undefined
    : `${isStored ? 'stored' : 'controlled'}:${persistKey}`;
}

/** Cancel, while there is something to cancel, and submit. */
function ComposerButtons({
  actions,
  submitLabel,
  cancel,
  onSubmitted,
  images,
  insertImages,
}: {
  actions: ComposerActions;
  submitLabel: string;
  cancel: () => void;
  onSubmitted: () => void;
  images: CommentImages | undefined;
  insertImages: InsertImages;
}) {
  const strings = useText(commonStrings, contentStrings, tableStrings);
  return (
    <div {...hooks.slot('actions')}>
      {images ? (
        <AddImageButton
          images={images}
          insertImages={insertImages}
          draftVisit={actions.draftVisit}
          isDisabled={!actions.canAct}
        />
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

/** The composer's root, and where focus goes once the draft is sent or cancelled. */
function useComposerFocus(
  ref: CommentComposerProps['ref'],
  {
    cancelDraft,
    actionsOnFocus,
  }: Pick<CommentComposerProps, 'actionsOnFocus'> & { cancelDraft: () => void },
) {
  const [rootRef, setRootRef] = useForwardedRef(ref);
  const requestFocus = useFocusRequest();
  const focusTextBox = () => requestFocus(() => findTextBox(rootRef.current));
  // Cancel clears the draft; the focus then moves on to the text box, as the button goes, or out of
  // a composer whose actions show on focus, so they fold away.
  const cancel = () => {
    cancelDraft();
    if (actionsOnFocus) leaveComposer(rootRef.current);
    else focusTextBox();
  };
  return { rootRef, setRootRef, focusTextBox, cancel };
}

/** Which text box the composer draws, and the way of its images into it. */
function useComposerBox(
  options: Parameters<typeof useMentionsDeferred>[0],
  { insertRef, insertImages }: ImageQueue,
) {
  const { phase, drawField } = useMentionsDeferred(options);
  // How many files the last insertion refused shows until the next edit.
  const [refusedCount, setRefusedCount] = useStateFor(options.draft, 0);
  return {
    phase,
    insertImages,
    refusedCount,
    imageField: {
      imageInsertRef: insertRef,
      onImagesRefused: (files: readonly File[]) => setRefusedCount(files.length),
    },
    /** Takes files the plain text box was given, which only the field can show. */
    takeFiles: (files: readonly File[]) => {
      drawField();
      insertImages(files.map((file) => ({ file })));
    },
  };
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
  isDisabled: ownDisabled,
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
  // A read-only container takes no comment either, so its lock is the composer's disabled state.
  const { isLocked: isDisabled } = useScopedLock({ isDisabled: ownDisabled });
  const actions = useComposerActions(
    { value, defaultValue, onChange, persistKey },
    { onSubmit, onSubmitError, onCancel, isDisabled, actionsOnFocus },
  );
  const { draft, isFocused, isPending, adoptFocus, focusHandlers, imageQueue } = actions;
  const { rootRef, setRootRef, focusTextBox, cancel } = useComposerFocus(ref, {
    cancelDraft: actions.cancel,
    actionsOnFocus,
  });
  useLayoutEffect(() => adoptFocus(rootRef.current), [adoptFocus, rootRef]);
  const field = { mentions, images, deferMentions, draft, isFocused, rootRef };
  const box = useComposerBox(field, imageQueue);
  const data = { disabled: isDisabled, pending: isPending, deferred: box.phase === 'deferred' };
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
        phase={box.phase}
        onStandInFiles={box.takeFiles}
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
          ...box.imageField,
        }}
      />
      {actions.showsActions ? (
        <ComposerButtons
          actions={actions}
          submitLabel={submitLabel ?? strings.comment}
          cancel={cancel}
          onSubmitted={focusTextBox}
          images={images}
          insertImages={box.insertImages}
        />
      ) : null}
      <ComposerErrors refusedCount={box.refusedCount} hasFailed={actions.hasFailed} />
    </div>
  );
}
