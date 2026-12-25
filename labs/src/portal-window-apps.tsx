// The same small app in the document of a same-origin frame and in a shadow root, for what must work
// there as it does in the page: keyboard drags, highlighted entries, names, placement and focus.

import { type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../src/components/button/button.js';
import { CommandPalette } from '../../src/components/command-palette/command-palette.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/index.js';
import { DropdownMenu } from '../../src/components/dropdown-menu/dropdown-menu.js';
import { ListView, ListViewItem } from '../../src/components/list-row/index.js';
import { PortalContainerProvider } from '../../src/components/portal/portal.js';
import { SelectField } from '../../src/components/select-field/select-field.js';
import type { Key } from '../../src/core/props.js';
import { LabSection } from './chrome/index.js';
import { ShadowRootApp } from './shadow-root-host.js';

const frameSource = (title: string) =>
  `<!doctype html><html lang="en"><title>${title}</title><main aria-label="${title}"><h1>${title}</h1></main></html>`;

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

function WindowControls() {
  return (
    <>
      <SearchedLists />
      <Button>First</Button>
      <Button>Second</Button>
      <ReorderedTowns />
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
        description="Focus rings, reordering and searched lists from the keyboard in a same-origin frame."
      >
        <FrameApp title="App frame" height={480}>
          <WindowControls />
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
            <WindowControls />
          </OwnContainer>
        </ShadowRootApp>
      </LabSection>
    </>
  );
}
