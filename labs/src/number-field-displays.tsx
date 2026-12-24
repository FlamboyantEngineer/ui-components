import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { FieldMenus } from '../../src/components/field/menus/index.js';
import {
  type NumberEntryFieldProps,
  NumberField,
  type NumberFieldUnits,
} from '../../src/components/number-field/index.js';
import type { ControlSize } from '../../src/core/props.js';
import { UiProvider } from '../../src/core/provider.js';
import { LabSection, namesOf, StateMatrix } from './chrome/index.js';
import { LabOutput } from './lab-output.js';

const sizes = ['xs', 'sm', 'md', 'lg'] as const satisfies readonly ControlSize[];

/** Each display choice as the props that draw it. */
const displays = {
  steppers: { showStepper: true },
  'double arrow': { showScrubber: true },
  'unit at edge': {
    showScrubber: true,
    showStepper: true,
    endAdornment: 'kg',
    endAdornmentPlacement: 'edge',
  },
  'unit after value': {
    showScrubber: true,
    showStepper: true,
    endAdornment: 'kg',
    endAdornmentPlacement: 'value',
  },
} as const satisfies Record<string, Partial<NumberEntryFieldProps>>;

const displayNames = namesOf(displays);

function UnitAfterValue() {
  const [committed, setCommitted] = useState<number | null>(12.5);
  return (
    <>
      <NumberField
        label="Load"
        defaultValue={12.5}
        step={0.5}
        smallStep={0.1}
        largeStep={10}
        showScrubber
        endAdornment="kg"
        endAdornmentPlacement="value"
        description="Drag the double arrow sideways or roll the wheel over it; Shift and Alt take larger and smaller steps. The unit follows the number as you type."
        onCommit={setCommitted}
        data-lab-field="unit-after"
      />
      <LabOutput name="Load">{committed === null ? 'empty' : committed}</LabOutput>
    </>
  );
}

/** The display choices (steppers, the double-arrow handle, a unit at the edge or after the number) at every size. */
export function NumberFieldDisplays() {
  return (
    <LabSection
      title="Display choices and sizes"
      description="Step buttons, the double-arrow handle (drag it or roll the wheel over it), and a unit at the frame's edge or right after the number, at xs, sm, md and lg."
    >
      <UnitAfterValue />
      <StateMatrix
        axes={{ display: displayNames, size: sizes }}
        render={({ display, size }) => (
          <NumberField
            label={`Weight ${size}`}
            size={size}
            defaultValue={display === 'unit after value' ? 1250 : 4}
            {...displays[display]}
          />
        )}
      />
    </LabSection>
  );
}

const lengths: NumberFieldUnits = { unit: 'mm', conversions: { cm: 10, m: 1000, in: 25.4 } };

function TypedLength() {
  const [saved, setSaved] = useState<number | null>(120);
  const [value, setValue] = useState<number | null>(120);
  const [committed, setCommitted] = useState<number | null>(120);
  return (
    <>
      <FieldMenus menu={['clear']}>
        <NumberField
          label="Length"
          value={value}
          onChange={setValue}
          committedValue={saved}
          onCommit={setCommitted}
          units={lengths}
          endAdornmentPlacement="value"
          minValue={0}
          step={0.1}
          description="Type 5cm, 0.25 m or 2 in: the length converts to millimetres when you press Enter or leave the field. Another unit, or text that is no number, stays and shows which units the field reads. Save, then edit and restore."
          showRestoreButton
          data-lab-field="units"
        />
      </FieldMenus>
      <Button onPress={() => setSaved(value)}>Save length</Button>
      <LabOutput name="Length committed">{committed === null ? 'empty' : committed}</LabOutput>
      <LabOutput name="Length saved">{saved === null ? 'empty' : saved}</LabOutput>
    </>
  );
}

/** A quantity below zero, whose minus sign a reader may type as a dash. */
function TypedOffset() {
  const [committed, setCommitted] = useState<number | null>(10);
  return (
    <>
      <NumberField
        label="Offset"
        defaultValue={10}
        units={lengths}
        endAdornmentPlacement="value"
        onCommit={setCommitted}
        description="Type –5 or –0.5 cm with an en dash, or paste －5 with a full-width minus: each reads as minus five millimetres when you press Enter or leave the field. A range such as 5–7 is no number and stays."
        data-lab-field="units-offset"
      />
      <LabOutput name="Offset committed">{committed === null ? 'empty' : committed}</LabOutput>
    </>
  );
}

function FormattedQuantities() {
  const [length, setLength] = useState<number | null>(1.5);
  const [amount, setAmount] = useState<number | null>(-1);
  return (
    <>
      <UiProvider locale="de-DE">
        <NumberField
          label="Decimal length"
          defaultValue={1.5}
          units={{ unit: 'm', conversions: { m: 1 } }}
          step={0.1}
          formatOptions={{ useGrouping: false }}
          onCommit={setLength}
          description="Type 1,5: the decimal comma reads as one and a half metres without grouping."
          data-lab-field="units-decimal"
        />
      </UiProvider>
      <LabOutput name="Decimal length committed">{length === null ? 'empty' : length}</LabOutput>
      <UiProvider locale="en-US">
        <NumberField
          label="Accounting amount"
          defaultValue={-1}
          units={{ unit: 'm', conversions: { m: 1 } }}
          step={0.01}
          formatOptions={{ style: 'currency', currency: 'USD', currencySign: 'accounting' }}
          onCommit={setAmount}
          description="Parentheses keep the amount negative when you press Enter, Tab or leave the field. The currency symbol is optional when typing."
          data-lab-field="units-accounting"
        />
      </UiProvider>
      <Button>Leave accounting amount</Button>
      <LabOutput name="Accounting amount committed">{amount === null ? 'empty' : amount}</LabOutput>
    </>
  );
}

/** A value more precise than its display, which focus and blur leave as it is. */
function PreciseLength() {
  const [value, setValue] = useState<number | null>(1.23456);
  return (
    <>
      <NumberField
        label="Precise length"
        value={value}
        onChange={setValue}
        units={{ unit: 'm', conversions: { m: 1 } }}
        formatOptions={{ maximumFractionDigits: 3 }}
        commitBehavior="validate"
        description="The value is 1.23456 m, shown rounded to three digits as 1.235. Focusing and leaving the field, or pressing Enter, keeps 1.23456; typing a new number replaces it. Type some text, then replace the value with one that also shows 1.235: the text gives way to it."
        data-lab-field="units-precise"
      />
      <Button onPress={() => setValue((current) => (current === 1.23456 ? 1.23457 : 1.23456))}>
        Replace the precise length
      </Button>
      <LabOutput name="Precise length value">{value === null ? 'empty' : value}</LabOutput>
    </>
  );
}

/** Quantities typed in other units, converted to the field's own. */
export function NumberFieldUnitsSection() {
  return (
    <LabSection
      title="Typed units"
      description="Quantities in other units, localized digits and decimal separators, percentages and negative accounting amounts read back as typed."
    >
      <TypedLength />
      <TypedOffset />
      <FormattedQuantities />
      <UiProvider locale="ar-EG">
        <NumberField
          label="Arabic length"
          defaultValue={10}
          units={lengths}
          description="Arabic digits and separators read back as typed: ١٫٥ cm is 15 mm."
          data-lab-field="units-arabic"
        />
        <NumberField
          label="Arabic scientific length"
          defaultValue={12_000}
          units={{ unit: 'm', conversions: { m: 1 } }}
          formatOptions={{ notation: 'scientific' }}
          description="Scientific notation in Arabic writes its exponent as أس: the value reads back unchanged when you leave the field, and ٢٫٥أس-٣ reads as 0.0025."
          data-lab-field="units-arabic-scientific"
        />
      </UiProvider>
      <NumberField
        label="Share of total"
        defaultValue={0.25}
        units={{ unit: 'of total', conversions: {} }}
        endAdornmentPlacement="value"
        formatOptions={{ style: 'percent' }}
        description="A percent format reads 25% and 25 alike as a quarter."
        data-lab-field="units-percent"
      />
      <PreciseLength />
      <NumberField
        label="Compact length"
        defaultValue={12_000}
        units={{ unit: 'm', conversions: { m: 1 } }}
        formatOptions={{ notation: 'compact' }}
        description="Asked for compact notation, a field with units writes 12,000 in standard notation, since 12K would not read back. Typing 12K reports the text as unreadable instead of committing 12."
        data-lab-field="units-compact"
      />
    </LabSection>
  );
}

/** Units drawn as part of the number at every size, sign, length, locale and state. */
export function NumberFieldUnitTypeSection() {
  return (
    <LabSection
      title="Units with the number"
      description="A unit takes the number's font, size, color and baseline, with about a space between them after the number. Negative, decimal, long, read-only, disabled and German-formatted values at xs, sm, md and lg."
    >
      <UnitTypography />
    </LabSection>
  );
}

/** Quantities whose unit should read as part of the number, whatever its sign, length or locale. */
const quantities = {
  negative: { defaultValue: -12.5, endAdornment: '°C' },
  decimal: { defaultValue: 0.375, endAdornment: 'mm', formatOptions: { maximumFractionDigits: 3 } },
  long: { defaultValue: 1_234_567.89, endAdornment: 'kg' },
  'read-only': { defaultValue: 42, endAdornment: 'kg', isReadOnly: true },
  disabled: { defaultValue: 42, endAdornment: 'kg', isDisabled: true },
} as const satisfies Record<string, Partial<NumberEntryFieldProps>>;

const quantityNames = namesOf(quantities);
const placements = ['value', 'edge'] as const;

/** Units in the number's own type and baseline, after the number and at the frame's edge. */
function UnitTypography() {
  return (
    <>
      <StateMatrix
        caption="unit type"
        axes={{ quantity: quantityNames, placement: placements, size: sizes }}
        render={({ quantity, placement, size }) => (
          <NumberField
            label={`${quantity} ${placement} ${size}`}
            size={size}
            endAdornmentPlacement={placement}
            {...quantities[quantity]}
          />
        )}
      />
      <UiProvider locale="de-DE">
        <NumberField
          label="Gewicht"
          defaultValue={1234.5}
          endAdornment="kg"
          endAdornmentPlacement="value"
          data-lab-field="unit-locale"
        />
      </UiProvider>
    </>
  );
}
