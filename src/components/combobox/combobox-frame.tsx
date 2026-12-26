'use client';

import {
  type ChangeEvent,
  type KeyboardEvent,
  type RefCallback,
  type RefObject,
  useContext,
  useLayoutEffect,
  useRef,
} from 'react';
import { ChevronDownGlyph, CloseGlyph, SearchGlyph } from '../../core/glyphs.js';
import type { BaseProps, ControlSize, RefProps } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import {
  Button as AriaButton,
  ComboBoxStateContext,
  Group,
  Input,
} from '../../primitives/index.js';
import { readKeyText } from '../../utils/from-collection-key.js';
import { leaveComposingEnter } from '../../utils/is-composing-key.js';
import { Button } from '../button/button.js';
import { FieldFormValue } from '../field/field.js';
import { Spinner } from '../progress-bar/progress-bar.js';
import { ComboboxChips, type ComboboxChipsProps } from './combobox-chips.js';
import { type ComboboxHeaderRefs, tabIntoHeader } from './combobox-header-tab.js';
import { comboboxHooks as hooks } from './combobox-hooks.js';
import {
  type ComboboxCompletion,
  type ComboboxOption,
  findCompletion,
} from './combobox-options.js';
import { useLeavingMark, useMarkedAction } from './combobox-reasons.js';

interface ComboboxFrameProps {
  fieldProps?: (BaseProps & RefProps<HTMLDivElement>) | undefined;
  variant: 'default' | 'search';
  size: ControlSize;
  placeholder: string | undefined;
  isLoading: boolean;
  /** Neither disabled nor read-only. */
  isEditable: boolean;
  /** A multiple combobox's label text and options, to show its chosen options as chips; else `null`. */
  chips: Pick<ComboboxChipsProps, 'label' | 'options' | 'known'> | null;
  /** Inline completion, or `null` when off. */
  completion: InlineCompletion | null;
  /** The input element, for the combobox's own use, and the ref to put on it. */
  input: { ref: RefObject<HTMLInputElement | null>; setRef: RefCallback<HTMLInputElement> };
  /** The list's headers, which Tab in the input goes to first. */
  headersRef: ComboboxHeaderRefs['headersRef'];
  /** Called on each key in the input, after React Aria's own handling. */
  onKeyDown?: ((event: KeyboardEvent<HTMLInputElement>) => void) | undefined;
}

/** What inline completion needs: the options it completes from and where it reports. */
interface InlineCompletion {
  options: readonly ComboboxOption[];
  onComplete: (completion: ComboboxCompletion | null) => void;
}

interface Selection {
  text: string;
  start: number;
}

/**
 * Empties the input and, for a single combobox, the selection, then returns focus to the input. A
 * multiple combobox keeps its chips, which have their own remove buttons.
 */
function ClearButton({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const state = useContext(ComboBoxStateContext);
  const strings = useText(commonStrings);
  const runMarked = useMarkedAction();
  if (!state || state.inputValue === '') return null;
  return (
    <Button
      slot={null}
      icon={CloseGlyph}
      label={strings.clear}
      variant="bare"
      size="sm"
      {...hooks.slot('clear')}
      // Pressing keeps focus in the input, so an open list neither closes nor reverts the text
      // under the pointer, which would take the button away mid-press.
      preventFocusOnPress
      onPress={() => {
        runMarked({ change: 'clear', input: 'clear' }, () => {
          if (!Array.isArray(state.value)) state.setSelectedKey(null);
          state.setInputValue('');
        });
        inputRef.current?.focus();
      }}
    />
  );
}

/**
 * Completes typed text with the first option starting with it and selects the added part, so the
 * next keystroke replaces it. Only insertions at the end of the text complete; deleting text never
 * brings it back.
 */
function useInlineCompletion(
  completion: InlineCompletion | null,
  inputRef: RefObject<HTMLInputElement | null>,
) {
  const state = useContext(ComboBoxStateContext);
  const runMarked = useMarkedAction();
  const pending = useRef<Selection | null>(null);
  useLayoutEffect(() => {
    const input = inputRef.current;
    const selection = pending.current;
    if (!input || !selection || input.value !== selection.text) return;
    pending.current = null;
    input.setSelectionRange(selection.start, selection.text.length);
  });
  if (!completion || !state) return undefined;
  return (event: ChangeEvent<HTMLInputElement>) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an input element's change event comes from an input event
    const native = event.nativeEvent as InputEvent;
    const { value: typed, selectionStart, selectionEnd } = event.target;
    // Only an insertion that leaves the caret at the end completes; an edit inside the text keeps
    // its caret where the reader is typing.
    const isAtEnd = selectionStart === typed.length && selectionEnd === typed.length;
    const found =
      native.inputType?.startsWith('insert') && !native.isComposing && isAtEnd
        ? findCompletion(completion.options, typed)
        : null;
    completion.onComplete(found);
    if (!found) return;
    pending.current = { text: found.text, start: typed.length };
    runMarked({ input: 'input' }, () => state.setInputValue(found.text));
  };
}

/** The field group: chips, the search glyph, the input, the busy indicator and the buttons. */
export function ComboboxFrame({
  variant,
  size,
  placeholder,
  isLoading,
  isEditable,
  chips,
  completion,
  input,
  headersRef,
  onKeyDown,
  fieldProps,
}: ComboboxFrameProps) {
  const { ref: inputRef, setRef } = input;
  const onChange = useInlineCompletion(completion, inputRef);
  const markLeaving = useLeavingMark();
  return (
    <Group
      {...fieldProps}
      {...hooks.slot('field', {}, fieldProps?.className)}
      onBlurCapture={(event) => {
        if (event.target === inputRef.current) markLeaving();
      }}
      onKeyDownCapture={(event) => {
        if (event.key !== 'Tab' || event.target !== inputRef.current) return;
        if (!tabIntoHeader(event, headersRef)) markLeaving();
      }}
    >
      {/* Chips and the input wrap together, so the controls after them keep the trailing edge. */}
      <span {...hooks.slot('entry')}>
        {chips === null ? null : (
          <ComboboxChips
            {...chips}
            size={size === 'xs' ? 'sm' : size}
            isEditable={isEditable}
            inputRef={inputRef}
          />
        )}
        {variant === 'search' ? (
          <Glyph icon={SearchGlyph} className={hooks.slotClass('search-icon')} />
        ) : null}
        <Input
          ref={setRef}
          {...hooks.slot('input')}
          // In a multiple combobox the input follows the chips, as shadcn/ui's chips input.
          {...(chips === null ? {} : { 'data-slot': 'combobox-chip-input' })}
          placeholder={placeholder}
          aria-busy={isLoading || undefined}
          aria-autocomplete={completion ? 'both' : undefined}
          onChange={onChange}
          onKeyDownCapture={leaveComposingEnter}
          onKeyDown={onKeyDown}
        />
      </span>
      {isLoading ? <Spinner size="sm" className={hooks.slotClass('spinner')} /> : null}
      {isEditable ? <ClearButton inputRef={inputRef} /> : null}
      <AriaButton className={hooks.slotClass('button')}>
        <Glyph icon={ChevronDownGlyph} />
      </AriaButton>
    </Group>
  );
}

/** Submits original keys while collection primitives use their encoded identities. */
export function ComboboxInputs({
  name,
  isDisabled,
  owner: { form, allowsCustomValue },
}: {
  name: string | undefined;
  isDisabled: boolean | undefined;
  /** The combobox's native form, and whether its own input submits a custom value instead. */
  owner: { form?: string | undefined; allowsCustomValue?: boolean | undefined };
}) {
  const state = useContext(ComboBoxStateContext);
  if (!name || allowsCustomValue) return null;
  const value = state?.value ?? null;
  const submitted =
    value === null ? null : typeof value === 'object' ? value.map(readKeyText) : readKeyText(value);
  return <FieldFormValue name={name} value={submitted} isDisabled={isDisabled} form={form} />;
}
