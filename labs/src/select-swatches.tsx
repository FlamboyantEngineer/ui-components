// Options that stand for colors: each draws a small swatch before its label, in the list and
// beside the chosen value (specs/FIELD.md, UIC-FIELD-11.4).

import { Combobox } from '../../src/components/combobox/combobox.js';
import {
  SelectField,
  type SelectFieldOption,
} from '../../src/components/select-field/select-field.js';
import { LabSection } from './chrome/index.js';

const inks: SelectFieldOption[] = [
  { id: 'red', label: 'Red', swatch: '#d02020' },
  { id: 'amber', label: 'Amber', swatch: '#f0a020' },
  { id: 'teal', label: 'Teal', swatch: 'rgb(0, 128, 128)' },
  { id: 'indigo', label: 'Indigo', swatch: 'hsl(235, 60%, 45%)' },
  { id: 'none', label: 'No ink' },
];

export const swatchChoices = (
  <LabSection
    title="Color swatches"
    description="An option's swatch draws its color before the label, in the list and beside the chosen value; the label names the color."
  >
    <div data-lab-demo="swatches" style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
      <SelectField label="Ink" options={inks} defaultValue="teal" />
      <Combobox aria-label="Highlight" defaultItems={inks} />
    </div>
  </LabSection>
);
