'use client';

// The plain text area a comment composer draws in its mention field's place until the reader comes
// to it (UIC-COMMENT-COMPOSER-2.6), and how it hands the field focus then.

import { createContext, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { containsFocus, getComposedActiveElement } from '../../utils/composed-focus.js';
import { attachPastedFiles, useFileDrop } from '../../utils/use-file-drop.js';
import { PlainTextField } from '../text-field/plain-text-field.js';
import { type CommentImages, parseCommentImages } from './comment-images.js';
import type { CommentMentionFieldProps, CommentMentions } from './comment-mentions.js';

/** The editor reads the stand-in's selection as it takes focus, after the last native edit. */
export const StandInContext = createContext<RefObject<HTMLTextAreaElement | null> | undefined>(
  undefined,
);

/** The composer's text box, whichever field draws it. */
export function findTextBox(root: HTMLElement | null) {
  return root?.querySelector<HTMLElement>('textarea, [role="textbox"]');
}

/**
 * The plain text area in the field's place. Files dropped or pasted on it go to `onFiles`, when the
 * composer takes images, since the text area itself would leave them to the browser.
 */
function StandIn({
  field,
  inputRef,
  onFiles,
  onSelectingChange,
}: {
  field: CommentMentionFieldProps;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onFiles: ((files: readonly File[]) => void) | undefined;
  onSelectingChange: (isSelecting: boolean) => void;
}) {
  const takeFiles = field.isDisabled ? undefined : onFiles;
  const { dropProps } = useFileDrop(takeFiles);
  const endSelecting = () => onSelectingChange(false);
  return (
    <textarea
      {...dropProps}
      ref={inputRef}
      className={field.className}
      aria-label={field.label}
      placeholder={field.placeholder}
      rows={field.minRows}
      value={field.value}
      disabled={field.isDisabled}
      autoFocus={field.autoFocus}
      // Focus fires before a pointer places the caret. Let native selection finish first.
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        onSelectingChange(true);
      }}
      onPointerUp={endSelecting}
      onPointerCancel={endSelecting}
      onLostPointerCapture={endSelecting}
      onPaste={(event) => attachPastedFiles(event, takeFiles)}
      onChange={(event) => field.onChange(event.target.value)}
    />
  );
}

/** The two fields keep their places while focus moves so neither remounts during handoff. */
export function ComposerField({
  field,
  draftKey,
  mentions,
  images,
  phase,
  onStandInFiles,
}: {
  field: CommentMentionFieldProps;
  draftKey: string | undefined;
  mentions: CommentMentions | undefined;
  images: CommentImages | undefined;
  phase: DeferredPhase;
  /** Takes the files dropped or pasted on the stand-in, which only the field can show. */
  onStandInFiles: (files: readonly File[]) => void;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [isSelecting, setSelecting] = useState(false);
  const rich = mentions ?? images;
  if (!rich) {
    const { className, label, placeholder, value, onChange, isDisabled, autoFocus, minRows } =
      field;
    return (
      <PlainTextField
        {...{ className, label, placeholder, value, onChange, isDisabled, autoFocus, minRows }}
        labelLayout="control-only"
        multiline
        tracksChanges={false}
      />
    );
  }
  const showField = phase === 'field' || (phase === 'handing' && !isSelecting);
  return (
    <StandInContext value={inputRef}>
      {phase === 'field' ? null : (
        <StandIn
          field={field}
          inputRef={inputRef}
          onFiles={images ? onStandInFiles : undefined}
          onSelectingChange={setSelecting}
        />
      )}
      {showField
        ? rich.renderField({
            ...field,
            mentions,
            images,
            draftKey,
            autoFocus: phase === 'handing' || field.autoFocus,
          })
        : null}
    </StandInContext>
  );
}

/** Whether the draft holds a mention or an image, which only the rich field can show. */
const holdsToken = (
  mentions: CommentMentions | undefined,
  images: CommentImages | undefined,
  draft: string,
) =>
  (mentions?.parse(draft).some((segment) => segment.kind === 'mention') ?? false) ||
  (images !== undefined && parseCommentImages(draft).some((segment) => segment.kind === 'image'));

/** Which text box a deferring composer draws: the plain one, both while handing over, or the field. */
type DeferredPhase = 'deferred' | 'handing' | 'field';

/** The text box to draw, and how to draw the field at once. */
interface DeferredField {
  phase: DeferredPhase;
  drawField: () => void;
}

/** Whether the composer's focus is in the field or on another control, not in the plain box. */
const fieldHoldsFocus = (root: HTMLElement) =>
  containsFocus(root) && getComposedActiveElement(root)?.tagName !== 'TEXTAREA';

/**
 * Which text box the composer draws now (UIC-COMMENT-COMPOSER-2.6). Focus entering the plain box
 * draws the field beside it, which focuses itself once its editor exists; the plain box keeps focus
 * and typing until then, so no key is lost in between, and goes once focus has moved on. Focus on
 * another control, such as the add image button, draws the field at once and stays where it is.
 * `drawField` draws it for what only the field can take.
 */
export function useMentionsDeferred({
  mentions,
  images,
  deferMentions = false,
  draft,
  isFocused,
  rootRef,
}: {
  mentions: CommentMentions | undefined;
  images: CommentImages | undefined;
  deferMentions?: boolean | undefined;
  draft: string;
  isFocused: boolean;
  rootRef: RefObject<HTMLElement | null>;
}): DeferredField {
  const [reached, setReached] = useState<DeferredPhase>('deferred');
  const isRich = mentions !== undefined || images !== undefined;
  const defers =
    reached !== 'field' && isRich && deferMentions && !holdsToken(mentions, images, draft);
  if (isRich && isFocused && reached !== 'field' && !defers) setReached('field');
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!defers || !isFocused || !root) return undefined;
    const follow = () => setReached(fieldHoldsFocus(root) ? 'field' : 'handing');
    follow();
    root.addEventListener('focusin', follow);
    return () => root.removeEventListener('focusin', follow);
  }, [defers, isFocused, rootRef]);
  // While the field takes over, it is drawn already and the plain box goes once focus moves on.
  const drawField = () => setReached((now) => (now === 'deferred' ? 'field' : now));
  return { phase: defers ? reached : 'field', drawField };
}
