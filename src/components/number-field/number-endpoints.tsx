'use client';

import { type ComponentProps, Fragment, type Ref, useRef } from 'react';
import { Input, NumberField as AriaNumberField } from '../../primitives/index.js';
import {
  type FieldControlProps,
  FieldFormValue,
  type FieldIssue,
  type FieldState,
  handleDraftUndo,
  toAriaControlProps,
  useFieldFormOwner,
} from '../field/field.js';
import { FilledText } from './filled-text.js';
import { numberFieldHooks as hooks } from './number-field-parts.js';
import { RefusedText } from './refused-grouping.js';
import { useTextReading } from './text-reading.js';
import { useTypedText } from './typed-text.js';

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

/** What each endpoint takes from its field: the props of its number field that both ends share. */
type EndpointFieldProps = Omit<
  ComponentProps<typeof AriaNumberField>,
  'onChange' | 'value' | 'children'
>;

/**
 * One end: its number field and input, its reading of the typed text (`useTypedText`), and the undo
 * of text not finished.
 */
function Endpoint({
  value,
  controlRef,
  reading,
  onChange,
  setDraftIssue,
  name,
  ...field
}: EndpointFieldProps & {
  value: number;
  controlRef: Ref<HTMLInputElement> | undefined;
  reading: ReturnType<typeof useTextReading>;
  onChange: (typed: number) => void;
  setDraftIssue: (issue: FieldIssue | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { formatOptions } = field;
  const text = useTypedText({ value, setDraftIssue }, { inputRef, controlRef, formatOptions });
  const { refusal } = text;
  return (
    <AriaNumberField
      {...field}
      {...hooks.slot('endpoint')}
      value={value}
      onChange={refusal.guard(onChange)}
    >
      {({ state: inputState }) => (
        <>
          <RefusedText inputState={inputState} text={refusal.refusedText} />
          <FilledText
            input={inputRef}
            onFill={(filled) => {
              refusal.read(filled);
              inputState.commit(filled);
            }}
          />
          <Input
            {...hooks.slot('input')}
            ref={text.ref}
            onPasteCapture={(event) => text.paste(event, inputState)}
            onInput={refusal.inputProps.onInput}
            onBlurCapture={(event) => {
              refusal.inputProps.onBlurCapture(event);
              reading.start();
            }}
            onFocus={reading.visit}
            onWheelCapture={reading.stop}
            onKeyDownCapture={(event) => {
              refusal.inputProps.onKeyDownCapture(event);
              if (event.key === 'Enter') reading.start();
              else reading.stop();
            }}
            onKeyDown={(event) => {
              const written = reading.getReplaced();
              const takeBack = () => {
                inputState.setInputValue(written ?? '');
                refusal.clear();
              };
              handleDraftUndo(event, { isEdited: written !== null, takeBack });
            }}
          />
          {/* React Aria's hidden input would submit the text being typed. */}
          <FieldFormValue name={name} value={String(value)} isDisabled={field.isDisabled} />
        </>
      )}
    </AriaNumberField>
  );
}

/** Reports the ends' draft issues to their one field, which holds a single issue: the first. */
function useEndIssues(setDraftIssue: (issue: FieldIssue | null) => void) {
  const issuesRef = useRef<(FieldIssue | null)[]>([]);
  return (index: number, issue: FieldIssue | null) => {
    issuesRef.current[index] = issue;
    setDraftIssue(issuesRef.current.find((entry) => entry !== null) ?? null);
  };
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
  const reportIssue = useEndIssues(state.setDraftIssue);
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
          <Endpoint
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
            controlRef={ownsControl && index === 0 ? control.ref : undefined}
            reading={reading}
            setDraftIssue={(issue) => reportIssue(index, issue)}
          />
        </Fragment>
      ))}
    </div>
  );
}
