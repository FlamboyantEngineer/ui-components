import { useState } from 'react';
import {
  ColorField,
  type ColorFieldAlphaScale,
} from '../../src/components/color-field/color-field.js';
import { LabSection } from './chrome/index.js';
import { LabOutput } from './lab-output.js';

export function AlphaScales() {
  const [scale, setScale] = useState<ColorFieldAlphaScale>('byte');
  const [ink, setInk] = useState<string | null>('#33669980');
  const [submitted, setSubmitted] = useState('none');
  return (
    <LabSection
      title="Alpha scales"
      description="Edit alpha in bytes from 0 to 255 or in decimals from 0 to 1. Read the form value to see the stored hex color."
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(new FormData(event.currentTarget).getAll('ink').map(String).join(', '));
        }}
      >
        <label htmlFor="sample-alpha-scale">Alpha scale</label>{' '}
        <select
          id="sample-alpha-scale"
          value={scale}
          onChange={(event) => setScale(event.target.value === 'byte' ? 'byte' : 'normalized')}
        >
          <option value="byte">Byte (0–255)</option>
          <option value="normalized">Normalized (0–1)</option>
        </select>
        <ColorField
          label="Sample ink"
          name="ink"
          value={ink}
          onChange={setInk}
          alphaScale={scale}
          allowsTransparency
          data-lab-field="alpha-scale"
        />
        <ColorField
          label="Typed sample ink"
          value={ink}
          onChange={setInk}
          allowsTyping
          allowsTransparency
          alphaScale={scale}
          data-lab-field="typed-alpha-scale"
        />
        <button type="submit">Read ink form value</button>
        <LabOutput name="Ink form value">{submitted}</LabOutput>
      </form>
    </LabSection>
  );
}
