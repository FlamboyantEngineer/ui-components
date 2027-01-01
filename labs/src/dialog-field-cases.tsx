// A form dialog whose text fields fill the body's width while short-value fields keep theirs.

import { useState } from 'react';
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

/** Plain Enter in a one-line field saves: the count shows each save, the notes keep their Enter. */
export function DialogSubmitOnEnterCase() {
  const [saves, setSaves] = useState<string[]>([]);
  const [copies, setCopies] = useState<number>(2);
  return (
    <>
      <DialogTrigger>
        <Button size="sm">Rename the file</Button>
        <Dialog
          title="Rename the file"
          data-lab-modal="submit-on-enter"
          submitOnEnter
          primaryAction={{
            label: 'Save',
            onPress: (close) => {
              setSaves((current) => [...current, `${copies} copies`]);
              close();
            },
          }}
        >
          <TextField label="Name" defaultValue="Quarterly review" />
          <NumberField
            label="Copies"
            value={copies}
            onChange={(value) => setCopies(value ?? 1)}
            minValue={1}
          />
          <TextField label="Notes" multiline />
        </Dialog>
      </DialogTrigger>
      <p data-lab-output="submit-on-enter">Saved: {saves.join(', ') || 'nothing'}</p>
    </>
  );
}
