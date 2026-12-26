'use client';

import {
  type FocusEvent,
  type KeyboardEvent,
  type Ref,
  type RefObject,
  type TextareaHTMLAttributes,
  useCallback,
} from 'react';
import type { AriaLabellingProps, KeyboardEventProps } from '../../core/events.js';
import { TextArea } from '../../primitives/index.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { followShadowedCaret } from '../../utils/text-selection.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { toCompletionInputAttributes } from '../completion-list/completion-list.js';
import { type FieldTextInputProps, useFieldFormOwner } from '../field/field.js';
import { codeEditorHooks as hooks } from './code-editor-hooks.js';
import { CodeHighlight } from './code-highlight.js';
import { alignLayers, type CodeEditorModel } from './use-code-editor.js';

/**
 * The caller's props the text area takes as they are. Of the text-entry attributes it takes the
 * hint and the Enter key label; autofill, spelling and the virtual keyboard stay off for code.
 */
export interface CodeTextAreaProps
  extends
    AriaLabellingProps,
    KeyboardEventProps,
    Pick<FieldTextInputProps, 'placeholder' | 'enterKeyHint'> {
  /** The form name: a form submits the source under it. */
  name?: string | undefined;
  /** The id of the element holding the message for an invalid source. */
  'aria-errormessage'?: string | undefined;
  /** Submits on Enter in a single line, or Ctrl/Cmd+Enter in multiple lines, after completion. */
  onSubmit?: ((value: string) => void) | undefined;
  onFocus?: ((event: FocusEvent<HTMLTextAreaElement>) => void) | undefined;
  onBlur?: ((event: FocusEvent<HTMLTextAreaElement>) => void) | undefined;
}

/** What locks the text area and whether it reports a required source. */
interface CodeAreaLocks {
  isReadOnly: boolean;
  isDisabled: boolean;
  isRequired: boolean | undefined;
}

interface CodeAreaProps {
  model: CodeEditorModel;
  value: string;
  wrap: 'soft' | 'off';
  /** `false` turns typed and pasted line breaks into spaces. */
  multiline: boolean;
  id: string | undefined;
  /** The caller's text area props, without data attributes. */
  props: CodeTextAreaProps;
  locks: CodeAreaLocks;
  inputRef: Ref<HTMLTextAreaElement>;
  caretRef: RefObject<HTMLSpanElement | null>;
  isInvalid: boolean;
  describedBy: string | undefined;
  /** The completion list's id, when the editor offers completions. */
  listId: string | undefined;
}

type TextAreaAttributes = TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Submission follows completion acceptance and precedes native line editing. */
function submitCode(
  event: KeyboardEvent<HTMLTextAreaElement>,
  props: CodeTextAreaProps,
  { multiline, locks }: Pick<CodeAreaProps, 'multiline' | 'locks'>,
): boolean {
  const isCommand = multiline ? event.ctrlKey || event.metaKey : !event.ctrlKey && !event.metaKey;
  if (
    !props.onSubmit ||
    event.key !== 'Enter' ||
    event.shiftKey ||
    event.altKey ||
    !isCommand ||
    locks.isReadOnly ||
    locks.isDisabled
  )
    return false;
  event.preventDefault();
  props.onSubmit(event.currentTarget.value);
  return true;
}

/** The text area's keys: the completion list, the snippet fields, the editing keys, then the caller's. */
function useKeyProps(
  model: CodeEditorModel,
  props: CodeTextAreaProps,
  { multiline, locks }: Pick<CodeAreaProps, 'multiline' | 'locks'>,
): TextAreaAttributes {
  const { completion, snippet, hover } = model;
  return {
    onKeyDown: (event) => {
      // Keys an input method owns go to the caller alone: no completion, field, hover or edit.
      if (completion.isComposing || isComposingKey(event.nativeEvent))
        return props.onKeyDown?.(event);
      // Escape ends snippet stepping first, so Escape then Tab leaves even past an open list.
      if (event.key === 'Escape') snippet.end();
      if (completion.handleKeyDown(event) || snippet.handleKeyDown(event)) return;
      if (event.key === 'Escape' && hover.tip) {
        // Handled, so an overlay around the editor stays open for the next Escape.
        event.preventDefault();
        hover.close();
        return;
      }
      if (submitCode(event, props, { multiline, locks })) return;
      if (model.handleKeyDown(event)) return;
      // Tab that indents, or leaves after Escape, never asks for completions.
      if (!model.indentWithTab && completion.revealOnTab(event)) return;
      props.onKeyDown?.(event);
    },
    onKeyUp: (event) => {
      completion.handleKeyUp(event);
      props.onKeyUp?.(event);
    },
  };
}

const lineBreaks = /\r\n?|\n/g;

/** Text with each line break made a space. */
const joinBreaks = (text: string) => text.replaceAll(lineBreaks, ' ');

/**
 * A single-line text area's text with each line break that reached it (a drop, an input method)
 * made a space. The text area takes the joined text at once, with its selection kept where it
 * was, so the value written back is the one it holds and the caret stays after the new text.
 * Pastes are joined before they arrive.
 */
function joinLines(input: HTMLTextAreaElement): string {
  const text = input.value;
  if (!/[\r\n]/.test(text)) return text;
  const { selectionStart: start, selectionEnd: end } = input;
  const head = joinBreaks(text.slice(0, start));
  const middle = joinBreaks(text.slice(start, end));
  input.value = head + middle + joinBreaks(text.slice(end));
  input.setSelectionRange(head.length, head.length + middle.length);
  return input.value;
}

/** The caret's offset, or null while text is selected. */
function caretOf(input: HTMLTextAreaElement): number | null {
  return input.selectionStart === input.selectionEnd ? input.selectionStart : null;
}

/** The text area's props: the caller's, with the editor's handlers run first. */
function useInputProps(
  model: CodeEditorModel,
  { props, multiline, locks }: Pick<CodeAreaProps, 'props' | 'multiline' | 'locks'>,
): TextAreaAttributes {
  const { layers, completion, hover, snippet } = model;
  const { onSubmit: _onSubmit, ...inputProps } = props;
  return {
    spellCheck: false,
    autoComplete: 'off',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    ...inputProps,
    ...useKeyProps(model, props, { multiline, locks }),
    onCompositionStart: () => {
      completion.startComposition();
      hover.close();
    },
    onCompositionEnd: () => completion.endComposition(),
    onChange: (event) => {
      const text = multiline ? event.target.value : joinLines(event.target);
      model.onChange(text);
      // The caret with the text, so a key renders once, not again when the selection event comes.
      model.setCaret(caretOf(event.target));
      hover.close();
      completion.track('input');
    },
    onPaste: (event) => {
      // A locked text area refuses the paste itself; only an unlocked one-line area joins it.
      if (multiline || locks.isReadOnly || locks.isDisabled) return;
      const pasted = event.clipboardData.getData('text/plain');
      if (!/[\r\n]/.test(pasted)) return;
      // Inserted joined, as one edit the text area keeps in its undo history, so the caret
      // stays after it and no line break ever reaches the value.
      event.preventDefault();
      const { selectionStart: start, selectionEnd: end } = event.currentTarget;
      const text = joinBreaks(pasted);
      const caret = start + text.length;
      model.applyEdit({ start, end, text, selection: { start: caret, end: caret } });
    },
    onClick: () => completion.track('move'),
    onSelect: (event) => model.setCaret(caretOf(event.currentTarget)),
    onBlur: (event) => {
      completion.close();
      hover.close();
      snippet.end();
      model.setCaret(null);
      props.onBlur?.(event);
    },
    onScroll: () => {
      alignLayers(layers);
      model.window.measure();
    },
    onPointerMove: (event) => hover.onPointerMove(event),
    onPointerLeave: () => hover.onPointerLeave(),
  };
}

/** The highlighted copy and the text area over it. */
export function CodeArea({ model, props, locks, ...area }: CodeAreaProps) {
  const { listId, caretRef, inputRef, id, value, wrap, multiline, isInvalid, describedBy } = area;
  const inputProps = useInputProps(model, { props, multiline, locks });
  const form = useFieldFormOwner();
  const { setCaret } = model;
  const followCaret = useCallback(
    (input: HTMLTextAreaElement | null) =>
      followShadowedCaret(input, () => setCaret(input && caretOf(input))),
    [setCaret],
  );
  const inputRefs = useMergedRefs(followCaret, inputRef);
  return (
    <div {...hooks.slot('code')}>
      <CodeHighlight
        highlight={model.highlight}
        caretRef={caretRef}
        highlightRef={model.layers.highlight}
      />
      <TextArea
        {...inputProps}
        {...hooks.slot('input')}
        form={form}
        readOnly={locks.isReadOnly}
        disabled={locks.isDisabled}
        aria-required={locks.isRequired || undefined}
        id={id}
        ref={inputRefs}
        value={value}
        wrap={wrap}
        rows={multiline ? undefined : 1}
        aria-multiline={multiline ? undefined : false}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        {...(listId === undefined
          ? {}
          : toCompletionInputAttributes(
              { isOpen: model.completion.isOpen, activeKey: model.completion.activeIndex },
              listId,
            ))}
      />
    </div>
  );
}
