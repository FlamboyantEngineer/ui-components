import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { FolderGlyph } from '../../core/glyphs.js';
import { Button } from '../button/button.js';
import { Dialog } from '../dialog/dialog.js';
import { DockPanel, DockPanelPane } from '../dock-panel/dock-panel.js';
import { PortalContainerProvider, PortalHost } from '../portal/portal.js';
import { Section, SectionHeader } from '../section-header/section-header.js';
import {
  Popover,
  PopoverDescription,
  PopoverHeader,
  type PopoverProps,
  PopoverTitle,
  PopoverTrigger,
} from './index.js';

/** A page with a field, a trigger and the popover it opens. */
function Page({ triggerProps = {}, ...props }: Partial<PopoverProps> & { triggerProps?: object }) {
  return (
    <>
      <input aria-label="Page field" />
      <PopoverTrigger {...triggerProps}>
        <Button>Filters</Button>
        <Popover title="Filters" {...props}>
          {props.children ?? <input aria-label="City" />}
        </Popover>
      </PopoverTrigger>
    </>
  );
}

const panel = () => document.querySelector<HTMLElement>('.ui-popover');

async function open() {
  await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
  return screen.findByRole('dialog');
}

function Panel({
  showDescription,
  describedBy,
}: {
  showDescription: boolean;
  describedBy?: string;
}) {
  return (
    <PopoverTrigger>
      <Button>Settings</Button>
      <Popover aria-describedby={describedBy}>
        <PopoverHeader className="settings-header" data-section="display">
          <PopoverTitle>Display settings</PopoverTitle>
          {showDescription && (
            <PopoverDescription id="appearance-hint">
              Choose how reports are displayed.
            </PopoverDescription>
          )}
        </PopoverHeader>
        <p id="custom-hint">Available to all readers.</p>
      </Popover>
    </PopoverTrigger>
  );
}

const field = () => screen.getByRole('textbox', { name: 'Page field', hidden: true });

function Anchored() {
  const anchorRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={anchorRef}>Toolbar</div>
      <Page triggerRef={anchorRef} />
    </>
  );
}

function PanelPicker({ onExit }: { onExit?: 'remove' | 'disable' | 'dialog' }) {
  const [state, setState] = useState<'ready' | 'open' | 'closed'>('ready');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closed = state === 'closed';
  return (
    <>
      <DockPanel label="Library">
        <DockPanelPane id="files" label="Files" icon={FolderGlyph}>
          <PortalHost>
            {closed && onExit === 'remove' ? null : (
              <Button
                ref={triggerRef}
                isDisabled={closed && onExit === 'disable'}
                onPress={() => setState('open')}
              >
                Folders
              </Button>
            )}
            <Popover
              isOpen={state === 'open'}
              onOpenChange={(next) => setState(next ? 'open' : 'closed')}
              triggerRef={triggerRef}
              title="Folder"
              isNonModal
            >
              <PopoverTrigger>
                <Button>Options</Button>
                <Popover title="Options">Details</Popover>
              </PopoverTrigger>
            </Popover>
          </PortalHost>
        </DockPanelPane>
      </DockPanel>
      <Dialog title="Confirmation" initialFocus="dialog" isOpen={closed && onExit === 'dialog'}>
        Done
      </Dialog>
    </>
  );
}

describe('Popover', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('UIC-POPOVER-1.6 publishes its placement width and optionally sizes to it', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Page />);
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await screen.findByRole('dialog');
    expect(panel()?.style.getPropertyValue('--ui-trigger-width')).toBe('var(--trigger-width)');
    expect(panel()).not.toHaveAttribute('data-match-trigger-width');
    expect(panel()?.style.width).toBe('');
    rerender(<Page matchTriggerWidth />);
    expect(panel()).toHaveAttribute('data-match-trigger-width', 'true');
    expect(panel()?.style.width).toBe('var(--ui-trigger-width)');
    expectHooksMatchSpec(document.body, 'POPOVER');
  });

  it('UIC-POPOVER-2.2 returns from each nested popover to its own opener inside a docked portal', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<PanelPicker />);
    const trigger = screen.getByRole('button', { name: 'Folders' });
    await user.click(trigger);
    const options = await screen.findByRole('button', { name: 'Options' });
    // React Aria focuses a dialog again half a second after it opens, for VoiceOver.
    act(() => {
      vi.advanceTimersByTime(500);
    });
    await user.click(options);
    const nested = await screen.findByRole('dialog', { name: 'Options' });
    await waitFor(() => expect(nested).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(options).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('UIC-POPOVER-2.2 leaves focus in the dialog shown when a controlled picker closes', async () => {
    const user = userEvent.setup();
    render(<PanelPicker onExit="dialog" />);
    await user.click(screen.getByRole('button', { name: 'Folders' }));
    const picker = await screen.findByRole('dialog', { name: 'Folder' });
    await waitFor(() => expect(picker).toHaveFocus());
    await user.keyboard('{Escape}');
    const dialog = await screen.findByRole('dialog', { name: 'Confirmation' });
    await waitFor(() => expect(dialog).toHaveFocus());
  });

  it.each(['disable', 'remove'] as const)(
    'UIC-POPOVER-2.2 safely returns to the pane when closing also makes the opener unavailable (%s)',
    async (onExit) => {
      const user = userEvent.setup();
      render(<PanelPicker onExit={onExit} />);
      const trigger = screen.getByRole('button', { name: 'Folders' });
      await user.click(trigger);
      const picker = await screen.findByRole('dialog', { name: 'Folder' });
      await waitFor(() => expect(picker).toHaveFocus());
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Files' })).toHaveFocus());
      expect(trigger).not.toHaveFocus();
    },
  );

  it('UIC-POPOVER-1.1 UIC-POPOVER-3.1 UIC-POPOVER-3.4 opens a titled dialog from its trigger', async () => {
    const { container } = render(
      <Page
        className="extra"
        id="filters"
        data-testid="filters"
        data-lab="panel"
        showArrow
        showCloseButton
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Filters' });
    expect(panel()).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    const dialog = await open();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(dialog).toHaveAccessibleName('Filters');
    expect(dialog).toHaveAttribute('id', 'filters');
    expect(dialog).toHaveClass('ui-popover__dialog');
    expect(screen.getByRole('heading', { level: 2, name: 'Filters' })).toHaveClass(
      'ui-popover__title',
    );
    expect(panel()).toHaveClass('ui-popover', 'extra');
    expect(panel()).toHaveAttribute('data-lab', 'panel');
    expect(panel()?.contains(dialog)).toBe(true);
    expect(container.contains(dialog)).toBe(false);
    expectHooksMatchSpec(document.body, 'POPOVER', {
      slots: ['arrow', 'dialog', 'header', 'title', 'close', 'body'],
      callerAttributes: ['data-lab'],
    });
  });

  it('UIC-POPOVER-3.5 names and describes the popover from composed parts', async () => {
    const user = userEvent.setup();

    const { rerender } = render(<Panel showDescription />);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const dialog = await screen.findByRole('dialog', { name: 'Display settings' });
    const heading = screen.getByRole('heading', { name: 'Display settings', level: 2 });
    expect(heading.closest('.ui-popover__header')).toHaveClass('settings-header');
    expect(heading.closest('.ui-popover__header')).toHaveAttribute('data-section', 'display');
    expect(dialog).toHaveAccessibleDescription('Choose how reports are displayed.');
    expect(dialog).toHaveAttribute('aria-describedby', 'appearance-hint');
    expectHooksMatchSpec(document.body, 'POPOVER', {
      slots: ['dialog', 'header', 'title', 'description', 'body'],
      callerAttributes: ['data-section'],
    });

    rerender(<Panel showDescription describedBy="custom-hint" />);
    expect(dialog).toHaveAccessibleDescription('Available to all readers.');
    rerender(<Panel showDescription={false} />);
    expect(dialog).not.toHaveAttribute('aria-describedby');
  });

  it('UIC-POPOVER-1.1 follows a controlled trigger and opens at first with defaultOpen', async () => {
    const onOpenChange = vi.fn();
    function Controlled() {
      const [isOpen, setOpen] = useState(false);
      return (
        <Page
          triggerProps={{
            isOpen,
            onOpenChange: (next: boolean) => {
              onOpenChange(next);
              setOpen(next);
            },
          }}
        />
      );
    }
    const { unmount } = render(<Controlled />);
    await open();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(panel()).toBeNull());
    unmount();
    render(<Page triggerProps={{ defaultOpen: true }} />);
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
  });

  it.each([false, true])(
    'UIC-POPOVER-1.1 UIC-POPOVER-2.3 a non-modal opener toggles once with controlled=%s',
    async (controlled) => {
      const user = userEvent.setup();
      const onOpenChange = vi.fn();
      function Controlled() {
        const [isOpen, setOpen] = useState(false);
        const triggerRef = useRef<HTMLButtonElement>(null);
        const change = (next: boolean) => {
          onOpenChange(next);
          setOpen(next);
        };
        return (
          <PopoverTrigger isOpen={isOpen} onOpenChange={change}>
            <Button ref={triggerRef}>Filters</Button>
            <Popover
              isNonModal
              isOpen={isOpen}
              onOpenChange={change}
              triggerRef={triggerRef}
              title="Filters"
            >
              <input aria-label="City" />
            </Popover>
          </PopoverTrigger>
        );
      }
      render(controlled ? <Controlled /> : <Page isNonModal triggerProps={{ onOpenChange }} />);
      const trigger = screen.getByRole('button', { name: 'Filters' });
      await user.click(trigger);
      const dialog = await screen.findByRole('dialog', { name: 'Filters' });
      await waitFor(() => expect(dialog).toHaveFocus());
      await user.click(trigger);
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument(),
      );
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
      await waitFor(() => expect(trigger).toHaveFocus());
      await user.keyboard('{Enter}');
      await screen.findByRole('dialog', { name: 'Filters' });
      await user.keyboard('{Escape}');
      await waitFor(() => expect(trigger).toHaveFocus());
    },
  );

  it('UIC-POPOVER-1.2 UIC-POPOVER-2.1 a non-modal opener uses its own trigger while outside refusal keeps its custom anchor open', async () => {
    const user = userEvent.setup();
    const shouldClose = vi.fn(() => false);
    function Anchored() {
      const anchor = useRef<HTMLInputElement>(null);
      return (
        <>
          <input ref={anchor} aria-label="Summary" />
          <PopoverTrigger>
            <Button>Filters</Button>
            <Popover
              isNonModal
              triggerRef={anchor}
              title="Filters"
              shouldCloseOnInteractOutside={shouldClose}
            >
              <input aria-label="City" />
            </Popover>
          </PopoverTrigger>
        </>
      );
    }
    render(<Anchored />);
    const trigger = screen.getByRole('button', { name: 'Filters' });
    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Filters' });
    await waitFor(() => expect(dialog).toHaveFocus());
    await user.click(screen.getByRole('textbox', { name: 'Summary' }));
    expect(shouldClose).toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
    await user.click(trigger);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument(),
    );
  });

  it('UIC-POPOVER-1.2 UIC-POPOVER-3.2 opens a controlled popover against a chosen element', async () => {
    const onOpenChange = vi.fn();
    function Standalone() {
      const [isOpen, setOpen] = useState(false);
      const anchorRef = useRef<HTMLSpanElement>(null);
      return (
        <>
          <span ref={anchorRef}>Anchor</span>
          <button type="button" onClick={() => setOpen(true)}>
            Show
          </button>
          <Popover
            title="Details"
            showCloseButton
            isOpen={isOpen}
            onOpenChange={(next) => {
              onOpenChange(next);
              setOpen(next);
            }}
            triggerRef={anchorRef}
          >
            Four days in October.
          </Popover>
        </>
      );
    }
    render(<Standalone />);
    await userEvent.click(screen.getByRole('button', { name: 'Show' }));
    const close = await screen.findByRole('button', { name: 'Close' });
    expect(close).toHaveClass('ui-popover__close', 'ui-button');
    expect(panel()).not.toHaveAttribute('data-trigger');
    await userEvent.click(close);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(panel()).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Show' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it('UIC-POPOVER-1.2 anchors a popover in a trigger to another element and returns focus to the trigger', async () => {
    render(<Anchored />);
    await open();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus());
  });

  it('UIC-POPOVER-1.3 UIC-POPOVER-1.4 publishes the side on the panel and the arrow', async () => {
    const { unmount } = render(<Page placement="top" offset={12} crossOffset={4} showArrow />);
    await open();
    const arrow = panel()?.querySelector(':scope > .ui-popover__arrow');
    expect(arrow).toHaveAttribute('data-placement', 'top');
    expect(panel()).toHaveAttribute('data-placement', 'top');
    unmount();
    render(<Page />);
    await open();
    expect(panel()).toHaveAttribute('data-placement', 'bottom');
    expect(document.querySelector('.ui-popover__arrow')).toBeNull();
  });

  it('UIC-POPOVER-1.5 stacks on the dropdown layer and publishes its trigger', async () => {
    const { unmount } = render(<Page />);
    await open();
    expect(panel()?.style.zIndex).toBe('130');
    expect(panel()).toHaveAttribute('data-trigger', 'DialogTrigger');
    unmount();
    render(
      <PortalContainerProvider layerZIndex={{ dropdown: 700 }}>
        <Page />
      </PortalContainerProvider>,
    );
    await open();
    expect(panel()?.style.zIndex).toBe('700');
  });

  it('UIC-POPOVER-2.1 closes on Escape and outside presses unless refused', async () => {
    const { unmount } = render(<Page />);
    await open();
    await userEvent.click(document.body);
    await waitFor(() => expect(panel()).toBeNull());
    unmount();

    const shouldClose = vi.fn(() => false);
    render(<Page isEscapeDismissDisabled shouldCloseOnInteractOutside={shouldClose} />);
    await open();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(document.body);
    expect(shouldClose).toHaveBeenCalled();
    expect(panel()).not.toBeNull();
  });

  it('UIC-POPOVER-2.1 stays open on an Escape its content handled and closes on the next', async () => {
    const onOpenChange = vi.fn();
    render(
      <Page triggerProps={{ onOpenChange }}>
        <input
          aria-label="City"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && event.currentTarget.value !== '') {
              event.currentTarget.value = '';
              event.preventDefault();
            }
          }}
        />
      </Page>,
    );
    await open();
    await userEvent.type(screen.getByRole('textbox', { name: 'City' }), 'Oslo');
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(panel()).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(panel()).toBeNull());
  });

  it('UIC-POPOVER-2.2 moves focus in, keeps it inside and returns it to the trigger', async () => {
    const { unmount } = render(<Page showCloseButton />);
    const dialog = await open();
    await waitFor(() => expect(dialog).toHaveFocus());
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('textbox', { name: 'City' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus());
    unmount();

    render(
      <Page>
        <input aria-label="Search" autoFocus />
      </Page>,
    );
    await open();
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus());
  });

  it('UIC-POPOVER-2.3 hides the page while open unless non-modal', async () => {
    const { unmount } = render(<Page />);
    await open();
    expect(field().closest('[aria-hidden="true"], [inert]')).not.toBeNull();
    expect(document.documentElement.style.overflow).toBe('hidden');
    unmount();

    render(<Page isNonModal />);
    await open();
    expect(field().closest('[aria-hidden="true"], [inert]')).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');
    await userEvent.click(field());
    await waitFor(() => expect(panel()).toBeNull());
    await open();
    fireEvent.wheel(document);
    fireEvent.scroll(document);
    await waitFor(() => expect(panel()).toBeNull());
  });

  it('UIC-POPOVER-3.1 UIC-POPOVER-3.2 UIC-POPOVER-3.3 closes from its parts and names a popover without a title', async () => {
    const { unmount } = render(
      <Page showCloseButton>
        {({ close }) => (
          <button type="button" onClick={close}>
            Apply
          </button>
        )}
      </Page>,
    );
    await open();
    expect(document.querySelector('.ui-popover__body')).toContainElement(
      screen.getByRole('button', { name: 'Apply' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(panel()).toBeNull());
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(panel()).toBeNull());
    unmount();

    const { unmount: unmountColor } = render(
      <PopoverTrigger defaultOpen>
        <Button>Color</Button>
        <Popover aria-label="Color">{null}</Popover>
      </PopoverTrigger>,
    );
    expect(screen.getByRole('dialog', { name: 'Color' })).toBeInTheDocument();
    expect(document.querySelector('.ui-popover__header')).toBeNull();
    expect(document.querySelector('.ui-popover__body')).toBeNull();
    expectHooksMatchSpec(document.body, 'POPOVER', { slots: ['dialog'] });
    unmountColor();

    render(
      <>
        <span id="size-label">Brush size</span>
        <PopoverTrigger defaultOpen>
          <Button>Size</Button>
          <Popover aria-labelledby="size-label">Small, medium or large.</Popover>
        </PopoverTrigger>
      </>,
    );
    expect(screen.getByRole('dialog', { name: 'Brush size' })).toHaveClass('ui-popover__dialog');
  });

  it('UIC-POPOVER-3.1 starts headings in its body below its title wherever it opens', async () => {
    render(
      <Section title="Trips" headingLevel={4}>
        <PopoverTrigger defaultOpen>
          <Button>Details</Button>
          <Popover title="Details">
            <SectionHeader title="Stops" />
          </Popover>
        </PopoverTrigger>
      </Section>,
    );
    expect(await screen.findByRole('heading', { name: 'Details' })).toHaveProperty('tagName', 'H2');
    expect(screen.getByRole('heading', { name: 'Stops' })).toHaveProperty('tagName', 'H3');
  });
});
