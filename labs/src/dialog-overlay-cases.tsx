import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { ComboboxField } from '../../src/components/combobox/combobox.js';
import { Dialog } from '../../src/components/dialog/dialog.js';
import { HoverCard, HoverCardTrigger } from '../../src/components/hover-card/hover-card.js';
import { Popover, PopoverTrigger } from '../../src/components/popover/popover.js';
import { SelectField } from '../../src/components/select-field/select-field.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { LabSection } from './chrome/index.js';

const cities = [
  { id: 'lisbon', label: 'Lisbon' },
  { id: 'porto', label: 'Porto' },
];

function OverlayDialog({ name, isNonModal }: { name: string; isNonModal: boolean }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button onPress={() => setOpen(true)}>{name}</Button>{' '}
      <Dialog
        title={name}
        size="sm"
        isNonModal={isNonModal}
        isOpen={isOpen}
        onOpenChange={setOpen}
        cancelAction={null}
      >
        <TextField label="Name" />
        <SelectField label="City" options={cities} />
        <ComboboxField label="Next city" defaultItems={cities} />
        <HoverCardTrigger delay={0}>
          <Button size="sm">About the trip</Button>
          <HoverCard aria-label="About the trip">Two nights in each city.</HoverCard>
        </HoverCardTrigger>{' '}
        <PopoverTrigger>
          <Button size="sm">More</Button>
          <Popover title="More">Three more trips.</Popover>
        </PopoverTrigger>
      </Dialog>
    </>
  );
}

/** Lists, previews and popovers opened from a dialog. */
export function DialogOverlaySections() {
  return (
    <LabSection
      title="Overlays opened from a dialog"
      description="Escape closes the innermost overlay first: a list, a preview the pointer opened, then the dialog. In the non-modal dialog a press elsewhere in it closes an open list or popover."
    >
      <OverlayDialog name="Trip form" isNonModal={false} />
      <OverlayDialog name="Trip notes" isNonModal />
    </LabSection>
  );
}
