import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity, type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { renderBesideSuspending } from '../../../test/suspense.js';
import { UiProvider } from '../../core/provider.js';
import { Button as AriaButton } from '../../primitives/index.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { Portal, PortalContainerProvider } from '../portal/portal.js';
import { Section, SectionHeader } from '../section-header/section-header.js';
import { Dialog, type DialogProps, type DialogRenderProps, DialogTrigger } from './dialog.js';
import { isDialogPrimaryShortcut } from './dialog-shortcut.js';

type HarnessProps = Omit<DialogProps, 'isOpen' | 'title'> & {
  title?: ReactNode;
  initiallyOpen?: boolean;
  before?: ReactNode;
};

/** A trigger button and a controlled modal; the modal reports closes through onOpenChange. */
function Harness({
  title = 'Rename',
  initiallyOpen = false,
  before,
  onOpenChange,
  ...props
}: HarnessProps) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <>
      {before}
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Dialog
        {...props}
        title={title}
        isOpen={open}
        onOpenChange={(next) => {
          onOpenChange?.(next);
          setOpen(next);
        }}
      />
    </>
  );
}

async function openHarness(props: HarnessProps = {}) {
  const user = userEvent.setup();

  const view = render(<Harness {...props} />);
  await user.click(screen.getByRole('button', { name: 'Open' }));
  const dialog = await screen.findByRole(props.role ?? 'dialog');
  return { ...view, dialog, trigger: screen.getByRole('button', { name: 'Open', hidden: true }) };
}

const overlay = () => document.querySelector<HTMLElement>('.ui-dialog');

const shortcut = () =>
  new KeyboardEvent('keydown', {
    key: 'Enter',
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });

const runFromField = ({ runPrimaryAction }: { runPrimaryAction: () => void }) => (
  <input
    aria-label="Name"
    onKeyDown={(event) => {
      if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) runPrimaryAction();
    }}
  />
);

function Nested() {
  const [inner, setInner] = useState(false);
  return (
    <Dialog title="Outer" isOpen>
      <button type="button" onClick={() => setInner(true)}>
        More
      </button>
      <Dialog title="Inner" isOpen={inner} onOpenChange={setInner} cancelAction={{}}>
        Inner body
      </Dialog>
    </Dialog>
  );
}
function NestedDialogs() {
  const [inner, setInner] = useState(false);
  return (
    <Dialog title="Outer" isOpen>
      <button type="button" onClick={() => setInner(true)}>
        More
      </button>
      <Dialog title="Inner" isOpen={inner} onOpenChange={setInner}>
        <Portal layer="toast">Saved</Portal>
        <Portal layer="tooltip">Hint</Portal>
      </Dialog>
    </Dialog>
  );
}

describe('Dialog', () => {
  describe('overlay', () => {
    it('UIC-DIALOG-1.1 renders nothing while closed and the overlay, panel and dialog while open', async () => {
      const { container, dialog } = await openHarness({ children: <p>Body</p> });
      expect(overlay()?.parentElement).toBe(document.body);
      expect(container.querySelector('.ui-dialog')).toBeNull();
      expect(dialog).toHaveClass('ui-dialog__dialog');
      expect(dialog.parentElement).toHaveClass('ui-dialog__panel');
      expect(dialog.parentElement?.parentElement).toBe(overlay());
      expectHooksMatchSpec(document.body, 'DIALOG', {
        slots: ['panel', 'dialog', 'header', 'heading', 'title', 'body'],
      });
    });

    it('UIC-DIALOG-1.1 reports closes, opens uncontrolled from defaultOpen and follows a DialogTrigger', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      const { unmount } = render(
        <Dialog title="Draft" defaultOpen onOpenChange={onOpenChange}>
          Body
        </Dialog>,
      );
      expect(screen.getByRole('dialog', { name: 'Draft' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      unmount();

      render(
        <DialogTrigger>
          <AriaButton>Details</AriaButton>
          <Dialog title="Details" cancelAction={{ label: 'Done' }}>
            Body
          </Dialog>
        </DialogTrigger>,
      );
      await user.click(screen.getByRole('button', { name: 'Details' }));
      expect(await screen.findByRole('dialog', { name: 'Details' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Done' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('UIC-DIALOG-1.1 reports the closes it makes inside a DialogTrigger', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      const onTriggerChange = vi.fn();
      render(
        <DialogTrigger onOpenChange={onTriggerChange}>
          <AriaButton>Details</AriaButton>
          <Dialog title="Details" cancelAction={{ label: 'Done' }} onOpenChange={onOpenChange}>
            Body
          </Dialog>
        </DialogTrigger>,
      );
      await user.click(screen.getByRole('button', { name: 'Details' }));
      await screen.findByRole('dialog', { name: 'Details' });
      expect(onTriggerChange).toHaveBeenLastCalledWith(true);
      await user.click(screen.getByRole('button', { name: 'Done' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
      expect(onTriggerChange).toHaveBeenLastCalledWith(false);
      await user.click(screen.getByRole('button', { name: 'Details' }));
      await screen.findByRole('dialog', { name: 'Details' });
      await user.keyboard('{Escape}');
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(false);
    });

    it('UIC-DIALOG-1.6 opens from its trigger, reports changes and returns focus', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      render(
        <DialogTrigger defaultOpen onOpenChange={onOpenChange}>
          <Button>Settings</Button>
          <Dialog title="Settings">Body</Dialog>
        </DialogTrigger>,
      );
      expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(onOpenChange).toHaveBeenLastCalledWith(false);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      const trigger = screen.getByRole('button', { name: 'Settings' });
      await user.click(trigger);
      expect(onOpenChange).toHaveBeenLastCalledWith(true);
      await user.keyboard('{Escape}');
      await waitFor(() => expect(trigger).toHaveFocus());
    });

    it('UIC-DIALOG-1.2 covers the viewport on the modal layer and honours provider z-indexes', async () => {
      await openHarness();
      const root = overlay();
      expect(root).toHaveAttribute('data-layer', 'modal');
      expect(root?.style.position).toBe('fixed');
      expect(root?.style.zIndex).toBe('120');
      expect(root?.style.inset).toMatch(/^0(px)?$/);
    });

    it('UIC-DIALOG-1.2 applies a provider layer z-index', () => {
      render(
        <PortalContainerProvider layerZIndex={{ modal: 900 }}>
          <Dialog title="Layered" isOpen>
            Body
          </Dialog>
        </PortalContainerProvider>,
      );
      expect(overlay()?.style.zIndex).toBe('900');
    });

    it('UIC-DIALOG-1.2 stacks a modal opened from a modal above it, below the tooltip and toast layers', async () => {
      const user = userEvent.setup();

      render(<NestedDialogs />);
      await user.click(screen.getByRole('button', { name: 'More' }));
      await screen.findByRole('dialog', { name: 'Inner' });
      const overlays = [...document.querySelectorAll<HTMLElement>('body > .ui-dialog')];
      expect(overlays).toHaveLength(2);
      const outer = requireDefined(overlays[0]);
      const inner = requireDefined(overlays[1]);
      expect(within(outer).getByRole('heading', { hidden: true })).toHaveTextContent('Outer');
      expect(within(inner).getByRole('heading')).toHaveTextContent('Inner');
      expect(outer.compareDocumentPosition(inner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(Number(inner.style.zIndex)).toBe(Number(outer.style.zIndex));
      for (const layer of ['tooltip', 'toast']) {
        const portal = document.querySelector<HTMLElement>(`.ui-portal[data-layer="${layer}"]`);
        expect(Number(portal?.style.zIndex)).toBeGreaterThan(Number(inner.style.zIndex));
      }
    });

    it('UIC-DIALOG-1.3 hides the page from assistive technology while open', async () => {
      const user = userEvent.setup();

      const { container } = await openHarness({ before: <p>Page text</p> });
      expect(container.closest('[aria-hidden="true"], [inert]')).not.toBeNull();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(container.closest('[aria-hidden="true"], [inert]')).toBeNull());
    });

    it('UIC-DIALOG-1.4 publishes tone, size and body layout with defaults', () => {
      const { rerender } = render(
        <Dialog title="Plain" isOpen>
          Body
        </Dialog>,
      );
      expect(overlay()).toHaveAttribute('data-tone', 'neutral');
      expect(overlay()).toHaveAttribute('data-size', 'md');
      expect(overlay()).toHaveAttribute('data-body-layout', 'block');
      for (const size of ['sm', 'md', 'lg', 'xl', 'full'] as const) {
        rerender(
          <Dialog title="Sized" isOpen size={size} tone="danger" bodyLayout="column">
            Body
          </Dialog>,
        );
        expect(overlay()).toHaveAttribute('data-size', size);
        expect(overlay()).toHaveAttribute('data-tone', 'danger');
        expect(overlay()).toHaveAttribute('data-body-layout', 'column');
        expectHooksMatchSpec(document.body, 'DIALOG');
      }
    });
  });

  describe('dismissal', () => {
    it('UIC-DIALOG-2.1 closes on Escape unless keyboard dismissal is disabled', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      await openHarness({ onOpenChange });
      await user.keyboard('{Escape}');
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      render(
        <Dialog title="Sticky" isOpen isEscapeDismissDisabled onOpenChange={onOpenChange}>
          <button type="button">Inside</button>
        </Dialog>,
      );
      await user.keyboard('{Escape}');
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('dialog', { name: 'Sticky' })).toBeInTheDocument();
    });

    it('UIC-DIALOG-2.1 leaves Escape to content that handles it and closes only the topmost modal', async () => {
      const user = userEvent.setup();

      const outerChange = vi.fn();
      function Nested() {
        const [inner, setInner] = useState(false);
        return (
          <Dialog title="Outer" isOpen onOpenChange={outerChange}>
            <input
              aria-label="Search"
              onKeyDown={(event) => {
                if (event.key === 'Escape') event.stopPropagation();
              }}
            />
            <button type="button" onClick={() => setInner(true)}>
              More
            </button>
            <Dialog title="Inner" isOpen={inner} onOpenChange={setInner}>
              <button type="button">Inner field</button>
            </Dialog>
          </Dialog>
        );
      }
      render(<Nested />);
      await user.click(screen.getByRole('button', { name: 'More' }));
      expect(await screen.findByRole('dialog', { name: 'Inner' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog', { name: 'Inner' })).not.toBeInTheDocument();
      expect(outerChange).not.toHaveBeenCalled();
      const search = screen.getByRole('textbox', { name: 'Search' });
      search.focus();
      await user.keyboard('{Escape}');
      expect(outerChange).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog', { name: 'Outer' })).toBeInTheDocument();
    });

    it('UIC-DIALOG-2.2 closes on a complete outside press by default and accepts an explicit opt-out', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      const { unmount } = render(
        <Dialog title="Fixed" isOpen isOutsideDismissDisabled onOpenChange={onOpenChange}>
          Body
        </Dialog>,
      );
      await user.click(htmlElement(overlay()));
      expect(onOpenChange).not.toHaveBeenCalled();
      unmount();

      render(
        <Dialog title="Loose" isOpen onOpenChange={onOpenChange}>
          <p>Body</p>
        </Dialog>,
      );
      const dialog = screen.getByRole('dialog');
      await user.pointer([
        { keys: '[MouseLeft>]', target: dialog },
        { keys: '[/MouseLeft]', target: htmlElement(overlay()) },
      ]);
      expect(onOpenChange).not.toHaveBeenCalled();
      await user.click(htmlElement(overlay()));
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('UIC-DIALOG-2.3 refuses every dismissal while dismissal is disabled', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      render(
        <Dialog
          title="Uploading"
          isOpen
          isOutsideDismissDisabled={false}
          isDismissDisabled
          showCloseButton
          onOpenChange={onOpenChange}
          primaryAction={{ label: 'Finish', onPress: (close) => close() }}
        >
          Body
        </Dialog>,
      );
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
      await user.keyboard('{Escape}');
      await user.click(htmlElement(overlay()));
      expect(onOpenChange).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Finish' }));
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    it('UIC-DIALOG-2.4 lets the caller refuse an Escape or an outside press', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      let keep = true;
      const shouldCloseOnEscape = vi.fn(() => !keep);
      const shouldCloseOnInteractOutside = vi.fn(() => !keep);
      render(
        <>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <Dialog
            title="Draft"
            isOpen
            isOutsideDismissDisabled={false}
            onOpenChange={onOpenChange}
            shouldCloseOnEscape={shouldCloseOnEscape}
            shouldCloseOnInteractOutside={shouldCloseOnInteractOutside}
          >
            <input aria-label="Text" />
          </Dialog>
        </>,
      );
      await user.keyboard('{Escape}');
      expect(shouldCloseOnEscape).toHaveBeenCalledTimes(1);
      await user.click(htmlElement(overlay()));
      expect(shouldCloseOnInteractOutside).toHaveBeenCalledWith(overlay());
      expect(onOpenChange).not.toHaveBeenCalled();
      keep = false;
      screen.getByRole('textbox', { name: 'Text' }).focus();
      await user.keyboard('{Escape}');
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('UIC-DIALOG-2.4 asks nothing while a dismissal is refused anyway', async () => {
      const user = userEvent.setup();

      const shouldCloseOnEscape = vi.fn(() => true);
      render(
        <Dialog
          title="Sticky"
          isOpen
          isEscapeDismissDisabled
          shouldCloseOnEscape={shouldCloseOnEscape}
        >
          <input aria-label="Text" />
        </Dialog>,
      );
      await user.keyboard('{Escape}');
      expect(shouldCloseOnEscape).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog', { name: 'Sticky' })).toBeInTheDocument();
    });
  });

  describe('exit', () => {
    it('UIC-DIALOG-1.5 calls onExitComplete once the dialog has closed, not when removed open', async () => {
      const user = userEvent.setup();

      const onExitComplete = vi.fn();
      await openHarness({ onExitComplete });
      expect(onExitComplete).not.toHaveBeenCalled();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(onExitComplete).toHaveBeenCalledTimes(1);

      const removed = vi.fn();
      const { unmount } = render(<Dialog title="Open" isOpen onExitComplete={removed} />);
      unmount();
      expect(removed).not.toHaveBeenCalled();
    });
  });
  describe('focus', () => {
    it('UIC-DIALOG-3.1 focuses the first body field, else the footer, else the dialog', async () => {
      const first = await openHarness({
        children: (
          <>
            <p>Intro</p>
            <input aria-label="Name" />
          </>
        ),
        primaryAction: { label: 'Save' },
      });
      expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
      first.unmount();

      const second = await openHarness({
        children: <p>Text only</p>,
        primaryAction: { label: 'Save' },
      });
      expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
      second.unmount();

      const third = await openHarness({ children: <p>Nothing to focus</p> });
      expect(third.dialog).toHaveFocus();
    });

    it('UIC-DIALOG-3.1 lets autoFocus and initialFocus choose the target', async () => {
      const first = await openHarness({
        children: (
          <>
            <input aria-label="First" />
            <input aria-label="Second" autoFocus />
          </>
        ),
      });
      expect(screen.getByRole('textbox', { name: 'Second' })).toHaveFocus();
      first.unmount();

      const second = await openHarness({
        children: <input aria-label="Field" />,
        primaryAction: { label: 'Delete', autoFocus: true },
      });
      expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus();
      second.unmount();

      const third = await openHarness({
        children: <input aria-label="Field" />,
        initialFocus: 'dialog',
      });
      expect(third.dialog).toHaveFocus();
    });

    it('UIC-DIALOG-3.2 wraps Tab inside the dialog and pulls outside focus back', async () => {
      const user = userEvent.setup();

      const { trigger } = await openHarness({
        children: (
          <>
            <button type="button">First</button>
            <button type="button">Second</button>
          </>
        ),
        primaryAction: { label: 'Save' },
      });
      const firstButton = screen.getByRole('button', { name: 'First' });
      const save = screen.getByRole('button', { name: 'Save' });
      expect(firstButton).toHaveFocus();
      await user.tab();
      expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus();
      save.focus();
      await user.tab();
      expect(firstButton).toHaveFocus();
      await user.tab({ shift: true });
      expect(save).toHaveFocus();
      act(() => trigger.focus());
      expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    });
    it('UIC-DIALOG-3.3 returns focus to the trigger on close, and into the modal beneath', async () => {
      const user = userEvent.setup();

      const { trigger } = await openHarness({ primaryAction: { label: 'Save' } });
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(trigger).toHaveFocus());
      render(<Nested />);
      const more = screen.getByRole('button', { name: 'More' });
      await user.click(more);
      await screen.findByRole('dialog', { name: 'Inner' });
      await user.keyboard('{Escape}');
      await waitFor(() => expect(more).toHaveFocus());
    });

    it.each([
      ['blocking', {}],
      ['non-modal', { isNonModal: true }],
      ['retained', { keepMounted: true }],
    ] as const)(
      'UIC-DIALOG-3.3 returns focus to the menu button of a %s modal opened from a menu item',
      async (_, presentation) => {
        const user = userEvent.setup();
        function FromMenu() {
          const [isOpen, setOpen] = useState(false);
          return (
            <>
              <DropdownMenu
                label="Actions"
                items={[{ id: 'rename', label: 'Rename' }]}
                onAction={() => setOpen(true)}
              />
              <Dialog
                title="Rename"
                isOpen={isOpen}
                onOpenChange={setOpen}
                cancelAction={{}}
                {...presentation}
              >
                Body
              </Dialog>
            </>
          );
        }
        render(<FromMenu />);
        const trigger = screen.getByRole('button', { name: 'Actions' });
        await user.click(trigger);
        await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
        const dialog = await screen.findByRole('dialog', { name: 'Rename' });
        await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(trigger).toHaveFocus());
      },
    );
  });

  describe('header and body', () => {
    it('UIC-DIALOG-4.1 names the dialog by its heading or aria-label and describes it', async () => {
      const { dialog, unmount } = await openHarness({
        title: 'Rename file',
        description: 'Report.pdf keeps its contents.',
      });
      const heading = screen.getByRole('heading', { level: 2, name: 'Rename file' });
      expect(heading).toHaveClass('ui-dialog__title');
      expect(dialog).toHaveAccessibleName('Rename file');
      expect(dialog).toHaveAccessibleDescription('Report.pdf keeps its contents.');
      unmount();

      render(
        <>
          <p id="caller-description">Described elsewhere</p>
          <Dialog
            title="Visible title"
            aria-label="Spoken name"
            aria-describedby="caller-description"
            role="alertdialog"
            isOpen
          >
            Body
          </Dialog>
        </>,
      );
      const alert = screen.getByRole('alertdialog');
      expect(alert).toHaveAccessibleName('Spoken name');
      expect(alert).toHaveAttribute('aria-describedby', 'caller-description');
    });

    it('UIC-DIALOG-4.2 places header actions after the title and draws an optional close button', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      render(
        <UiProvider messages={{ close: 'Shut' }}>
          <Dialog
            title="Import"
            isOpen
            onOpenChange={onOpenChange}
            showCloseButton
            headerActions={<span>Step 1 of 3</span>}
          >
            Body
          </Dialog>
        </UiProvider>,
      );
      const header = htmlElement(document.querySelector('.ui-dialog__header'));
      expect([...header.children].map((child) => child.className)).toEqual([
        'ui-dialog__heading',
        'ui-dialog__header-actions',
        expect.stringContaining('ui-dialog__close'),
      ]);
      expect(screen.getByText('Step 1 of 3').parentElement).toHaveClass(
        'ui-dialog__header-actions',
      );
      expect(screen.getByRole('dialog')).toHaveAccessibleName('Import');
      expectHooksMatchSpec(document.body, 'DIALOG', { slots: ['header-actions', 'close'] });
      await user.click(screen.getByRole('button', { name: 'Shut' }));
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('UIC-DIALOG-4.3 renders the body and passes close to function children', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      render(
        <Dialog title="Pick" isOpen onOpenChange={onOpenChange}>
          {({ close }) => (
            <button type="button" onClick={close}>
              Use Lemon
            </button>
          )}
        </Dialog>,
      );
      const body = document.querySelector('.ui-dialog__body');
      expect(body).toContainElement(screen.getByRole('button', { name: 'Use Lemon' }));
      await user.click(screen.getByRole('button', { name: 'Use Lemon' }));
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  describe('footer', () => {
    it('UIC-DIALOG-5.1 draws Cancel, secondary and primary in order with their defaults', async () => {
      const { unmount } = render(
        <Dialog
          title="Settings"
          isOpen
          tone="danger"
          footerContent={<span>Unsaved changes</span>}
          secondaryAction={{ label: 'Discard', className: 'caller-discard' }}
          primaryAction={{ label: 'Save', id: 'save-action', 'data-command': 'save' }}
          cancelAction={{
            id: 'cancel-action',
            className: 'caller-cancel',
            'data-command': 'cancel',
          }}
        >
          Body
        </Dialog>,
      );
      const buttons = within(
        htmlElement(document.querySelector('.ui-dialog__actions')),
      ).getAllByRole('button');
      expect(buttons.map((button) => button.textContent)).toEqual(['Cancel', 'Discard', 'Save']);
      const cancel = requireDefined(buttons[0]);
      const discard = requireDefined(buttons[1]);
      const save = requireDefined(buttons[2]);
      expect(cancel).toHaveClass('ui-button', 'ui-dialog__cancel', 'caller-cancel');
      expect(cancel).toHaveAttribute('data-variant', 'secondary');
      expect(cancel).toHaveAttribute('id', 'cancel-action');
      expect(discard).toHaveClass('ui-dialog__secondary', 'caller-discard');
      expect(discard).toHaveAttribute('data-variant', 'secondary');
      expect(save).toHaveClass('ui-dialog__primary');
      expect(save).toHaveAttribute('data-variant', 'destructive');
      expect(save).toHaveAttribute('data-size', 'md');
      expect(save).toHaveAttribute('id', 'save-action');
      expect(save).toHaveAttribute('data-command', 'save');
      expect(screen.getByText('Unsaved changes').parentElement).toHaveClass(
        'ui-dialog__footer-content',
      );
      expectHooksMatchSpec(document.body, 'DIALOG', {
        slots: ['footer', 'footer-content', 'actions', 'cancel', 'secondary', 'primary'],
        callerAttributes: ['data-command'],
      });
      unmount();

      render(
        <UiProvider messages={{ cancel: 'Back' }}>
          <Dialog
            title="Plain"
            isOpen
            secondaryAction={{ label: 'Remove', variant: 'destructive' }}
            primaryAction={{ label: 'Apply' }}
          />
        </UiProvider>,
      );
      expect(screen.getByRole('button', { name: 'Apply' })).toHaveAttribute(
        'data-variant',
        'primary',
      );
      expect(screen.getByRole('button', { name: 'Remove' })).toHaveAttribute(
        'data-variant',
        'destructive',
      );
      expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    });

    it('UIC-DIALOG-5.1 hides, shows alone or replaces the built-in buttons', async () => {
      const user = userEvent.setup();

      const onOpenChange = vi.fn();
      const { rerender } = render(
        <Dialog
          title="Notice"
          isOpen
          onOpenChange={onOpenChange}
          cancelAction={null}
          primaryAction={{ label: 'Got it' }}
        />,
      );
      expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();

      rerender(
        <Dialog
          title="Notice"
          isOpen
          onOpenChange={onOpenChange}
          cancelAction={{ label: 'Close' }}
        />,
      );
      const footer = htmlElement(document.querySelector('.ui-dialog__footer'));
      expect(
        within(footer)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['Close']);
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(onOpenChange).toHaveBeenCalledWith(false);

      rerender(
        <Dialog
          title="Notice"
          isOpen
          primaryAction={{ label: 'Hidden' }}
          actions={<button type="button">Custom</button>}
        />,
      );
      expect(screen.getByRole('button', { name: 'Custom' }).parentElement).toHaveClass(
        'ui-dialog__actions',
      );
      expect(screen.queryByRole('button', { name: 'Hidden' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();

      rerender(<Dialog title="Notice" isOpen />);
      expect(document.querySelector('.ui-dialog__footer')).toBeNull();
    });

    it('UIC-DIALOG-5.2 passes close to the action and keeps it pending until its promise settles', async () => {
      const user = userEvent.setup();

      const task = deferred();
      const onPress = vi.fn((close: () => void) => task.promise.then(close));
      const onOpenChange = vi.fn();
      render(
        <Dialog
          title="Save"
          isOpen
          onOpenChange={onOpenChange}
          secondaryAction={{ label: 'Draft' }}
          primaryAction={{ label: 'Save', pendingLabel: 'Saving', onPress }}
        />,
      );
      const save = screen.getByRole('button', { name: 'Save' });
      await user.click(save);
      await user.click(save);
      act(() => save.click());
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(save).toHaveAttribute('data-pending', 'true');
      expect(within(save).getByRole('progressbar', { name: 'Saving' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Draft' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
      expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-busy');
      await user.click(htmlElement(overlay()));
      expect(onOpenChange).not.toHaveBeenCalled();
      await act(async () => {
        task.resolve();
        await task.promise;
      });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('UIC-DIALOG-5.2 refuses duplicate requests issued in the same turn', async () => {
      const task = deferred();
      const onPress = vi.fn(() => task.promise);
      render(<Dialog title="Save" isOpen primaryAction={{ label: 'Save', onPress }} />);
      const save = screen.getByRole('button', { name: 'Save' });
      const dialog = screen.getByRole('dialog');
      // All three requests land in one turn, before React renders the pending state, which user-event
      // cannot do: it awaits between events.
      act(() => {
        save.click();
        dialog.dispatchEvent(shortcut());
        dialog.dispatchEvent(shortcut());
      });
      expect(onPress).toHaveBeenCalledTimes(1);
      await act(async () => {
        task.resolve();
        await task.promise;
      });
      expect(save).not.toHaveAttribute('data-pending');
    });

    it('UIC-DIALOG-5.2 never runs a disabled action and honours outside pending', async () => {
      const user = userEvent.setup();

      const onPress = vi.fn();
      const { rerender } = render(
        <Dialog title="Save" isOpen primaryAction={{ label: 'Save', onPress, isDisabled: true }} />,
      );
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(onPress).not.toHaveBeenCalled();

      rerender(
        <Dialog
          title="Save"
          isOpen
          primaryAction={{ label: 'Save', onPress, isPending: true, focusableWhenDisabled: true }}
        />,
      );
      const save = screen.getByRole('button', { name: 'Save' });
      expect(save).toHaveAttribute('data-pending', 'true');
      await user.click(save);
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onPress).not.toHaveBeenCalled();
    });

    it('UIC-DIALOG-5.3 announces a failed action and clears it on the next attempt', async () => {
      const user = userEvent.setup();

      let attempts = 0;
      const { rerender } = render(
        <Dialog
          title="Save"
          isOpen
          primaryAction={{
            label: 'Save',
            onPress: async () => {
              attempts += 1;
              if (attempts === 1) throw new Error('Save refused.');
            },
          }}
        />,
      );
      const save = screen.getByRole('button', { name: 'Save' });
      await user.click(save);
      expect(screen.getByRole('alert')).toHaveTextContent('Save refused.');
      expect(save).not.toHaveAttribute('data-pending');
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await user.click(save);
      expect(attempts).toBe(2);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      // oxlint-disable-next-line quality/no-known-value-widening -- the action rejects with a value that is not an Error on purpose
      const offline: unknown = 'offline';
      rerender(
        <UiProvider messages={{ actionFailed: 'Something went wrong.' }}>
          <Dialog
            title="Save"
            isOpen
            primaryAction={{ label: 'Retry', onPress: () => Promise.reject(offline) }}
          />
        </UiProvider>,
      );
      await user.click(screen.getByRole('button', { name: 'Retry' }));
      expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.');
    });

    it('UIC-DIALOG-5.4 keeps a late settlement out of a later opening', async () => {
      const user = userEvent.setup();

      const requests = [deferred(), deferred(), deferred()];
      let attempts = 0;
      const onOpenChange = vi.fn();
      function Reopen() {
        const [open, setOpen] = useState(true);
        return (
          <>
            <button type="button" onClick={() => setOpen((value) => !value)}>
              Toggle
            </button>
            <Dialog
              title="Save"
              isOpen={open}
              onOpenChange={(next) => {
                onOpenChange(next);
                setOpen(next);
              }}
              primaryAction={{
                label: 'Save',
                onPress: (close) => {
                  const request = requireDefined(requests[attempts]);
                  attempts += 1;
                  return request.promise.then(close);
                },
              }}
            />
          </>
        );
      }
      render(<Reopen />);
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      onOpenChange.mockClear();
      await user.click(screen.getByRole('button', { name: 'Toggle' }));
      const save = await screen.findByRole('button', { name: 'Save' });
      expect(save).not.toHaveAttribute('data-pending');
      await user.click(save);
      expect(attempts).toBe(2);
      await act(async () => {
        requireDefined(requests[0]).reject(new Error('Old save refused.'));
        await Promise.resolve();
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(save).toHaveAttribute('data-pending', 'true');
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(attempts).toBe(2);
      expect(onOpenChange).not.toHaveBeenCalled();
      await act(async () => {
        requireDefined(requests[1]).resolve();
        await Promise.resolve();
      });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('UIC-DIALOG-5.4 ends a running action when a hidden Activity takes the dialog down', async () => {
      const user = userEvent.setup();
      const task = deferred();
      const onPress = vi.fn((close: () => void) => task.promise.then(close));
      const dialog = (mode: 'visible' | 'hidden') => (
        <Activity mode={mode}>
          <Dialog title="Save" isOpen primaryAction={{ label: 'Save', onPress }} />
        </Activity>
      );
      const { rerender } = render(dialog('visible'));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-pending', 'true');
      rerender(dialog('hidden'));
      rerender(dialog('visible'));
      await act(async () => {
        task.resolve();
        await task.promise;
      });
      const save = screen.getByRole('button', { name: 'Save' });
      expect(save).not.toHaveAttribute('data-pending');
      await user.click(save);
      expect(onPress).toHaveBeenCalledTimes(2);
    });

    it.each(['closes', 'announces the failure'])(
      'UIC-DIALOG-5.4 keeps a running action through a Suspense fallback and %s',
      async (outcome) => {
        const user = userEvent.setup();
        const task = deferred();
        const onPress = vi.fn((close: () => void) => task.promise.then(close));
        const onOpenChange = vi.fn();
        const { suspend, resume } = renderBesideSuspending(
          <Harness
            title="Save"
            initiallyOpen
            onOpenChange={onOpenChange}
            primaryAction={{ label: 'Save', onPress }}
          />,
        );
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await suspend();
        await resume();
        const save = screen.getByRole('button', { name: 'Save' });
        expect(save).toHaveAttribute('data-pending', 'true');
        await user.click(save);
        expect(onPress).toHaveBeenCalledTimes(1);
        if (outcome === 'closes') {
          await act(async () => task.resolve());
          expect(onOpenChange).toHaveBeenCalledWith(false);
        } else {
          await act(async () => task.reject(new Error('No room left')));
          expect(await screen.findByRole('alert')).toHaveTextContent('No room left');
        }
      },
    );

    it('UIC-DIALOG-5.4 does not let an earlier opening close a later one', async () => {
      const user = userEvent.setup();

      const first = deferred();
      let attempts = 0;
      function Reopen() {
        const [open, setOpen] = useState(true);
        return (
          <>
            <button type="button" onClick={() => setOpen(true)}>
              Reopen
            </button>
            <Dialog
              title="Save"
              isOpen={open}
              onOpenChange={setOpen}
              primaryAction={{
                label: 'Save',
                onPress: (close) => {
                  attempts += 1;
                  return attempts === 1 ? first.promise.then(close) : undefined;
                },
              }}
            />
          </>
        );
      }
      render(<Reopen />);
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: 'Reopen' }));
      await screen.findByRole('dialog');
      await act(async () => {
        first.resolve();
        await first.promise;
      });
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('UIC-DIALOG-5.5 shows one footer message, errors first, re-inserted when its tone changes', () => {
      const { rerender } = render(<Dialog title="Save" isOpen primaryAction={{ label: 'Save' }} />);
      // The live region is there before its text, or a screen reader would skip it.
      const region = screen.getByRole('status');
      expect(region).toBeEmptyDOMElement();
      rerender(
        <Dialog
          title="Save"
          isOpen
          status="Choose a destination."
          primaryAction={{ label: 'Save' }}
        />,
      );
      expect(region).toHaveTextContent('Choose a destination.');
      const status = htmlElement(region.firstElementChild);
      expect(status).toHaveClass('ui-dialog__message');
      expect(status).toHaveAttribute('data-tone', 'neutral');
      rerender(
        <Dialog
          title="Save"
          isOpen
          status="Choose a destination."
          error="Save failed. Try again."
          primaryAction={{ label: 'Save' }}
        />,
      );
      const alert = screen.getByRole('alert');
      expect(status.isConnected).toBe(false);
      expect(alert).toHaveTextContent('Save failed. Try again.');
      expect(alert).toHaveAttribute('data-tone', 'danger');
      expect(region).toBeEmptyDOMElement();
      expectHooksMatchSpec(document.body, 'DIALOG', { slots: ['message'] });
      rerender(
        <Dialog
          title="Save"
          isOpen
          status="Choose a destination."
          primaryAction={{ label: 'Save' }}
        />,
      );
      expect(alert.isConnected).toBe(false);
      expect(region).toHaveTextContent('Choose a destination.');
    });
  });

  it('UIC-DIALOG-4.3 UIC-DIALOG-5.4 retires content callbacks on close, reopen and unmount', async () => {
    const user = userEvent.setup();
    const onPress = vi.fn();
    const onOpenChange = vi.fn();
    const save = vi.fn<(actions: DialogRenderProps) => void>();
    const modal = (isOpen: boolean) => (
      <Dialog
        title="Draft"
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        primaryAction={{ label: 'Save', onPress }}
      >
        {(actions) => (
          <button type="button" onClick={() => save(actions)}>
            Remember
          </button>
        )}
      </Dialog>
    );
    const { rerender, unmount } = render(modal(true));
    await user.click(screen.getByRole('button', { name: 'Remember' }));
    const first = requireDefined(save.mock.calls[0]?.[0]);
    rerender(modal(false));
    act(() => {
      first.close();
      first.runPrimaryAction();
    });
    rerender(modal(true));
    act(() => {
      first.close();
      first.runPrimaryAction();
    });
    await user.click(screen.getByRole('button', { name: 'Remember' }));
    const second = requireDefined(save.mock.calls[1]?.[0]);
    unmount();
    second.close();
    second.runPrimaryAction();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('UIC-DIALOG-4.3 UIC-DIALOG-6.3 uses the latest enabled primary action within an opening', async () => {
    const user = userEvent.setup();
    const previous = vi.fn();
    const current = vi.fn();
    const save = vi.fn<(run: () => void) => void>();
    const modal = (onPress: () => void, isDisabled = false, actions?: ReactNode) => (
      <Dialog
        title="Draft"
        isOpen
        primaryAction={{ label: 'Save', onPress, isDisabled }}
        actions={actions}
      >
        {({ runPrimaryAction }) => (
          <button type="button" onClick={() => save(runPrimaryAction)}>
            Remember
          </button>
        )}
      </Dialog>
    );
    const { rerender } = render(modal(previous));
    await user.click(screen.getByRole('button', { name: 'Remember' }));
    const run = requireDefined(save.mock.calls[0]?.[0]);
    rerender(modal(current, true));
    act(run);
    rerender(modal(current, false, 'Custom footer'));
    act(run);
    expect(current).not.toHaveBeenCalled();
    rerender(modal(current));
    await act(async () => run());
    expect(previous).not.toHaveBeenCalled();
    expect(current).toHaveBeenCalledOnce();
  });

  describe('keyboard primary action', () => {
    it('UIC-DIALOG-6.1 accepts Enter with exactly one of Control or Command', () => {
      const base = { key: 'Enter', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };
      expect(isDialogPrimaryShortcut(base)).toBe(true);
      expect(isDialogPrimaryShortcut({ ...base, ctrlKey: false, metaKey: true })).toBe(true);
      expect(isDialogPrimaryShortcut({ ...base, ctrlKey: false })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, metaKey: true })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, altKey: true })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, shiftKey: true })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, repeat: true })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, isComposing: true })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, keyCode: 229 })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, defaultPrevented: true })).toBe(false);
      expect(isDialogPrimaryShortcut({ ...base, key: 'Escape' })).toBe(false);
    });

    it('UIC-DIALOG-6.1 runs the enabled primary action, not plain Enter or a disabled one', async () => {
      const user = userEvent.setup();

      const onPress = vi.fn();
      const { rerender } = render(
        <Dialog title="Name" isOpen primaryAction={{ label: 'Create', onPress, isDisabled: true }}>
          <input aria-label="Name" />
        </Dialog>,
      );
      expect(screen.getByRole('textbox')).toHaveFocus();
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onPress).not.toHaveBeenCalled();
      rerender(
        <Dialog title="Name" isOpen primaryAction={{ label: 'Create', onPress }}>
          <input aria-label="Name" />
        </Dialog>,
      );
      await user.keyboard('{Enter}');
      expect(onPress).not.toHaveBeenCalled();
      // eslint-disable-next-line testing-library/prefer-user-event -- Modified Enter at the end of IME composition.
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', ctrlKey: true, keyCode: 229 });
      expect(onPress).not.toHaveBeenCalled();
      await user.keyboard('{Control>}{Shift>}{Enter}{/Shift}{/Control}');
      expect(onPress).not.toHaveBeenCalled();
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onPress).toHaveBeenCalledTimes(1);
      await user.keyboard('{Meta>}{Enter}{/Meta}');
      expect(onPress).toHaveBeenCalledTimes(2);
    });

    it('UIC-DIALOG-6.2 hands the keys the dialog does not handle to onKeyDown', async () => {
      const user = userEvent.setup();

      const onPress = vi.fn();
      const onKeyDown = vi.fn<(event: { key: string }) => void>();
      render(
        <Dialog
          title="Name"
          isOpen
          primaryAction={{ label: 'Create', onPress }}
          onKeyDown={onKeyDown}
        >
          <input aria-label="Name" />
        </Dialog>,
      );
      await user.keyboard('{ArrowRight}');
      expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'ArrowRight' }));
      onKeyDown.mockClear();
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(onKeyDown.mock.calls.map(([event]) => event.key)).not.toContain('Enter');
    });

    it('UIC-DIALOG-6.3 runs the primary action from the content once, pending, and shows its failure', async () => {
      const user = userEvent.setup();
      const save = deferred();
      const onPress = vi.fn(() => save.promise);
      const { rerender } = render(
        <Dialog title="Name" isOpen primaryAction={{ label: 'Create', onPress }}>
          {runFromField}
        </Dialog>,
      );
      const action = screen.getByRole('button', { name: 'Create' });
      await user.click(screen.getByRole('textbox', { name: 'Name' }));
      await user.keyboard('{Enter}{Enter}{Control>}{Enter}{/Control}');
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(action).toHaveAttribute('data-pending', 'true');
      await act(async () => save.reject(new Error('Name taken')));
      expect(await screen.findByRole('alert')).toHaveTextContent('Name taken');
      expect(action).not.toHaveAttribute('data-pending');
      rerender(
        <Dialog title="Name" isOpen primaryAction={{ label: 'Create', onPress, isDisabled: true }}>
          {runFromField}
        </Dialog>,
      );
      await user.keyboard('{Enter}');
      rerender(
        <Dialog
          title="Name"
          isOpen
          primaryAction={{ label: 'Create', onPress }}
          actions={<button type="button">Send</button>}
        >
          {runFromField}
        </Dialog>,
      );
      await user.keyboard('{Enter}');
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('UIC-DIALOG-6.1 leaves the shortcut to multiline editors and custom action bars', async () => {
      const user = userEvent.setup();
      const onPress = vi.fn();
      const { rerender } = render(
        <Dialog title="Note" isOpen primaryAction={{ label: 'Post', onPress }}>
          <textarea aria-label="Text" />
          <div contentEditable suppressContentEditableWarning aria-label="Rich" role="textbox">
            Hello
          </div>
          <div role="textbox" aria-multiline="true" tabIndex={0} aria-label="Lines" />
        </Dialog>,
      );
      for (const name of ['Text', 'Rich', 'Lines']) {
        await user.click(screen.getByRole('textbox', { name }));
        await user.keyboard('{Control>}{Enter}{/Control}');
      }
      expect(onPress).not.toHaveBeenCalled();
      rerender(
        <Dialog
          title="Note"
          isOpen
          primaryAction={{ label: 'Post', onPress }}
          actions={<button type="button">Send</button>}
        >
          <input aria-label="Field" />
        </Dialog>,
      );
      await user.click(screen.getByRole('textbox', { name: 'Field' }));
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(onPress).not.toHaveBeenCalled();
    });

    it('UIC-DIALOG-6.1 hears popovers opened from the modal, and a nested modal handles its own keys', async () => {
      const user = userEvent.setup();
      const outer = vi.fn();
      function Nested() {
        const [inner, setInner] = useState(false);
        return (
          <Dialog title="Outer" isOpen primaryAction={{ label: 'Apply', onPress: outer }}>
            <Portal layer="dropdown">
              <button type="button">Lemon</button>
            </Portal>
            <button type="button" onClick={() => setInner(true)}>
              More
            </button>
            <Dialog title="Inner" isOpen={inner} onOpenChange={setInner}>
              <input aria-label="Inner field" />
            </Dialog>
          </Dialog>
        );
      }
      render(<Nested />);
      const lemon = screen.getByRole('button', { name: 'Lemon' });
      await user.click(lemon);
      expect(lemon).toHaveFocus();
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(outer).toHaveBeenCalledTimes(1);
      await user.click(screen.getByRole('button', { name: 'More' }));
      const field = await screen.findByRole('textbox', { name: 'Inner field' });
      await user.click(field);
      await user.keyboard('{Control>}{Enter}{/Control}');
      expect(outer).toHaveBeenCalledTimes(1);
    });
  });

  it('UIC-DIALOG-7.1 appends the caller class, forwards data attributes and puts id on the dialog', () => {
    render(
      <Dialog
        title="Hooks"
        isOpen
        className="caller"
        id="hooks-dialog"
        data-tone="loud"
        data-category="spreadsheet"
      >
        Body
      </Dialog>,
    );
    const root = screen.getByRole('dialog').closest('.caller');
    expect(root).toHaveClass('ui-dialog', 'caller');
    expect(root).toHaveAttribute('data-tone', 'neutral');
    expect(root).toHaveAttribute('data-category', 'spreadsheet');
    expect(screen.getByRole('dialog')).toHaveAttribute('id', 'hooks-dialog');
    expectHooksMatchSpec(document.body, 'DIALOG', { callerAttributes: ['data-category'] });
  });

  it('UIC-DIALOG-4.3 starts headings in its body below its title wherever it opens', async () => {
    render(
      <Section title="Trips" headingLevel={4}>
        <DialogTrigger defaultOpen>
          <Button>Details</Button>
          <Dialog title="Details">
            <SectionHeader title="Stops" />
          </Dialog>
        </DialogTrigger>
      </Section>,
    );
    expect(await screen.findByRole('heading', { name: 'Details' })).toHaveProperty('tagName', 'H2');
    expect(screen.getByRole('heading', { name: 'Stops' })).toHaveProperty('tagName', 'H3');
  });
});
