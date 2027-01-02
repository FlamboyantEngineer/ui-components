'use client';

import { type FocusEvent, type Ref, type RefObject, useCallback, useMemo, useRef } from 'react';
import type { CallbackResult } from '../../../core/props.js';
import type { DraftSession } from '../../../utils/use-draft-submission.js';
import type { AvatarIdentity } from '../../avatar/avatar.js';
import { useScopedLock } from '../../field/field.js';
import { ComposerFrame } from '../composer-frame.js';
import { composerHooks as hooks } from '../composer-hooks.js';
import { type ComposerKeys, useComposerKeys } from '../composer-keys.js';
import {
  createMessageCodec,
  emptyMessage,
  type MessageComposerMessage,
} from '../composer-message.js';
import type { MessageComposerSharedProps } from '../message-composer.js';
import type { MessageReferenceResolver } from '../message-reference.js';
import { type ComposerFormat, useComposerState } from '../use-composer-state.js';
import type { MessageComposerRange } from './composer-edits.js';
import type { PlainField } from './composer-field.js';
import { ComposerDraftLinks, useWebLinkProps } from './composer-links.js';
import type { MessageComposerPaste, MessageComposerPasteResult } from './composer-paste.js';
import type { ComposerPillOptions } from './composer-pill.js';
import type { PillAttributes } from './composer-schema.js';
import type { MessageComposerTrigger } from './composer-triggers.js';
import { RichComposerEditor, type RichEditorHandle } from './rich-editor.js';
import { type MessageComposerHandle, useComposerHandle } from './use-composer-handle.js';

export type { MessageComposerRange } from './composer-edits.js';
export type { MessageComposerPaste, MessageComposerPasteResult } from './composer-paste.js';
export type {
  MessageComposerSuggestion,
  MessageComposerTrigger,
  MessageComposerTriggerContext,
} from './composer-triggers.js';
export type {
  MessageComposerContent,
  MessageComposerEditResult,
  MessageComposerHandle,
  MessageComposerInsertResult,
  MessageComposerRefusal,
  MessageComposerTokenInput,
} from './use-composer-handle.js';

/** A person `@` can mention: shown with their avatar in the list, then as a pill. */
export interface MessageComposerMention extends Pick<
  AvatarIdentity,
  'src' | 'initials' | 'colorKey'
> {
  id: string;
  /** The name shown in the list and in the pill, after `@`. */
  label: string;
  /** A second line in the list, such as a role. */
  description?: string | undefined;
}

/**
 * A command `/` offers: a pill for the host to act on when the message is sent, or, with `onRun`,
 * an action run at once.
 */
export interface MessageComposerCommand {
  id: string;
  /** The command's name, shown after `/`. */
  label: string;
  /** What the command does, shown beside it in the list. */
  description?: string | undefined;
  /** Runs when the reader picks the command, which then removes the typed `/` and query instead of inserting a pill. */
  onRun?: (() => void) | undefined;
}

export interface RichMessageComposerProps extends MessageComposerSharedProps {
  /** The message, controlled: Markdown text and its tokens. */
  value?: MessageComposerMessage | undefined;
  /** The message at first, uncontrolled. */
  defaultValue?: MessageComposerMessage | undefined;
  /** Called with the message after each edit. */
  onChange?: ((value: MessageComposerMessage) => void) | undefined;
  /**
   * Called with the message when the reader sends it; the composer then empties. A returned
   * promise holds sending until it settles, and the composer empties once it resolves.
   */
  onSubmit?: ((value: MessageComposerMessage) => CallbackResult) | undefined;
  /**
   * Called with the message when the reader sends it at once while a reply runs (the `sendNow`
   * chord), for a host that steers with it ahead of its queue; it settles as
   * `onSubmit` does. Without it, that chord sends through `onSubmit`.
   */
  onSubmitNow?: ((value: MessageComposerMessage) => CallbackResult) | undefined;
  /** The message being edited: while set, the composer shows it in place of the draft, with Save and Cancel. */
  editValue?: MessageComposerMessage | undefined;
  /**
   * The reader's earlier messages, oldest first, which the Up and Down arrows recall with their
   * pills, so a recalled command or mention is sent as a token again.
   */
  history?: readonly MessageComposerMessage[] | undefined;
  /** The people `@` mentions. */
  mentions?: readonly MessageComposerMention[] | undefined;
  /** The commands `/` offers. */
  commands?: readonly MessageComposerCommand[] | undefined;
  /**
   * The host's own triggers, each a character that opens its vocabulary from a source answered at
   * once or later; one with the character `@` or `/` takes its place from `mentions` or `commands`.
   * Keep the array and its sources stable: a new source asks again.
   */
  triggers?: readonly MessageComposerTrigger[] | undefined;
  /** Looks up how a record reference's chip shows its record: name, icon, link, preview or unavailability. */
  getReference?: MessageReferenceResolver | undefined;
  onFocus?: ((event: FocusEvent<HTMLDivElement>) => void) | undefined;
  onBlur?: ((event: FocusEvent<HTMLDivElement>) => void) | undefined;
  /** The editable text box. */
  ref?: Ref<HTMLDivElement> | undefined;
  /**
   * Receives the handle for the host's own controls outside the composer: insertion, the draft,
   * the selection and range replacement.
   */
  handleRef?: Ref<MessageComposerHandle> | undefined;
  /**
   * Called with the selection, or the caret as a collapsed range, in the shown message's text
   * whenever it changes, by an edit too.
   */
  onSelectionChange?: ((range: MessageComposerRange) => void) | undefined;
  /**
   * Sees pasted text first, with the range it replaces: answer nothing to paste it as plain text,
   * `null` to refuse it, a fragment to paste in its place, or a promise of one: the plain text then
   * goes in at once and the fragment replaces it once it resolves, if the pasted text is still
   * there unchanged in the same draft.
   */
  onPaste?: ((paste: MessageComposerPaste) => MessageComposerPasteResult) | undefined;
  /** The element the completion list stays inside, such as an editor's stage. Defaults to the body. */
  completionBoundary?: Element | null | undefined;
  /**
   * Makes web addresses reference chips that open them: each one in pasted text that `onPaste`
   * leaves plain, and each one typed, in the message sent. A button after the start controls
   * opens the draft's addresses, since a press in the text box edits. Off by default.
   */
  webLinks?: boolean | undefined;
  /** Hears the web address the reader opened from the draft's button, with `webLinks`. */
  onOpenLink?: ((address: string) => void) | undefined;
}

/** The rich text box alone, for a host component with its own buttons, keys and sending. */
interface RichMessageFieldProps extends Pick<
  RichMessageComposerProps,
  | 'className'
  | 'aria-label'
  | 'placeholder'
  | 'isDisabled'
  | 'triggers'
  | 'persistKey'
  | 'minRows'
  | 'maxRows'
  | 'completionBoundary'
> {
  field?: PlainField | undefined;
  value: MessageComposerMessage;
  onChange: (value: MessageComposerMessage) => void;
  /** Replacing the source restarts an open lookup without resetting the editor's history. */
  completionSource?: object | undefined;
  /** Focuses the text box when it mounts, once its editable exists. */
  autoFocus?: boolean | undefined;
  /** Draws the images written in the text. */
  renderImage?: ComposerPillOptions['renderImage'];
  /** Receives the editor's handle, for the component around the field to insert into it. */
  editorRef?: RefObject<RichEditorHandle | null> | undefined;
}

/** The field takes no chord: every key it does not use reaches the component around it. */
const fieldKeys: ComposerKeys = { submit: [], submitNow: [] };

const richFormat: ComposerFormat<MessageComposerMessage> = {
  empty: emptyMessage,
  toText: (message) => message.text,
  codec: createMessageCodec(
    (message) => message,
    (message) => message,
  ),
};

/**
 * `MessageComposer`'s rich mode, on ProseMirror: mentions and commands as atomic pills chosen from
 * the completion list or inserted by a menu item, record references as atomic record chips, Markdown as typed with code blocks after three
 * backticks and Ctrl+B or Ctrl+I wrapping the selection, plain-text paste, and the plain composer's
 * frame, sending, attaching, editing, recall and draft. It sends Markdown text with the pills'
 * token ranges.
 */
export function RichMessageComposer(props: RichMessageComposerProps) {
  return <RichComposer {...props} />;
}

/** Chat supplies a reply session so acceptance can clear its quote and text atomically. */
export function RichComposer(
  given: RichMessageComposerProps & { draftSession?: DraftSession | undefined },
) {
  const { isLocked: isDisabled } = useScopedLock(given);
  const props = useWebLinkProps({ ...given, isDisabled });
  const { isPending = false } = props;
  const state = useComposerState({
    ...props,
    isBlocked: isDisabled || (isPending && !props.allowsPendingSubmit),
    onSubmitNow: isPending && !isDisabled ? props.onSubmitNow : undefined,
    format: richFormat,
  });
  const keys = useComposerKeys(props.shortcuts, { isPending, isEditing: state.isEditing });
  const rootRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<RichEditorHandle | null>(null);
  // A disabled composer takes nothing from its tools, such as an emoji chosen as it locked.
  const insertText = useCallback(
    (text: string) => {
      if (!isDisabled) handleRef.current?.insertText(text);
    },
    [isDisabled],
  );
  const insertPill = useCallback(
    (pill: PillAttributes) => {
      if (!isDisabled) handleRef.current?.insertPill(pill);
    },
    [isDisabled],
  );
  const focusInput = useCallback(() => handleRef.current?.focus(), []);
  useComposerHandle({ handleRef: props.handleRef, editorRef: handleRef, state, isDisabled });
  const startControls = props.webLinks ? (
    <>
      {props.startControls}
      <ComposerDraftLinks message={state.value} onOpenLink={props.onOpenLink} />
    </>
  ) : (
    props.startControls
  );
  return (
    <ComposerFrame
      props={{ ...props, startControls }}
      rootRef={rootRef}
      model={{ ...state, keys, insertText, insertPill, focusInput }}
    >
      <RichComposerEditor
        props={props}
        state={state}
        keys={keys}
        rootRef={rootRef}
        handleRef={handleRef}
      />
    </ComposerFrame>
  );
}

/**
 * The rich composer's text box without its frame: pills from the host's triggers, chosen from the
 * completion list, inside a `ui-message-composer` root that anchors the list. It sends nothing:
 * Enter breaks the line and the other keys reach the component around it.
 */
export function RichMessageField({
  className,
  autoFocus,
  completionSource,
  field,
  editorRef,
  renderImage,
  ...props
}: RichMessageFieldProps) {
  const { isDisabled = false } = props;
  const state = useComposerState({ ...props, isBlocked: true, format: richFormat });
  const fieldOwner = useMemo(
    () => ({ draft: state.owner, source: completionSource }),
    [state.owner, completionSource],
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const ownHandleRef = useRef<RichEditorHandle | null>(null);
  const handleRef = editorRef ?? ownHandleRef;
  return (
    <div {...hooks.root({ className, data: { disabled: isDisabled } })} ref={rootRef}>
      <RichComposerEditor
        props={props}
        state={state}
        keys={fieldKeys}
        fieldOwner={fieldOwner}
        field={field}
        rootRef={rootRef}
        handleRef={handleRef}
        autoFocus={autoFocus}
        renderImage={renderImage}
      />
    </div>
  );
}
