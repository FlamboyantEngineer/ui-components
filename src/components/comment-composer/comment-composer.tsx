'use client';

import { type FocusEvent, type KeyboardEvent, useState } from 'react';
import { useControlledHandover } from '../../core/controllable-state.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, CallbackResult, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings, tableStrings } from '../../core/strings/index.js';
import { containsFocus, getComposedActiveElement } from '../../utils/composed-focus.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isHTMLElement } from '../../utils/is-element.js';
import { createJsonCodec } from '../../utils/json-codec.js';
import { useDraftStorage } from '../../utils/use-draft-storage.js';
import { useDraftSubmission } from '../../utils/use-draft-submission.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { Button } from '../button/button.js';
import { InlineError } from '../inline-error/inline-error.js';
import { TextField } from '../text-field/text-field.js';
import type { CommentMentionFieldProps, CommentMentions } from './comment-mentions.js';
import { findTextBox, StandInField, useMentionsDeferred } from './deferred-mentions.js';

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
}

const hooks = createHooks('comment-composer', ['field', 'actions', 'cancel', 'submit', 'error']);

/** A stored draft, which is a string or falls back to the default. */
const draftCodec = createJsonCodec((value) => {
  if (typeof value !== 'string') throw new TypeError('A comment draft is a string.');
  return value;
});

/** Whether a key press is the submit chord, Ctrl+Enter or Command+Enter. */
function isSubmitChord(event: KeyboardEvent): boolean {
  return event.key === 'Enter' && (event.ctrlKey || event.metaKey);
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
  const [own, setOwn, flush] = useDraftStorage({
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
    draft,
    setDraft: (next) => {
      if (hasFailed) setFailed(false);
      if (value === undefined) setOwn(next);
      onChange?.(next);
    },
  });
  const isPending = submission.isSubmitting;
  const hasText = draft.trim() !== '';
  const canAct = !isDisabled && !isPending;
  const canSubmit = hasText && canAct;
  const submit = (onSent?: () => void) => {
    if (!canSubmit) return;
    if (hasFailed) setFailed(false);
    submission.send(draft, true);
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
    showsActions: !actionsOnFocus || isFocused || hasText || isPending,
    isPending,
    hasFailed,
    setDraft: submission.setDraft,
    canSubmit,
    canCancel:
      canAct && (hasText || onCancel !== undefined || (actionsOnFocus === true && isFocused)),
    submit,
    cancel,
  };
}

/**
 * Submits on the chord, and cancels on Escape while there is something to cancel. A key that
 * belongs to an input method composition is left to the input method and the surface around.
 */
function handleComposerKey(event: KeyboardEvent, actions: ComposerActions, cancel: () => void) {
  if (isComposingKey(event.nativeEvent)) return;
  if (isSubmitChord(event)) {
    event.preventDefault();
    actions.submit();
  } else if (event.key === 'Escape' && actions.canCancel) {
    event.preventDefault();
    event.stopPropagation();
    cancel();
  }
}

/**
 * The text box: a multi-line `TextField`, the one `mentions` draws, or its stand-in, which stays
 * while the field it hands over to focuses itself. Each keeps its place, so neither is drawn anew
 * and loses focus as the other comes or goes.
 */
function ComposerField({
  field,
  draftKey,
  mentions,
  phase,
}: {
  field: CommentMentionFieldProps;
  draftKey: string | undefined;
  mentions: CommentMentions | undefined;
  phase: ReturnType<typeof useMentionsDeferred>;
}) {
  if (mentions) {
    return (
      <>
        {phase === 'field' ? null : <StandInField field={field} />}
        {phase === 'deferred'
          ? null
          : mentions.renderField({
              ...field,
              draftKey,
              autoFocus: phase === 'handing' || field.autoFocus,
            })}
      </>
    );
  }
  return <TextField {...field} labelLayout="control-only" multiline tracksChanges={false} />;
}

/**
 * Whether focus is in the composer: it enters, or leaves for somewhere outside it, when `onLeave`
 * runs.
 */
function useFocusWithin(onLeave: () => void) {
  const [isFocused, setIsFocused] = useState(false);
  return {
    isFocused,
    focusHandlers: {
      onFocus: () => setIsFocused(true),
      onBlur: (event: FocusEvent<HTMLDivElement>) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setIsFocused(false);
        onLeave();
      },
    },
  };
}

/** Takes focus out of the composer, so a composer with `actionsOnFocus` folds its actions away. */
function leaveComposer(root: HTMLElement | null) {
  if (!root || !containsFocus(root)) return;
  const active = getComposedActiveElement(root);
  if (isHTMLElement(active)) active.blur();
}

/** Cancel, while there is something to cancel, and submit. */
function ComposerButtons({
  actions,
  submitLabel,
  cancel,
  onSubmitted,
}: {
  actions: ComposerActions;
  submitLabel: string;
  cancel: () => void;
  onSubmitted: () => void;
}) {
  const strings = useText(commonStrings, contentStrings, tableStrings);
  return (
    <div {...hooks.slot('actions')}>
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
  const phase = useMentionsDeferred({ mentions, deferMentions, draft, isFocused, rootRef });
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
        phase={phase}
        draftKey={
          persistKey === undefined
            ? undefined
            : `${value === undefined ? 'stored' : 'controlled'}:${persistKey}`
        }
        field={{
          className: hooks.slotClass('field'),
          label: fieldLabel,
          placeholder: placeholder ?? fieldLabel,
          value: draft,
          onChange: actions.setDraft,
          isDisabled,
          autoFocus,
          minRows,
        }}
      />
      {actions.showsActions ? (
        <ComposerButtons
          actions={actions}
          submitLabel={submitLabel ?? strings.comment}
          cancel={cancel}
          onSubmitted={focusTextBox}
        />
      ) : null}
      {actions.hasFailed ? (
        <InlineError className={hooks.slotClass('error')}>{strings.actionFailed}</InlineError>
      ) : null}
    </div>
  );
}
