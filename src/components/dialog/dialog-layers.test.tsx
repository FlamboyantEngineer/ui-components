import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { IntersectionObserverStub } from '../../../test/observers.js';
import { Button } from '../button/button.js';
import { CommandPalette } from '../command-palette/command-palette.js';
import { Drawer } from '../drawer/drawer.js';
import { Popover, PopoverTrigger } from '../popover/popover.js';
import { Dialog, DialogTrigger, Sheet } from './dialog.js';

/** The stacking height of the overlay around the dialog named `name`. */
function stackingOf(name: string): number {
  let node: HTMLElement | null = screen.getByRole('dialog', { name, hidden: true });
  while (node && !node.style.zIndex) node = node.parentElement;
  return Number(htmlElement(node).style.zIndex);
}

const overlays: Array<[string, ReactNode]> = [
  ['dialog', <Dialog key="d" title="Inner" defaultOpen />],
  ['kept dialog', <Dialog key="k" title="Inner" defaultOpen keepMounted />],
  ['non-modal dialog', <Dialog key="n" title="Inner" defaultOpen isNonModal />],
  ['sheet', <Sheet key="s" title="Inner" defaultOpen />],
  ['drawer', <Drawer key="w" title="Inner" isOpen />],
  ['command palette', <CommandPalette key="c" aria-label="Inner" defaultOpen items={[]} />],
];

describe('overlays opened from an overlay on a higher layer', () => {
  beforeAll(() => {
    Element.prototype.scrollTo = () => {};
  });
  afterAll(() => {
    // @ts-expect-error -- jsdom has no scrollTo; the stub goes away with the suite.
    delete Element.prototype.scrollTo;
  });
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(overlays)(
    'UIC-DIALOG-1.2 UIC-POPOVER-1.5 UIC-COMMAND-PALETTE-1.2 stacks a %s opened from a popover above it',
    (_name, overlay) => {
      render(
        <PopoverTrigger defaultOpen>
          <Button>More</Button>
          <Popover title="Outer">{overlay}</Popover>
        </PopoverTrigger>,
      );
      expect(stackingOf('Outer')).toBe(130);
      expect(stackingOf('Inner')).toBe(130);
    },
  );

  it('UIC-DIALOG-1.2 keeps raising what a raised dialog opens', () => {
    render(
      <DialogTrigger defaultOpen>
        <Button>More</Button>
        <Dialog title="Outer" placement="bottom">
          <Dialog title="Middle" defaultOpen>
            <Drawer title="Inner" isOpen />
          </Dialog>
        </Dialog>
      </DialogTrigger>,
    );
    expect(stackingOf('Middle')).toBe(130);
    expect(stackingOf('Inner')).toBe(130);
  });

  it('UIC-DRAWER-1.4 stacks an overlay opened from a drawer footer on the layer of the drawer', () => {
    render(
      <Drawer
        title="Outer"
        layer="dropdown"
        isOpen
        footer={<Dialog title="Inner" defaultOpen />}
      />,
    );
    expect(stackingOf('Inner')).toBe(130);
  });
});
