// Open overlays that a `Suspense` boundary hides while something beside them loads.

import { Suspense, use, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/index.js';
import { DropdownMenu } from '../../src/components/dropdown-menu/dropdown-menu.js';
import { SelectField } from '../../src/components/select-field/select-field.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { LabSection } from './chrome/index.js';

const never = new Promise<string>(() => {});

/** Content that loads for as long as it is rendered. */
function Waiting() {
  return use(never);
}

const towns = ['Aveiro', 'Braga', 'Coimbra'].map((label) => ({ id: label, label }));

export function OverlaysOverLoadingContent() {
  const [isLoading, setLoading] = useState(false);
  // A key that works from inside an open overlay, as fresh data would arrive under one.
  const loadBriefly = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 600);
  };
  return (
    <LabSection
      title="Overlays over content that loads"
      description="Open one and press F2: the content beside it loads for a moment, and the overlay returns with the focus where it was."
    >
      <div onKeyDownCapture={(event) => (event.key === 'F2' ? loadBriefly() : undefined)}>
        <Suspense fallback={<p role="status">Loading</p>}>
          {isLoading ? <Waiting /> : null}
          <DialogTrigger>
            <Button>Loading dialog</Button>
            <Dialog title="Address">
              <TextField label="Street" />
              <TextField label="City" />
            </Dialog>
          </DialogTrigger>
          <DialogTrigger>
            <Button>Loading kept dialog</Button>
            <Dialog title="Address" keepMounted>
              <TextField label="Street" />
              <TextField label="City" />
            </Dialog>
          </DialogTrigger>
          <DropdownMenu label="Loading menu" items={towns} />
          <SelectField label="Loading town" options={towns} />
        </Suspense>
      </div>
    </LabSection>
  );
}
