import { SelectField } from '../../src/components/select-field/select-field.js';

/** 300 places, two in three with a second line. */
const places = Array.from({ length: 300 }, (_, index) => ({
  id: `place-${index + 1}`,
  label: `Place ${index + 1}`,
  description: index % 3 === 0 ? undefined : `Region ${(index % 7) + 1}, by the river`,
}));

/** Long lists whose rows differ in height, opening at an option far down. */
export function LongDescribed() {
  return (
    <>
      <SelectField
        label="Place"
        options={places}
        defaultValue="place-251"
        data-lab-field="long-described"
      />
      <SelectField
        label="Place without a filter"
        options={places}
        isFilterable={false}
        defaultValue="place-251"
        data-lab-field="long-described-plain"
      />
    </>
  );
}
