'use client';

import { memo } from 'react';
import { useToday } from '../../core/clock.js';
import type { OpenStateProps } from '../../core/events.js';
import { useText } from '../../core/provider.js';
import type { TextOfModules } from '../../core/strings.js';
import { fieldStrings, tableStrings } from '../../core/strings/index.js';
import { Dialog, DialogTrigger } from '../../primitives/index.js';
import { readDateBounds } from '../../utils/date-bounds.js';
import { DEFAULT_DROPDOWN_OFFSET } from '../../utils/overlay-defaults.js';
import { useLockedOpenState } from '../../utils/use-locked-open-state.js';
import {
  Field,
  type FieldControlProps,
  FieldFormValue,
  type FieldInputProps,
  type FieldIssue,
  type FieldState,
  FieldValueTrigger,
  useFieldControl,
} from '../field/field.js';
import { dateBoundIssue, errorIssue } from '../field/field-issue.js';
import { PopoverPanel } from '../popover/popover.js';
import { periodFieldHooks as hooks } from './period-field-hooks.js';
import { PeriodPicker, usePeriodFormats } from './period-picker.js';
import {
  type PeriodGranularity,
  type PeriodIndex,
  periodLimits,
  readPeriod,
} from './period-values.js';

export interface PeriodFieldProps extends FieldInputProps<string | null>, OpenStateProps {
  /** Whether the value is a calendar month (`YYYY-MM`, the default) or a year (`YYYY`). */
  granularity?: PeriodGranularity | undefined;
  /** The earliest period offered, in the value's form. */
  minValue?: string | undefined;
  /** The latest period offered, in the value's form. */
  maxValue?: string | undefined;
  /** Shown while no period is chosen. Defaults to the provider's `selectPlaceholder`. */
  placeholder?: string | undefined;
}

type PeriodFormats = ReturnType<typeof usePeriodFormats>;

/** The field's own check: a value it cannot read, or one beyond the bounds. */
function checkPeriod(
  value: string | null,
  options: { granularity: PeriodGranularity; min: number | null; max: number | null },
  messages: {
    strings: TextOfModules<[typeof fieldStrings, typeof tableStrings]>;
    formats: PeriodFormats;
  },
): FieldIssue | null {
  if (value === null) return null;
  const { strings, formats } = messages;
  const index = readPeriod(value, options.granularity);
  if (index === null) return errorIssue(strings.dateUnreadable, 'badInput');
  if (options.min !== null && index < options.min) {
    return dateBoundIssue('min', formats.full(options.min), strings);
  }
  if (options.max !== null && index > options.max) {
    return dateBoundIssue('max', formats.full(options.max), strings);
  }
  return null;
}

/** The trigger: named by the label and the chosen period, which it shows in the locale. */
function PeriodTrigger(props: {
  control: FieldControlProps;
  state: FieldState<string | null>;
  text: string | null;
  placeholder: string;
}) {
  const { state, text } = props;
  return (
    <FieldValueTrigger control={props.control} state={state} hook={hooks.slot('trigger')}>
      {(valueId) => (
        <span {...hooks.slot('value', { placeholder: text === null })} id={valueId}>
          {text ?? props.placeholder}
        </span>
      )}
    </FieldValueTrigger>
  );
}

/** A period moved into the bounds: the page a field without a value opens on is never all disabled. */
function clampPeriod(index: PeriodIndex, lower: PeriodIndex, upper: PeriodIndex): PeriodIndex {
  return Math.min(Math.max(index, lower), upper);
}

function PeriodFieldContent(props: PeriodFieldProps) {
  const strings = useText(fieldStrings, tableStrings);
  const { granularity = 'month', minValue, maxValue } = props;
  const formats = usePeriodFormats(granularity);
  const read = readDateBounds({ minValue, maxValue }, granularity, 'PeriodField');
  const min = read.minValue === undefined ? null : readPeriod(read.minValue, granularity);
  const max = read.maxValue === undefined ? null : readPeriod(read.maxValue, granularity);
  const bounds = { granularity, min, max };
  const { state, field, rest } = useFieldControl<string | null, PeriodFieldProps>(props, {
    initialValue: null,
    emptyValue: null,
    check: (value) => checkPeriod(value, bounds, { strings, formats }),
  });
  const { isOpen, changeOpen: setOpen } = useLockedOpenState(
    props,
    state.isReadOnly || state.isDisabled,
  );
  const today = useToday();
  const index = state.value === null ? null : readPeriod(state.value, granularity);
  const current =
    today === null
      ? null
      : readPeriod(today.slice(0, granularity === 'month' ? 7 : 4), granularity);
  const lower = min ?? periodLimits[granularity].first;
  const upper = max ?? periodLimits[granularity].last;
  const text = state.value === null ? null : index === null ? state.value : formats.full(index);
  return (
    <Field
      {...field}
      {...hooks.root({ className: field.className, data: { granularity } })}
      state={state}
    >
      {(control) => (
        <>
          <DialogTrigger isOpen={isOpen} onOpenChange={setOpen}>
            <PeriodTrigger
              control={control}
              state={state}
              text={text}
              placeholder={rest.placeholder ?? strings.selectPlaceholder}
            />
            <PopoverPanel
              {...hooks.slot('popover', { layer: 'dropdown' })}
              placement="bottom start"
              offset={DEFAULT_DROPDOWN_OFFSET}
            >
              <Dialog {...hooks.slot('dialog')} aria-label={field.label}>
                <PeriodPicker
                  key={granularity}
                  granularity={granularity}
                  value={index}
                  fallback={clampPeriod(current ?? lower, lower, upper)}
                  min={lower}
                  max={upper}
                  isReadOnly={state.isReadOnly}
                  onPick={(picked) => {
                    // The period the field holds, picked again, is no change.
                    if (picked !== state.value) state.setValue(picked);
                    state.commit();
                    setOpen(false);
                  }}
                />
              </Dialog>
            </PopoverPanel>
          </DialogTrigger>
          <FieldFormValue name={rest.name} value={state.value} isDisabled={state.isDisabled} />
        </>
      )}
    </Field>
  );
}

/**
 * A field whose value is a calendar month (`YYYY-MM`) or year (`YYYY`), never a day or an instant:
 * a trigger showing the period in the locale opens a grid of a year's months or of twelve years,
 * with page buttons, bounds and the field's validation, dirty state, restore, undo and menu.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- memo hides the call signature; the wrapped component keeps it
export const PeriodField = /* @__PURE__ */ memo(PeriodFieldContent) as typeof PeriodFieldContent;

export type { PeriodGranularity } from './period-values.js';
