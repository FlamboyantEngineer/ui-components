// A form dialog whose text fields fill the body's width while short-value fields keep theirs.

import { Button } from '../../src/components/button/button.js';
import { DateTimeField } from '../../src/components/date-time-field/date-time-field.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/dialog.js';
import { NumberField } from '../../src/components/number-field/number-field.js';
import { TextField } from '../../src/components/text-field/text-field.js';

/** Text fields as wide as the body; the number and the date keep their own width. */
export function DialogFieldWidthCase() {
  return (
    <DialogTrigger>
      <Button size="sm">Schedule a review</Button>
      <Dialog
        title="Schedule a review"
        data-lab-modal="field-widths"
        primaryAction={{ label: 'Schedule', onPress: (close) => close() }}
      >
        <TextField label="Title" defaultValue="Quarterly review" />
        <NumberField label="Attendees" defaultValue={6} minValue={1} />
        <DateTimeField label="Date" defaultValue="2026-12-14" />
        <TextField
          label="Address"
          defaultValue="https://example.com/reports/2026/quarterly-summary"
        />
      </Dialog>
    </DialogTrigger>
  );
}
