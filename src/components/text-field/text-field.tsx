'use client';

import { memo, type ReactNode } from 'react';
import {
  type Completion,
  type CompletionListItemState,
  type CompletionSource,
  ControlCompletionList,
  useTextCompletions,
} from '../completion-list/completion-list.js';
import {
  type PlainTextFieldProps,
  TextFieldView,
  useTextFieldControl,
} from './plain-text-field.js';
import { textFieldHooks as hooks } from './text-field-parts.js';

export interface TextFieldProps extends PlainTextFieldProps {
  /** A vocabulary for the word before the caret, or a source that completes the text at the caret. */
  completions?: readonly Completion[] | CompletionSource | undefined;
  /** Draws a completion's content in the list instead of its label and description. */
  renderCompletion?:
    ((completion: Completion, state: CompletionListItemState) => ReactNode) | undefined;
}

function TextFieldContent({ completions, renderCompletion, ...props }: TextFieldProps) {
  const text = useTextFieldControl(props);
  const { state, controlRef, boxRef } = text;
  const completion = useTextCompletions({
    completions,
    inputRef: controlRef,
    isLocked: state.isReadOnly || state.isDisabled,
    // oxlint-disable-next-line typescript/unbound-method -- FieldState's members are closures from useFieldState, so they need no `this`.
    setValue: state.setValue,
  });
  if (!completions) return <TextFieldView text={text} />;
  return (
    <TextFieldView
      text={text}
      completion={completion}
      completionList={
        <ControlCompletionList
          model={completion.model}
          listId={completion.listId}
          anchorRef={boxRef}
          renderCompletion={renderCompletion}
          className={hooks.slotClass('completions')}
        />
      }
    />
  );
}

/**
 * A field for a plain string, on one line or several. It validates its length and format, commits
 * when focus leaves the field and on Enter, and reverts an edit on Escape. Adornments and a reveal button sit inside the
 * input's frame; a counter joins the description.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const TextField = /* @__PURE__ */ memo(TextFieldContent) as typeof TextFieldContent;

export type { PlainTextFieldProps, TextFieldType } from './plain-text-field.js';
export { PlainTextField, SubmittingTextField } from './plain-text-field.js';
export type { TextFieldControlProps, TextFieldElement } from './text-field-parts.js';
