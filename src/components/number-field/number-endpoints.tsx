'use client';

import { Fragment, type Ref } from 'react';
import { Input, NumberField as AriaNumberField, useLocale } from '../../primitives/index.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import {
  type FieldControlProps,
  type FieldState,
  handleDraftUndo,
  toAriaControlProps,
  useFieldFormOwner,
} from '../field/field.js';
import { numberFieldHooks as hooks } from './number-field-parts.js';
import { usePercentText } from './percent-text.js';
import { useTextReading } from './text-reading.js';

type EndpointValue = number | [number, number];

interface NumberEndpointsProps<T extends EndpointValue> {
  state: FieldState<T>;
  /** The field's control: the first input takes its id and reference only when `ownsControl`. */
  control: FieldControlProps;
  ownsControl: boolean;
  /** The field label; a range's inputs put each end's own name before it. */
  label: string;
  /** Each end's own name, read before the label; a single value has none. */
  endLabels: readonly (string | undefined)[];
  /** The form name each input submits under, when the inputs carry the form value. */
  names: readonly (string | undefined)[];
  rules: { minValue: number; maxValue: number; step: number };
  formatOptions?: Intl.NumberFormatOptions | undefined;
  /** The value the field takes for a typed end, kept on its grid and the ends in order. */
  normalize: (next: T, previous: T) => T;
}

function toList(value: EndpointValue): number[] {
  return Array.isArray(value) ? value : [value];
}

/** One endpoint's input: its reading of the typed text, and the undo of text not finished. */
function EndpointInput({
  formatOptions,
  inputState,
  controlRef,
  reading,
}: {
  formatOptions: Intl.NumberFormatOptions | undefined;
  inputState: { commit(text?: string): void; setInputValue(text: string): void };
  reading: ReturnType<typeof useTextReading>;
  controlRef: Ref<HTMLInputElement> | undefined;
}) {
  const { locale } = useLocale();
  const percent = usePercentText(formatOptions, locale);
  return (
    <Input
      {...hooks.slot('input')}
      ref={useMergedRefs(controlRef, percent.ref)}
      onPasteCapture={(event) => percent.paste(event, inputState)}
      onBlurCapture={reading.start}
      onFocus={reading.visit}
      onWheelCapture={reading.stop}
      onKeyDownCapture={(event) => {
        if (event.key === 'Enter') reading.start();
        else reading.stop();
      }}
      onKeyDown={(event) => {
        const written = reading.getReplaced();
        const takeBack = () => inputState.setInputValue(written ?? '');
        handleDraftUndo(event, { isEdited: written !== null, takeBack });
      }}
    />
  );
}

/**
 * A number input per value, which edits it directly: one for a single value, or the start and the
 * end of a range with a separator between them. A typed number takes effect on Enter, when focus
 * leaves the input and on each arrow step, and commits; the range keeps its ends in order and
 * apart, as the thumbs do.
 */
export function NumberEndpoints<T extends EndpointValue>({
  state,
  control,
  ownsControl,
  label,
  endLabels,
  names,
  rules,
  formatOptions,
  normalize,
}: NumberEndpointsProps<T>) {
  const values = toList(state.value);
  const field = toAriaControlProps(control);
  const form = useFieldFormOwner();
  const isLocked = state.isReadOnly || state.isDisabled;
  const reading = useTextReading(state.value);
  const change = (index: number, typed: number) => {
    // Unedited text read back on Enter or blur stands for the value (UIC-NUMBER-FIELD-2.1).
    if (isLocked || Number.isNaN(typed) || reading.isUnedited()) return;
    const next = values.map((value, at) => (at === index ? typed : value));
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the value keeps the shape of the current one: a pair while state.value is a pair, else one number
    const given = (Array.isArray(state.value) ? next : next[0]) as T;
    state.setValue(normalize(given, state.value));
    state.commit();
  };
  return (
    <div {...hooks.slot('endpoints')}>
      {values.map((value, index) => (
        <Fragment key={index}>
          {index > 0 ? (
            <span {...hooks.slot('separator')} aria-hidden="true">
              –
            </span>
          ) : null}
          <AriaNumberField
            {...hooks.slot('endpoint')}
            id={ownsControl && index === 0 ? field.id : undefined}
            aria-label={[endLabels[index], label].filter(Boolean).join(' ')}
            aria-describedby={field['aria-describedby']}
            aria-errormessage={field['aria-errormessage']}
            isInvalid={field.isInvalid}
            isDisabled={field.isDisabled}
            isReadOnly={state.isReadOnly}
            name={names[index]}
            form={form}
            minValue={rules.minValue}
            maxValue={rules.maxValue}
            step={rules.step}
            formatOptions={formatOptions}
            value={value}
            onChange={(typed) => change(index, typed)}
          >
            {({ state: inputState }) => (
              <EndpointInput
                formatOptions={formatOptions}
                inputState={inputState}
                controlRef={ownsControl && index === 0 ? control.ref : undefined}
                reading={reading}
              />
            )}
          </AriaNumberField>
        </Fragment>
      ))}
    </div>
  );
}
