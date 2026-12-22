import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../src/components/button/button.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/dialog.js';
import { DropdownMenu } from '../../src/components/dropdown-menu/dropdown-menu.js';
import { PortalContainerProvider } from '../../src/components/portal/portal.js';
import { SelectField } from '../../src/components/select-field/select-field.js';
import { LabSection } from './chrome/index.js';
import { ShadowRootApp } from './shadow-root-host.js';

const actions = [
  { id: 'copy', label: 'Copy' },
  { id: 'paste', label: 'Paste' },
];

const cities = [
  { id: 'lisbon', label: 'Lisbon' },
  { id: 'oslo', label: 'Oslo' },
];

/** Controls and their overlays in a same-origin frame, another window's document. */
function FrameOverlays() {
  const [page, setPage] = useState<HTMLElement | null>(null);
  return (
    <>
      <iframe
        title="Overlay frame"
        srcDoc='<!doctype html><html lang="en"><title>Overlay frame</title><main aria-label="Overlay frame"><h1>Overlay frame</h1></main></html>'
        style={{ display: 'block', width: 520, height: 320 }}
        onLoad={(event) =>
          setPage(event.currentTarget.contentDocument?.querySelector('main') ?? null)
        }
      />
      {page
        ? createPortal(
            <PortalContainerProvider container={page.ownerDocument.body}>
              <DropdownMenu label="Frame menu" items={actions} />
              <DialogTrigger>
                <Button>Frame dialog</Button>
                <Dialog title="Frame dialog" size="sm">
                  <p>This dialog renders in the frame.</p>
                </Dialog>
              </DialogTrigger>
              <SelectField label="Frame city" options={cities} />
            </PortalContainerProvider>,
            page,
          )
        : null}
    </>
  );
}

/** Portals whose controls sit in another document or in a shadow root. */
export function PortalWindowSections() {
  return (
    <>
      <LabSection
        title="In another window's document"
        description="Controls rendered into a same-origin frame open their overlays there. Focus returns to them when an overlay closes."
      >
        <FrameOverlays />
      </LabSection>
      <LabSection
        title="From a shadow root"
        description="A menu button in a shadow root whose menu opens in the document body, unstyled only where the page's style sheet does not reach."
      >
        <ShadowRootApp demo="shadow-menu">
          <DropdownMenu label="Shadow menu" items={actions} />
        </ShadowRootApp>
      </LabSection>
    </>
  );
}
