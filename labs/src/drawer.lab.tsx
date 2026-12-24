import { useState } from 'react';

import { Button } from '../../src/components/button/button.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/dialog.js';
import { Drawer, type DrawerProps, DrawerTrigger } from '../../src/components/drawer/drawer.js';
import { TextField } from '../../src/components/text-field/text-field.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { DrawerCoverageSections } from './drawer-coverage-cases.js';
import { LabReadout } from './lab-output.js';

const sides = ['start', 'end', 'top', 'bottom'] as const;
const sizes = ['sm', 'md', 'lg'] as const;
const dismissals = ['outside presses refused', 'Escape refused', 'dismissal prevented'] as const;
const swipes = ['swipe either way', 'snap points'] as const;

/** A trigger button and the drawer it opens. */
function Opener({ label, ...props }: DrawerProps & { label: string }) {
  return (
    <DrawerTrigger>
      <Button size="sm">{label}</Button>
      <Drawer {...props} />
    </DrawerTrigger>
  );
}

/** A field whose Escape clears its draft first, handling the key, and lets the next one pass. */
function DraftField({ label }: { label: string }) {
  return (
    <label>
      {label}{' '}
      <input
        data-lab-draft=""
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.currentTarget.value === '') return;
          event.currentTarget.value = '';
          event.preventDefault();
        }}
      />
    </label>
  );
}

/** Footer actions; Apply closes the drawer through React Aria's close slot. */
const footer = (
  <>
    <Button size="sm" slot="close">
      Cancel
    </Button>
    <Button size="sm" variant="primary" slot="close">
      Apply
    </Button>
  </>
);

function dismissalProps(dismissal: (typeof dismissals)[number]): Partial<DrawerProps> {
  switch (dismissal) {
    case 'outside presses refused':
      return { isOutsideDismissDisabled: true };
    case 'Escape refused':
      return { isEscapeDismissDisabled: true };
    default:
      return { isDismissDisabled: true };
  }
}

function swipeProps(swipe: (typeof swipes)[number]): Partial<DrawerProps> {
  return swipe === 'snap points'
    ? { side: 'bottom', size: 'lg', snapPoints: ['50%', '100%'] }
    : { swipeDirection: 'horizontal' };
}

/** A drawer that opens a second one from its body. */
function Nested() {
  return (
    <Opener label="Edit the trip" title="Trip to Oslo" showCloseButton data-lab-drawer="outer">
      <p>Four days in October.</p>
      <DrawerTrigger>
        <Button size="sm">Choose a hotel</Button>
        <Drawer
          title="Hotels"
          side="end"
          size="sm"
          showCloseButton
          footer={footer}
          data-lab-drawer="inner"
        >
          <p>Harbour view, old town or near the station.</p>
        </Drawer>
      </DrawerTrigger>
    </Opener>
  );
}

/** A drawer the page opens itself, with a body that closes it. */
function Controlled() {
  const [isOpen, setOpen] = useState(false);
  const [choice, setChoice] = useState('none');
  return (
    <div>
      <Button size="sm" data-lab-open="controlled" onPress={() => setOpen(true)}>
        Pick a city
      </Button>
      <LabReadout name="controlled" label="Open" value={isOpen ? 'open' : 'closed'} />
      <LabReadout name="choice" label="Picked" value={choice} />
      <Drawer
        isOpen={isOpen}
        onOpenChange={setOpen}
        side="start"
        title="Cities"
        showCloseButton
        data-lab-drawer="controlled"
      >
        {({ close }) =>
          ['Lisbon', 'Oslo', 'Kyoto'].map((city) => (
            <p key={city}>
              <Button
                size="sm"
                onPress={() => {
                  setChoice(city);
                  close();
                }}
              >
                {city}
              </Button>
            </p>
          ))
        }
      </Drawer>
    </div>
  );
}

/** Rows whose drawer archives them: the one row stays with its button disabled, the other leaves. */
function Archivable() {
  const [isArchived, setArchived] = useState(false);
  const [isDeleted, setDeleted] = useState(false);
  return (
    <div data-lab-demo="opener-gone">
      <DrawerTrigger>
        <Button size="sm" isDisabled={isArchived}>
          Archive the trip
        </Button>
        <Drawer title="Archive" data-lab-drawer="archive">
          <Button size="sm" slot="close" onPress={() => setArchived(true)}>
            Archive
          </Button>
        </Drawer>
      </DrawerTrigger>
      {isDeleted ? null : (
        <DrawerTrigger>
          <Button size="sm">Delete the draft</Button>
          <Drawer title="Delete" data-lab-drawer="delete">
            <Button size="sm" slot="close" onPress={() => setDeleted(true)}>
              Delete
            </Button>
          </Drawer>
        </DrawerTrigger>
      )}
      <Button size="sm">Next trip</Button>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Positions and sizes"
      description="Each cell opens a drawer from that edge at that size. Escape, the close button, Cancel, Apply, a press on the backdrop or a swipe toward the edge closes it, and focus returns to the button."
    >
      <StateMatrix
        axes={{ side: sides, size: sizes }}
        render={({ side, size }) => (
          <Opener
            label="Filters"
            side={side}
            size={size}
            title="Filters"
            showCloseButton
            footer={footer}
            data-lab-drawer={`${side}-${size}`}
          >
            <label>
              City <input defaultValue="Lisbon" />
            </label>
            <p>Within 50 km, open this weekend.</p>
          </Opener>
        )}
      />
    </LabSection>
    <LabSection
      title="Dismissal"
      description="A drawer that ignores presses outside it, one that ignores Escape, and one that refuses every dismissal and closes only from its footer."
    >
      <StateMatrix
        axes={{ dismissal: dismissals }}
        render={({ dismissal }) => (
          <Opener
            label={dismissal}
            title="Draft"
            showCloseButton
            footer={
              <Button size="sm" variant="primary" slot="close">
                Send
              </Button>
            }
            data-lab-drawer={dismissal}
            {...dismissalProps(dismissal)}
          >
            <p>Your postcard is not sent yet.</p>
          </Opener>
        )}
      />
    </LabSection>
    <LabSection
      title="Swiping and snap points"
      description="A drawer that swipes away to either side, and a bottom drawer that opens at half its height and swipes up to its full height."
    >
      <StateMatrix
        axes={{ swipe: swipes }}
        render={({ swipe }) => (
          <Opener
            label={swipe}
            title="Itinerary"
            showCloseButton
            data-lab-drawer={swipe}
            {...swipeProps(swipe)}
          >
            {['Day 1: old town', 'Day 2: museums', 'Day 3: islands', 'Day 4: markets'].map(
              (day) => (
                <p key={day}>{day}</p>
              ),
            )}
          </Opener>
        )}
      />
    </LabSection>
    <LabSection
      title="Nested drawers"
      description="A drawer opened from a drawer stacks above it; Escape closes only the top one and focus returns inside the one beneath."
    >
      <Nested />
    </LabSection>
    <LabSection
      title="Focusing a field once open"
      description="Open Find a city: the search field has autoFocus, and takes focus only once the panel has slid in, without cutting the slide short."
    >
      <DrawerTrigger>
        <Button>Find a city</Button>
        <Drawer title="Find a city" showCloseButton data-lab-drawer="autofocus">
          <TextField label="City" autoFocus />
        </Drawer>
      </DrawerTrigger>
    </LabSection>
    <LabSection
      title="Drawer from a modal"
      description="Open Trip settings, then Pick a city: the drawer opened from the dialog takes the dialog's layer and slides in above its scrim and panel."
    >
      <DialogTrigger>
        <Button>Trip settings</Button>
        <Dialog title="Trip settings" data-lab-modal="settings">
          <DrawerTrigger>
            <Button>Pick a city</Button>
            <Drawer title="Cities" showCloseButton data-lab-drawer="from-modal">
              <ul>
                <li>Lisbon</li>
                <li>Oslo</li>
                <li>Quito</li>
              </ul>
            </Drawer>
          </DrawerTrigger>
        </Dialog>
      </DialogTrigger>
    </LabSection>
    <LabSection
      title="Escape handled inside"
      description="Type in Search, then press Escape: the field clears its draft and the drawer stays open; the next Escape closes it."
    >
      <Opener label="Search drawer" title="Search" data-lab-drawer="handled">
        <DraftField label="Search" />
      </Opener>
    </LabSection>
    <LabSection
      title="Controlled drawer"
      description="The page opens the drawer; picking a city closes it through the body's close function."
    >
      <Controlled />
    </LabSection>
    <LabSection
      title="An opener that is gone"
      description="Archive disables the button that opened its drawer and Delete removes its own; focus then moves to the next button instead of the top of the page."
    >
      <Archivable />
    </LabSection>
    <DrawerCoverageSections />
  </>,
);
