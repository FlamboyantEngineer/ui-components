import { type ReactNode, useState } from 'react';
import { BooleanField } from '../../src/components/boolean-field/boolean-field.js';
import { ColorField } from '../../src/components/color-field/color-field.js';
import { ComboboxField } from '../../src/components/combobox/combobox.js';
import { DateTimeField } from '../../src/components/date-time-field/date-time-field.js';
import { NumberField } from '../../src/components/number-field/number-field.js';
import {
  SelectField,
  type SelectFieldOption,
} from '../../src/components/select-field/select-field.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import type { Key } from '../../src/core/props.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const fruit: SelectFieldOption[] = [
  { id: 'apple', label: 'Apple' },
  { id: 'pear', label: 'Pear' },
  { id: 'plum', label: 'Plum' },
];

type Dirtiness = 'clean' | 'dirty';

/** A value held by the sample and the saved value it compares with: equal while clean. */
function useSample<T>(saved: T, edited: T, state: Dirtiness) {
  const [value, setValue] = useState<T>(state === 'dirty' ? edited : saved);
  return { value, onChange: setValue, committedValue: saved, showRestoreButton: true as const };
}

function Text({ state }: { state: Dirtiness }) {
  return <TextField label="Name" {...useSample('Ada Lovelace', 'Grace Hopper', state)} />;
}

function Multiline({ state }: { state: Dirtiness }) {
  return (
    <TextField
      label="Notes"
      multiline
      {...useSample('Plums ripen in late summer.', 'Plums ripen in August.', state)}
    />
  );
}

function WithUnit({ state }: { state: Dirtiness }) {
  return <TextField label="Weight" endAdornment="kg" {...useSample('12', '14', state)} />;
}

function Single({ state }: { state: Dirtiness }) {
  const sample = useSample<Key | null>('apple', 'plum', state);
  return <SelectField label="Fruit" options={fruit} {...sample} />;
}

function Multiple({ state }: { state: Dirtiness }) {
  const sample = useSample<Key[]>(['apple', 'pear'], ['apple', 'plum'], state);
  return (
    <SelectField
      label="Basket"
      selectionMode="multiple"
      options={fruit}
      changeLayout="hidden"
      {...sample}
    />
  );
}

function Combo({ state }: { state: Dirtiness }) {
  const sample = useSample<Key | null>('apple', 'plum', state);
  return <ComboboxField label="Fruit" defaultItems={fruit} {...sample} />;
}

function Numeric({ state }: { state: Dirtiness }) {
  return <NumberField label="Count" {...useSample<number | null>(12, 14, state)} />;
}

function DateTime({ state }: { state: Dirtiness }) {
  return (
    <DateTimeField
      label="Due"
      mode="date-time"
      // The earlier date takes a line of its own in a narrow column; the row keeps its size.
      changeLayout="hidden"
      {...useSample<string | null>('2026-04-03T09:30', '2026-04-05T14:00', state)}
    />
  );
}

function Time({ state }: { state: Dirtiness }) {
  return (
    <DateTimeField
      label="Start"
      mode="time"
      {...useSample<string | null>('09:30', '14:00', state)}
    />
  );
}

function Color({ state }: { state: Dirtiness }) {
  return <ColorField label="Accent" {...useSample<string | null>('#2563eb', '#dc2626', state)} />;
}

function Checkbox({ state }: { state: Dirtiness }) {
  return <BooleanField label="Ripe" {...useSample<boolean | null>(false, true, state)} />;
}

function Switch({ state }: { state: Dirtiness }) {
  return (
    <BooleanField
      label="Ripe"
      variant="switch"
      {...useSample<boolean | null>(false, true, state)}
    />
  );
}

const kindNames = [
  'text',
  'multiline',
  'text with unit',
  'select single',
  'select multiple',
  'combobox',
  'number',
  'date-time',
  'time',
  'color',
  'checkbox',
  'switch',
] as const;

const kinds = {
  text: Text,
  multiline: Multiline,
  'text with unit': WithUnit,
  'select single': Single,
  'select multiple': Multiple,
  combobox: Combo,
  number: Numeric,
  'date-time': DateTime,
  time: Time,
  color: Color,
  checkbox: Checkbox,
  switch: Switch,
} satisfies Record<(typeof kindNames)[number], (props: { state: Dirtiness }) => ReactNode>;

/**
 * Every kind of field with a restore button, clean and dirty, in a form column and a narrow one:
 * the button sits inside the control's frame, so the control keeps its width (UIC-FIELD-4.1).
 */
export function RestoreInFrameSection() {
  return (
    <LabSection
      title="Restore inside the frame"
      description="With showRestoreButton, a dirty field draws its restore button inside the end of its control's frame, before the control's own buttons, and the control keeps its width whether the field is clean or dirty; a clean field keeps no empty place beside it. A control without a frame keeps its size and the button follows it."
    >
      <StateMatrix
        axes={{
          kind: kindNames,
          width: ['280px', '160px'] as const,
          state: ['clean', 'dirty'] as const,
        }}
        render={({ kind, width, state }) => {
          const Sample = kinds[kind];
          return (
            <div data-lab-restore-room={width} style={{ width }}>
              <Sample state={state} />
            </div>
          );
        }}
      />
    </LabSection>
  );
}
