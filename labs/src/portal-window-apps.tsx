// The same small app in the document of a same-origin frame and in a shadow root, for what must work
// there as it does in the page: keyboard drags, highlighted entries, names, placement and focus.

import { type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../src/components/button/button.js';
import { Card, CardContent } from '../../src/components/card/index.js';
import { CodeEditor } from '../../src/components/code-editor/index.js';
import { CommandPalette } from '../../src/components/command-palette/command-palette.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/index.js';
import { DropdownMenu } from '../../src/components/dropdown-menu/dropdown-menu.js';
import { ListView, ListViewItem, ListViewSection } from '../../src/components/list-row/index.js';
import { NumberField } from '../../src/components/number-field/number-field.js';
import { PortalContainerProvider } from '../../src/components/portal/portal.js';
import { SelectField } from '../../src/components/select-field/select-field.js';
import type { Key } from '../../src/core/props.js';
import { LabSection } from './chrome/index.js';
import { ShadowRootApp } from './shadow-root-host.js';

// The frame has no style sheet of the lab's, so a slider's track takes its size here.
const trackStyle = '<style>.ui-number-field__track { width: 200px; height: 16px }</style>';

const frameSource = (title: string) =>
  `<!doctype html><html lang="en"><title>${title}</title>${trackStyle}<main aria-label="${title}"><h1>${title}</h1></main></html>`;

/** Renders `children` into a same-origin frame, whose body holds their overlays. */
export function FrameApp({
  title,
  height = 320,
  children,
}: {
  title: string;
  height?: number;
  children: ReactNode;
}) {
  const [page, setPage] = useState<HTMLElement | null>(null);
  return (
    <>
      <iframe
        title={title}
        srcDoc={frameSource(title)}
        style={{ display: 'block', width: 520, height }}
        onLoad={(event) =>
          setPage(event.currentTarget.contentDocument?.querySelector('main') ?? null)
        }
      />
      {page
        ? createPortal(
            <PortalContainerProvider container={page.ownerDocument.body}>
              {children}
            </PortalContainerProvider>,
            page,
          )
        : null}
    </>
  );
}

/** Keeps the overlays of `children` beside them, in an element that is their containing block. */
function OwnContainer({ children }: { children: ReactNode }) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  return (
    <>
      <PortalContainerProvider container={container}>{children}</PortalContainerProvider>
      <div ref={setContainer} style={{ position: 'relative' }} />
    </>
  );
}

/** A list the reader reorders, also from the keyboard. */
function ReorderedTowns() {
  const [names, setNames] = useState(['Aveiro', 'Braga', 'Coimbra']);
  return (
    <ListView
      aria-label="Towns"
      items={names.map((town) => ({ id: town }))}
      reorder={{
        onMove: ({ keys, targetKey, position }) => {
          const rest = names.filter((town) => !keys.includes(town));
          const index = rest.indexOf(String(targetKey)) + (position === 'after' ? 1 : 0);
          setNames([...rest.slice(0, index), ...keys.map(String), ...rest.slice(index)]);
        },
      }}
    >
      {(item) => <ListViewItem title={item.id} />}
    </ListView>
  );
}

const commands = [
  { id: 'copy', label: 'Copy' },
  { id: 'paste', label: 'Paste' },
];

const towns = Array.from({ length: 12 }, (_, index) => {
  const letter = String.fromCharCode(65 + index);
  return { id: `town-${letter.toLowerCase()}`, label: `Town ${letter}` };
});

/** A command palette and a searched select, whose fields pass their keys on to the lists. */
function SearchedLists() {
  const [isOpen, setOpen] = useState(false);
  const [ran, setRan] = useState('none');
  const [town, setTown] = useState<Key | null>(null);
  return (
    <>
      <Button onPress={() => setOpen(true)}>Commands</Button>
      <CommandPalette
        items={commands}
        isOpen={isOpen}
        onOpenChange={setOpen}
        shortcut={null}
        onAction={(key) => setRan(String(key))}
      />
      <SelectField label="Town" options={towns} value={town} onChange={setTown} />
      <p role="status">
        Command: {ran}. Town: {town ?? 'none'}.
      </p>
    </>
  );
}

/** A dialog, a sectioned list and a row's handle, which are named and described by other elements. */
function NamedParts() {
  return (
    <>
      <DialogTrigger>
        <Button>Edit town</Button>
        <Dialog title="Town details">
          <p>The title names the dialog.</p>
        </Dialog>
      </DialogTrigger>
      <ListView aria-label="Sectioned towns">
        <ListViewSection id="north" title="North">
          <ListViewItem id="porto" title="Porto" />
        </ListViewSection>
      </ListView>
    </>
  );
}

/** A slider whose owner saves once the reader lets go. */
function SavedVolume() {
  const [saved, setSaved] = useState(40);
  return (
    <>
      <NumberField
        label="Volume"
        display="slider"
        defaultValue={40}
        onChangeEnd={(value) => setSaved(value ?? 0)}
      />
      <p>Saved volume: {saved}</p>
    </>
  );
}

/** Text the reader selects, in a card that opens on a click, and code whose brackets match. */
function SelectedText({ title }: { title: string }) {
  const [opened, setOpened] = useState(0);
  return (
    <>
      <Card title={title} headingLevel={2} onAction={() => setOpened((count) => count + 1)}>
        <CardContent>
          <p>The river runs through three towns.</p>
        </CardContent>
      </Card>
      <p>Card opened: {opened}</p>
      <CodeEditor label="Formula" defaultValue="f(a)" />
    </>
  );
}

function WindowControls({ cardTitle }: { cardTitle: string }) {
  return (
    <>
      <SearchedLists />
      <Button>First</Button>
      <Button>Second</Button>
      <ReorderedTowns />
      <NamedParts />
      <SavedVolume />
      <SelectedText title={cardTitle} />
    </>
  );
}

/** A dialog and one that stays mounted while closed, which block the page of the window they are in. */
function BlockingDialogs() {
  return (
    <>
      {[false, true].map((keepMounted) => (
        <DialogTrigger key={String(keepMounted)}>
          <Button>{keepMounted ? 'Kept details' : 'Plain details'}</Button>
          <Dialog title="Details" keepMounted={keepMounted}>
            <p>The page behind waits.</p>
          </Dialog>
        </DialogTrigger>
      ))}
    </>
  );
}

/** Menus and a select between tall spacers, for a document that scrolls. */
function ScrolledControls() {
  return (
    <>
      <BlockingDialogs />
      <div style={{ height: 600 }} />
      <DropdownMenu label="Scrolled menu" items={commands} />
      <SelectField label="Scrolled town" options={towns.slice(0, 4)} />
      <OwnContainer>
        <DropdownMenu label="Hosted menu" items={commands} />
      </OwnContainer>
      <div style={{ height: 900 }} />
    </>
  );
}

export function PortalWindowApps() {
  return (
    <>
      <LabSection
        title="An app in another window's document"
        description="Focus rings, reordering, searched lists, names and descriptions in a same-origin frame."
      >
        <FrameApp title="App frame" height={480}>
          <WindowControls cardTitle="Rivers in the frame" />
        </FrameApp>
      </LabSection>
      <LabSection
        title="Overlays in a scrolled frame"
        description="Menus and a list open beside their buttons however far the frame's document is scrolled, and an open dialog or list blocks that document."
      >
        <FrameApp title="Scrolled frame" height={480}>
          <ScrolledControls />
        </FrameApp>
      </LabSection>
      <LabSection
        title="An app in a shadow root"
        description="The same controls in an open shadow root that holds their overlays too, without the page's style sheet."
      >
        <ShadowRootApp demo="shadow-app">
          <OwnContainer>
            <WindowControls cardTitle="Rivers in the shadow root" />
          </OwnContainer>
        </ShadowRootApp>
      </LabSection>
    </>
  );
}
