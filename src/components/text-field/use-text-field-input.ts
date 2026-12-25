'use client';

import { type KeyboardEvent, useState } from 'react';
import { isComposingKey } from '../../utils/is-composing-key.js';
import type { TextCompletions } from '../completion-list/completion-list.js';
import type { FieldState } from '../field/field.js';
import { textFieldHooks as hooks, type TextFieldInputProps } from './text-field-parts.js';
import { type InputTransform, useInputTransform } from './use-input-transform.js';

interface TextFieldInputOptions {
  state: FieldState<string>;
  multiline: boolean;
  placeholder: string | undefined;
  transformInput: ((text: string) => string) | undefined;
  displayValue: string | undefined;
  /** The control's completions, when the field offers any. */
  completion: TextCompletions | null;
  /** The caller's key handler, which runs after the field's for keys the completion list did not use. */
  onKeyDown: ((event: KeyboardEvent) => void) | undefined;
}

export interface TextFieldInput {
  /** The input's or text area's own props. */
  input: TextFieldInputProps;
  /** The text the control shows: the display value at rest, else the value. */
  text: string;
  /** The control shows the display value. */
  showsDisplayValue: boolean;
  /** Takes each edit, through the input transform. */
  transform: InputTransform;
  /** Takes the control's text after each edit: the transform, then the completion lookup. */
  onChange: (text: string) => void;
}

/** Enter commits a single line; Escape puts the committed value back and stops there. */
function createEditKeyHandler(state: FieldState<string>, multiline: boolean) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    if (event.key === 'Enter' && !multiline) state.commit();
    if (event.key === 'Escape' && state.isDirty) {
      event.preventDefault();
      event.stopPropagation();
      state.restore();
    }
  };
}

/** The control's keys: the completion list first, then the field's edit keys, then the caller's. */
function createKeyHandler(options: TextFieldInputOptions) {
  const { completion } = options;
  const editKeys = createEditKeyHandler(options.state, options.multiline);
  return (event: KeyboardEvent<HTMLElement>) => {
    if (completion?.model.handleKeyDown(event) || completion?.model.revealOnTab(event)) return;
    editKeys(event);
    options.onKeyDown?.(event);
  };
}

/**
 * The text field's control: its edit handlers, the input transform, the completion list's
 * attributes, and the text it shows, which is the display value while the control does not have
 * focus.
 */
export function useTextFieldInput(options: TextFieldInputOptions): TextFieldInput {
  const { state, placeholder, transformInput, displayValue, completion } = options;
  const [isFocused, setIsFocused] = useState(false);
  const transform = useInputTransform({
    transform: transformInput,
    value: state.value,
    // oxlint-disable-next-line typescript/unbound-method -- FieldState's members are closures from useFieldState, so they need no `this`.
    setValue: state.setValue,
  });
  const showsDisplayValue = displayValue !== undefined && !isFocused;
  return {
    input: {
      ...completion?.inputProps,
      ...hooks.slot('input'),
      placeholder,
      onFocus: () => setIsFocused(true),
      // The field commits once focus leaves it, so Tab reaches its restore button.
      onBlur: () => {
        setIsFocused(false);
        completion?.model.close();
      },
      onKeyDown: createKeyHandler(options),
      onCompositionStart: transform.onCompositionStart,
      onCompositionEnd: transform.onCompositionEnd,
    },
    text: showsDisplayValue ? displayValue : state.value,
    showsDisplayValue,
    transform,
    onChange: (text) => {
      transform.onChange(text);
      completion?.model.track('input');
    },
  };
}
