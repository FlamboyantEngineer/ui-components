// The same small app in the document of a same-origin frame and in a shadow root, for what must work
// there as it does in the page: keyboard drags, highlighted entries, names, placement and focus.

import { type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../src/components/button/button.js';
import { ListView, ListViewItem } from '../../src/components/list-row/index.js';
import { PortalContainerProvider } from '../../src/components/portal/portal.js';
import { LabSection } from './chrome/index.js';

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

/** A list the reader reorders, also from the keyboard. */
function ReorderedTowns() {
  const [towns, setTowns] = useState(['Aveiro', 'Braga', 'Coimbra']);
  return (
    <ListView
      aria-label="Towns"
      items={towns.map((town) => ({ id: town }))}
      reorder={{
        onMove: ({ keys, targetKey, position }) => {
          const rest = towns.filter((town) => !keys.includes(town));
          const index = rest.indexOf(String(targetKey)) + (position === 'after' ? 1 : 0);
          setTowns([...rest.slice(0, index), ...keys.map(String), ...rest.slice(index)]);
        },
      }}
    >
      {(item) => <ListViewItem title={item.id} />}
    </ListView>
  );
}

function WindowControls() {
  return (
    <>
      <Button>First</Button>
      <Button>Second</Button>
      <ReorderedTowns />
    </>
  );
}

export function PortalWindowApps() {
  return (
    <LabSection
      title="An app in another window's document"
      description="Focus rings and reordering from the keyboard in a same-origin frame."
    >
      <FrameApp title="App frame" height={480}>
        <WindowControls />
      </FrameApp>
    </LabSection>
  );
}
