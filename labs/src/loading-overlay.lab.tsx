import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/dialog.js';
import {
  LoadingCard,
  type LoadingCardProps,
  LoadingOverlay,
  type LoadingProgress,
  LoadingRegion,
} from '../../src/components/loading-overlay/loading-overlay.js';
import { Menu, MenuPopover, MenuTrigger } from '../../src/components/menu/menu.js';
import { Table } from '../../src/components/table/table.js';
import { useEnterExit } from '../../src/utils/use-enter-exit.js';
import { LabSection, mountLab, namesOf, StateMatrix } from './chrome/index.js';
import { ShadowRootHost } from './shadow-root-host.js';

const progressStates = ['indeterminate', 'determinate'] as const;
const longHint = 'Measuring the layout of every page in the quarterly report';

function cardProps(progress: (typeof progressStates)[number], extras: string): LoadingCardProps {
  const props: LoadingCardProps = { label: 'Loading report' };
  if (progress === 'determinate') {
    props.progress = { value: 42, valueLabel: 'Estimated progress: 42%' };
  }
  if (extras !== 'label only') props.description = 'Preparing pages and figures.';
  if (extras === 'hint and step') {
    props.hint = longHint;
    props.step = { current: 6, total: 9 };
  }
  return props;
}

/** The published progress options beyond a plain value, each passed to an otherwise equal card. */
const progressOptions = {
  'shifted range': { value: 500, minValue: 200, maxValue: 800 },
  'unit formatter': { value: 3, maxValue: 12, formatOptions: { style: 'unit', unit: 'megabyte' } },
  'explicit indeterminate': { value: 42, isIndeterminate: true },
  'own progress label': { value: 42, 'aria-label': 'Pages measured' },
} satisfies Record<string, LoadingProgress>;

type LifecyclePhase = 'closed' | 'entering' | 'open' | 'exiting';

/** A standalone overlay the host keeps mounted through its exit with its own useEnterExit. */
function HostEnterExitDemo() {
  const [isOpen, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { isMounted, isEntering, isExiting } = useEnterExit(ref, isOpen);
  const phase: LifecyclePhase = !isMounted
    ? 'closed'
    : isEntering
      ? 'entering'
      : isExiting
        ? 'exiting'
        : 'open';
  const [log, setLog] = useState<LifecyclePhase[]>(['closed']);
  if (log.at(-1) !== phase) setLog([...log, phase]);
  // A slower reference duration, so each phase lasts long enough to watch.
  const slow: CSSProperties & { '--ref-duration': string } = { '--ref-duration': '0.8s' };
  return (
    <div data-lab-demo="host-enter-exit">
      <Button onPress={() => setOpen((open) => !open)}>
        {isOpen ? 'Hide the overlay' : 'Show the overlay'}
      </Button>{' '}
      <Button variant="ghost" size="sm" onPress={() => setLog([phase])}>
        Clear the log
      </Button>
      <div
        data-lab-surface="true"
        style={{ ...slow, position: 'relative', width: 320, height: 160 }}
      >
        <p>Surface content under the overlay.</p>
        {isMounted ? (
          <LoadingOverlay
            ref={ref}
            label="Loading the map"
            isEntering={isEntering}
            isExiting={isExiting}
            data-lab-overlay="host-enter-exit"
          />
        ) : null}
      </div>
      <p>
        Phase: <output data-lab-output="phase">{phase}</output>
      </p>
      <p>
        Phases so far: <output data-lab-output="phases">{log.join(' → ')}</output>
      </p>
    </div>
  );
}

/** A region rendered into an open shadow root, as a web component would hold it. */
function ShadowRegionDemo() {
  const [isSaving, setSaving] = useState(false);
  useEffect(() => {
    if (!isSaving) return undefined;
    // Lab-only stand-in for the save finishing.
    const timer = setTimeout(() => setSaving(false), 1500);
    return () => clearTimeout(timer);
  }, [isSaving]);
  const region = (
    <LoadingRegion isLoading={isSaving} label="Saving note">
      <p>
        <label>
          Note <input name="note" defaultValue="Bring the charts" />
        </label>
      </p>
    </LoadingRegion>
  );
  return (
    <>
      <p>
        <Button onPress={() => setSaving(true)}>Save note</Button>
      </p>
      <ShadowRootHost demo="shadow-region">{region}</ShadowRootHost>
    </>
  );
}

function RegionDemo() {
  const [isLoading, setLoading] = useState(false);
  const [isSaving, setSaving] = useState(false);
  useEffect(() => {
    if (!isSaving) return undefined;
    // Lab-only stand-in for the save finishing.
    const timer = setTimeout(() => setSaving(false), 1500);
    return () => clearTimeout(timer);
  }, [isSaving]);
  return (
    <div data-lab-demo="region">
      <p>
        <Button onPress={() => setLoading((value) => !value)}>
          {isLoading ? 'Stop loading' : 'Start loading'}
        </Button>
      </p>
      <LoadingRegion
        isLoading={isLoading || isSaving}
        label="Saving city"
        hint="Writing to the server"
        step={{ current: 1, total: 2 }}
        data-lab-region="form"
      >
        <div style={{ width: 320, minHeight: 200 }}>
          <p>
            <label>
              City <input name="city" defaultValue="Lisbon" />
            </label>
          </p>
          <p>
            <Button variant="primary" onPress={() => setSaving(true)}>
              Apply
            </Button>
          </p>
        </div>
      </LoadingRegion>
    </div>
  );
}

interface Fruit {
  id: string;
  name: string;
  color: string;
  origin: string;
  price: string;
}

const fruitRows: Fruit[] = [
  { id: 'apple', name: 'Apple', color: 'Red', origin: 'Portugal', price: '1.20' },
  { id: 'pear', name: 'Pear', color: 'Green', origin: 'Spain', price: '1.40' },
  { id: 'plum', name: 'Plum', color: 'Purple', origin: 'France', price: '2.10' },
  { id: 'fig', name: 'Fig', color: 'Purple', origin: 'Greece', price: '3.30' },
];

/** A table with a sticky header, pinned columns and column groups under a loading region. */
function PinnedTableDemo() {
  const [isLoading, setLoading] = useState(true);
  return (
    <div data-lab-demo="pinned-table">
      <p>
        <Button onPress={() => setLoading((value) => !value)}>
          {isLoading ? 'Stop loading' : 'Start loading'}
        </Button>
      </p>
      <LoadingRegion isLoading={isLoading} label="Refreshing prices">
        <div style={{ width: 420, height: 200 }}>
          <Table
            aria-label="Fruit prices"
            rows={fruitRows}
            stickyHeader
            size="sm"
            columns={[
              { id: 'name', header: 'Name', pin: 'start', width: 120 },
              { id: 'color', header: 'Color', width: 140 },
              { id: 'origin', header: 'Origin', width: 140 },
              { id: 'price', header: 'Price', width: 120, align: 'end', pin: 'end' },
            ]}
            columnGroups={[{ id: 'look', header: 'Look', columns: ['color', 'origin'] }]}
          />
        </div>
      </LoadingRegion>
    </div>
  );
}

/** Lab-only stand-in for a load finishing after the given delay. */
function useTimedLoad(): [boolean, (duration: number) => void] {
  const [duration, setDuration] = useState<number | null>(null);
  useEffect(() => {
    if (duration === null) return undefined;
    const timer = setTimeout(() => setDuration(null), duration);
    return () => clearTimeout(timer);
  }, [duration]);
  return [duration !== null, setDuration];
}

function NestedDemo() {
  const [isOuterLoading, startOuter] = useTimedLoad();
  const [isInnerLoading, startInner] = useTimedLoad();
  const [isFileLoading, startFile] = useTimedLoad();
  const [isPanelStarting, deferChildren] = useTimedLoad();
  const save = (outer: number, inner: number) => {
    startOuter(outer);
    startInner(inner);
  };
  const saveAll = () => {
    save(800, 1600);
    startFile(2400);
    // Let the panel take focus before both nested regions start to load.
    deferChildren(200);
  };
  return (
    <div data-lab-demo="nested-regions">
      <LoadingRegion isLoading={isOuterLoading} label="Loading panel" data-lab-region="outer">
        <div style={{ width: 360, minHeight: 240, padding: 12 }}>
          <p>Panel</p>
          <LoadingRegion
            isLoading={isInnerLoading && !isPanelStarting}
            label="Saving note"
            data-lab-region="inner"
          >
            <div style={{ minHeight: 140 }}>
              <p>
                <label>
                  Note <input name="note" defaultValue="Plums" />
                </label>
              </p>
              <p>
                <Button onPress={() => save(1600, 800)}>Save, note first</Button>{' '}
                <Button onPress={() => save(800, 1600)}>Save, panel first</Button>
              </p>
              <LoadingRegion
                isLoading={isFileLoading && !isPanelStarting}
                label="Saving file"
                data-lab-region="file"
              >
                <Button onPress={saveAll}>Save panel, note and file</Button>
              </LoadingRegion>
            </div>
          </LoadingRegion>
        </div>
      </LoadingRegion>
    </div>
  );
}

function MenuDemo() {
  const [isLoading, startLoading] = useTimedLoad();
  const [isScheduled, setScheduled] = useState(false);
  const [lastAction, setLastAction] = useState('none');
  useEffect(() => {
    if (!isScheduled) return undefined;
    // Lab-only stand-in for a refresh that starts while the menu is open.
    const timer = setTimeout(() => {
      setScheduled(false);
      startLoading(1500);
    }, 1000);
    return () => clearTimeout(timer);
  }, [isScheduled, startLoading]);
  return (
    <div data-lab-demo="menu-in-region">
      <p>
        <Button onPress={() => setScheduled(true)}>Refresh in a second</Button>
      </p>
      <LoadingRegion isLoading={isLoading} label="Refreshing">
        <div style={{ width: 320, minHeight: 120 }}>
          <MenuTrigger>
            <Button>Actions</Button>
            <MenuPopover>
              <Menu
                aria-label="Actions"
                items={[
                  { id: 'run', label: 'Run action' },
                  { id: 'more', label: 'More', items: [{ id: 'copy', label: 'Copy' }] },
                ]}
                onAction={(key) => setLastAction(String(key))}
              />
            </MenuPopover>
          </MenuTrigger>
          <p>Last action: {lastAction}</p>
        </div>
      </LoadingRegion>
    </div>
  );
}

function DelayDemo() {
  const [isLoading, setLoading] = useState(false);
  return (
    <div data-lab-demo="delay">
      <p>
        <Button onPress={() => setLoading((value) => !value)}>
          {isLoading ? 'Stop searching' : 'Start searching'}
        </Button>
      </p>
      <LoadingRegion isLoading={isLoading} delay={500} label="Searching recipes">
        <div style={{ width: 320, height: 160 }}>
          <p>Soups, salads and stews.</p>
          <Button>Open recipe</Button>
        </div>
      </LoadingRegion>
    </div>
  );
}

function FullscreenDemo() {
  const [isLoading, setLoading] = useState(false);
  useEffect(() => {
    if (!isLoading) return undefined;
    // Lab-only stand-in for the work finishing: Escape ends it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLoading(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isLoading]);
  return (
    <div data-lab-demo="fullscreen">
      <Button onPress={() => setLoading(true)}>Open the cookbook</Button>
      {isLoading ? (
        <LoadingOverlay fullscreen label="Opening the cookbook" data-lab-overlay="fullscreen" />
      ) : null}
    </div>
  );
}

/**
 * A region whose Edit button opens a dialog with a menu. Refresh reloads the list for three
 * seconds while the dialog stays usable; Save closes the dialog and starts the refresh at once.
 */
function DialogFromRegion() {
  const [isLoading, setLoading] = useState(false);
  const [isOpen, setOpen] = useState(false);
  const [last, setLast] = useState('none');
  useEffect(() => {
    if (!isLoading) return undefined;
    const timer = window.setTimeout(() => setLoading(false), 3000);
    return () => window.clearTimeout(timer);
  }, [isLoading]);
  return (
    <div data-lab-demo="dialog-from-region">
      <LoadingRegion isLoading={isLoading} label="Refreshing the list">
        <Button onPress={() => setOpen(true)}>Edit the list</Button>
        <Dialog
          title="Edit the list"
          isOpen={isOpen}
          onOpenChange={setOpen}
          primaryAction={{
            label: 'Save',
            onPress: (close) => {
              close();
              setLoading(true);
            },
          }}
          data-lab-modal="from-region"
        >
          <p>
            <Button onPress={() => setLoading(true)}>Refresh the list</Button>
          </p>
          <MenuTrigger>
            <Button>Sort</Button>
            <MenuPopover>
              <Menu
                aria-label="Sort"
                items={[
                  { id: 'name', label: 'By name' },
                  { id: 'date', label: 'By date' },
                ]}
                onAction={(key) => setLast(String(key))}
              />
            </MenuPopover>
          </MenuTrigger>
        </Dialog>
      </LoadingRegion>
      <p>
        Sorted: <output data-lab-output="sorted">{last}</output>
      </p>
    </div>
  );
}

/** A dialog whose Save shows a full-screen cover for two seconds over it. */
function SavingFromDialog() {
  const [isSaving, setSaving] = useState(false);
  useEffect(() => {
    if (!isSaving) return undefined;
    const timer = window.setTimeout(() => setSaving(false), 2000);
    return () => window.clearTimeout(timer);
  }, [isSaving]);
  return (
    <DialogTrigger>
      <Button>Edit the recipe</Button>
      <Dialog
        title="Edit the recipe"
        isOutsideDismissDisabled={isSaving}
        cancelAction={null}
        data-lab-modal="saving"
      >
        <Button onPress={() => setSaving(true)}>Save the recipe</Button>
        {isSaving ? (
          <LoadingOverlay fullscreen label="Saving the recipe" data-lab-overlay="from-dialog" />
        ) : null}
      </Dialog>
    </DialogTrigger>
  );
}

mountLab(
  <>
    <LabSection
      title="Card"
      description="The status card drawn in place: indeterminate and measured progress, with optional description, hint and step."
    >
      <StateMatrix
        axes={{ extras: ['label only', 'description', 'hint and step'], progress: progressStates }}
        render={({ extras, progress }) => (
          <div style={{ width: 320 }}>
            <LoadingCard {...cardProps(progress, extras)} />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Progress options"
      description="A range from 200 to 800 (500 reads 50%), a unit formatter that words the bar's value text in megabytes, a value marked indeterminate (no percentage, no level) and a progress aria-label that names the bar apart from the card's label. The code column shows what each card receives."
    >
      <StateMatrix
        axes={{ progress: namesOf(progressOptions) }}
        render={({ progress }) => (
          <div style={{ width: 320 }}>
            <LoadingCard label="Loading report" progress={progressOptions[progress]} />
            <code data-lab-output="progress">{JSON.stringify(progressOptions[progress])}</code>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Overlay"
      description="The cover over a bounded 320 × 220 surface: the card on a scrim, or the scrim alone."
    >
      <StateMatrix
        axes={{ presentation: ['card', 'scrim'], progress: progressStates }}
        render={({ presentation, progress }) => (
          <div data-lab-surface="true" style={{ position: 'relative', width: 320, height: 220 }}>
            <p>Surface content under the overlay.</p>
            <LoadingOverlay presentation={presentation} {...cardProps(progress, 'hint and step')} />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Region"
      description="Idle and loading regions. While loading, the content is inert and the region is busy."
    >
      <StateMatrix
        axes={{ state: ['idle', 'loading'] }}
        render={({ state }) => (
          <LoadingRegion isLoading={state === 'loading'} label="Loading fruit">
            <div style={{ width: 320, height: 200 }}>
              <p>Apple, pear, plum.</p>
              <Button>Edit fruit</Button>
            </div>
          </LoadingRegion>
        )}
      />
    </LabSection>
    <LabSection
      title="Blocking a form"
      description="Start loading to block the form, then stop it, or press Apply to save for a moment: focus waits on the region and returns to Apply. The cover fades in and out with useEnterExit."
    >
      <RegionDemo />
    </LabSection>
    <LabSection
      title="Blocking pinned content"
      description="A table with a sticky header, pinned first and last columns and a column group, blocked while it refreshes: the cover and its card paint above the pinned header cells and the group row."
    >
      <PinnedTableDemo />
    </LabSection>
    <LabSection
      title="Nested regions"
      description="Save the panel and note in either order. Save panel, note and file starts a third load. Focus waits on the panel, then the note, then the file before returning to the button."
    >
      <NestedDemo />
    </LabSection>
    <LabSection
      title="Menus opened from the content"
      description="Press Refresh, then open Actions within a second: when the region starts loading the menu closes, focus waits on the region, and it returns to Actions once loading ends."
    >
      <MenuDemo />
    </LabSection>
    <LabSection
      title="Blocking inside a shadow root"
      description="The region lives in an open shadow root, unstyled there. Focus the note, then save it from outside (with a pointer, focus moves to the button): focus in the note waits on the region and returns to the note."
    >
      <ShadowRegionDemo />
    </LabSection>
    <LabSection
      title="Show delay"
      description="With delay={500}, the region blocks only once a search has run for half a second; stop it sooner and nothing flashes."
    >
      <DelayDemo />
    </LabSection>
    <LabSection
      title="Enter and exit flags from the host"
      description="A standalone overlay the host mounts itself: it times isEntering and isExiting with its own useEnterExit on the overlay's ref, so the cover fades in, stays mounted while it fades out and unmounts after. Show and hide it again to replay; the log lists each phase."
    >
      <HostEnterExitDemo />
    </LabSection>
    <LabSection
      title="Full screen"
      description="A full-screen overlay covers the viewport from the overlay layer until you press Escape."
    >
      <FullscreenDemo />
    </LabSection>
    <LabSection
      title="Dialog opened from a loading region"
      description="Open Edit the list, press Refresh the list, then open Sort: the dialog and its menu stay usable while the list beneath reloads. Press Save instead: the dialog closes as the list reloads, focus waits on the region and returns to Edit the list once it is ready."
    >
      <DialogFromRegion />
    </LabSection>
    <LabSection
      title="Full screen over a dialog"
      description="Open the dialog and press Save the recipe: the full-screen cover shows above the dialog for two seconds, announces its status and blocks presses to the dialog."
    >
      <SavingFromDialog />
    </LabSection>
  </>,
);
