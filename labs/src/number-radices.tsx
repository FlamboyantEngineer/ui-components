import { useState } from 'react';

import {
  NumberField,
  type NumberFieldRadix,
} from '../../src/components/number-field/number-field.js';
import { namesOf, StateMatrix } from './chrome/index.js';
import { LabReadout } from './lab-output.js';

const radices = { '10': 10, '2': 2, '8': 8, '16': 16 } as const satisfies Record<
  string,
  NumberFieldRadix
>;

export function Radices() {
  const [value, setValue] = useState<number | null>(42);
  return (
    <>
      <StateMatrix
        axes={{ radix: namesOf(radices), unit: ['none', 'bytes'] as const }}
        render={({ radix, unit }) => (
          <NumberField
            label={`${radix === '10' ? 'Decimal' : radix === '2' ? 'Binary' : radix === '8' ? 'Octal' : 'Hexadecimal'}${unit === 'bytes' ? ' bytes' : ''}`}
            radix={radices[radix]}
            value={value}
            onChange={setValue}
            endAdornment={unit === 'bytes' ? 'B' : undefined}
            smallStep={1}
            largeStep={16}
            showScrubber
            data-lab-radix={`${radix}-${unit}`}
          />
        )}
      />
      <LabReadout name="Radix value" label="Numeric value" value={value ?? 'empty'} />
      <ClampedAddress />
      <NumberField
        label="Decimal distance"
        defaultValue={12.5}
        step={0.1}
        formatOptions={{ style: 'unit', unit: 'kilometer', maximumFractionDigits: 2 }}
      />
    </>
  );
}

/** A host that keeps every address at or below 0xff: typing past it shows 0xff again on leaving. */
function ClampedAddress() {
  const [value, setValue] = useState<number | null>(0xff);
  return (
    <NumberField
      label="Clamped address"
      description="The host keeps the address at or below 0xff."
      radix={16}
      value={value}
      onChange={(next) => setValue(next === null ? null : Math.min(next, 0xff))}
      data-lab-radix="clamped"
    />
  );
}
