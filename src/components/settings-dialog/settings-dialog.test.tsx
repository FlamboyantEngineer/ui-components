import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { testSections, type TestValues, testValues } from '../../../test/settings-fixtures.js';
import { SettingsDialog, type SettingsDialogProps } from './settings-dialog.js';
import { createSettingsError } from './settings-error.js';
import type { SettingsSection } from './settings-view.js';

function Host(props: Partial<SettingsDialogProps<TestValues>>) {
  const [values, setValues] = useState(testValues);
  const [isOpen, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <output aria-label="Wireless value">{String(values.wifi)}</output>
      <SettingsDialog
        isOpen={isOpen}
        onOpenChange={setOpen}
        sections={testSections}
        values={values}
        onValuesChange={setValues}
        onSave={setValues}
        {...props}
      />
    </>
  );
}

function wifiValue() {
  return screen.getByRole('status', { name: 'Wireless value', hidden: true }).textContent;
}

const wireless = () => screen.getByRole('checkbox', { name: 'Wireless' });
const nearby = () => screen.getByRole('checkbox', { name: 'Bluetooth' });

describe('SettingsDialog', () => {
  it('UIC-SETTINGS-DIALOG-4.1 UIC-SETTINGS-DIALOG-5.2 is a titled dialog whose changes apply at once', async () => {
    const user = userEvent.setup();
    render(<Host className="host" data-testid="settings" />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    const root = htmlElement(dialog.closest('.ui-settings-dialog'));
    expect(root).toHaveClass('host');
    expect(root).toHaveAttribute('data-testid', 'settings');
    expect(root).toHaveAttribute('data-apply-mode', 'immediate');
    expect(within(dialog).getByRole('region', { name: 'Settings' })).toHaveClass(
      'ui-settings-view',
    );
    expectHooksMatchSpec(document.body, 'SETTINGS-DIALOG', {
      callerAttributes: ['data-testid', 'data-setting'],
    });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Wireless' }));
    expect(wifiValue()).toBe('false');
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('UIC-SETTINGS-DIALOG-4.1 takes its title from the caller', async () => {
    render(<Host title="Preferences" />);
    expect(await screen.findByRole('dialog', { name: 'Preferences' })).toBeInTheDocument();
  });

  it('UIC-SETTINGS-DIALOG-4.2 keeps a draft until Save hands it to the host', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<Host applyMode="save" onSave={onSave} />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    const root = htmlElement(dialog.closest('.ui-settings-dialog'));
    expect(within(dialog).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    const save = within(dialog).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Wireless' }));
    expect(within(dialog).getByRole('checkbox', { name: 'Wireless' })).not.toBeChecked();
    expect(wifiValue()).toBe('true');
    expect(root).toHaveAttribute('data-dirty', 'true');
    await user.click(save);
    expect(onSave).toHaveBeenCalledWith({ ...testValues, wifi: false });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('UIC-SETTINGS-DIALOG-4.2 asks before Cancel drops changes, and Stay keeps them', async () => {
    const user = userEvent.setup();
    render(<Host applyMode="save" />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Wireless' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Unsaved changes' });
    await user.click(within(ask).getByRole('button', { name: 'Stay' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(within(dialog).getByRole('checkbox', { name: 'Wireless' })).not.toBeChecked();
  });

  it('UIC-SETTINGS-DIALOG-4.2 discards the draft on Escape, and opens again from the values', async () => {
    const user = userEvent.setup();
    render(<Host applyMode="save" />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Wireless' }));
    await user.keyboard('{Escape}');
    const ask = await screen.findByRole('alertdialog', { name: 'Unsaved changes' });
    await user.click(within(ask).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(wifiValue()).toBe('true');
    await user.click(await screen.findByRole('button', { name: 'Open' }));
    const reopened = await screen.findByRole('dialog', { name: 'Settings' });
    expect(within(reopened).getByRole('checkbox', { name: 'Wireless' })).toBeChecked();
  });

  it('UIC-SETTINGS-DIALOG-4.3 shows a refused Save on the section it names and keeps the draft', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn((values: TestValues) => {
      if (!values.wifi)
        throw createSettingsError('motion', 'Reduced motion needs the wireless link.');
    });
    render(<Host applyMode="save" onSave={onSave} />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(wireless());
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Reduced motion needs the wireless link.');
    expect(alert.closest('.ui-settings-view__page-error')).not.toBeNull();
    expect(within(dialog).getByRole('heading', { name: 'Motion' })).toBeVisible();
    await waitFor(() =>
      expect(within(dialog).getByRole('heading', { name: 'Motion' })).toHaveFocus(),
    );
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    expect(wifiValue()).toBe('true');
    expect(dialog.querySelector('.ui-dialog__message')).toBeNull();
    expectHooksMatchSpec(document.body, 'SETTINGS-DIALOG', { callerAttributes: ['data-setting'] });
    // The draft stays: back on its page, the change is still there.
    await user.click(within(dialog).getByRole('row', { name: 'Network' }));
    expect(wireless()).not.toBeChecked();
    // A change clears the refusal, and a Save the host accepts closes the dialog.
    await user.click(nearby());
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(wireless());
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it('UIC-SETTINGS-DIALOG-4.3 shows a refusal for a group on the page the group opens', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => {
      throw createSettingsError('display', 'Refused.');
    });
    render(<Host applyMode="save" onSave={onSave} />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(wireless());
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Refused.');
    await waitFor(() =>
      expect(within(dialog).getByRole('heading', { name: 'Motion' })).toHaveFocus(),
    );
  });

  it('UIC-SETTINGS-DIALOG-4.3 shows a refusal for a section it does not have in the footer', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => Promise.reject(createSettingsError('nowhere', 'Refused.')));
    render(<Host applyMode="save" onSave={onSave} />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(wireless());
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const message = await within(dialog).findByText('Refused.');
    expect(message.closest('.ui-dialog__message')).not.toBeNull();
    expect(wireless()).not.toBeChecked();
  });

  it('UIC-SETTINGS-DIALOG-4.3 opens the page again when the same error refuses the next Save', async () => {
    const user = userEvent.setup();
    const error = createSettingsError('motion', 'Refused.');
    const onSave = () => {
      throw error;
    };
    render(<Host applyMode="save" onSave={onSave} />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(wireless());
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const first = await within(dialog).findByRole('alert');
    await user.click(within(dialog).getByRole('row', { name: 'Network' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const second = await within(dialog).findByRole('alert');
    expect(second).toHaveTextContent('Refused.');
    expect(second).not.toBe(first);
    expect(within(dialog).getByRole('heading', { name: 'Motion' })).toBeVisible();
  });

  it('UIC-SETTINGS-DIALOG-4.2 closes a clean dialog at once and stays open when Save fails', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(() => Promise.reject(new Error('Disk full')));
    const { unmount } = render(<Host applyMode="save" onSave={onSave} />);
    let dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Wireless' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Disk full')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBe(dialog);
    unmount();

    render(<Host applyMode="save" />);
    dialog = await screen.findByRole('dialog', { name: 'Settings' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('UIC-SETTINGS-DIALOG-3.1 UIC-SETTINGS-DIALOG-4.2 saves every value a control wrote at once', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const sections: SettingsSection<TestValues>[] = [
      {
        id: 'presets',
        label: 'Presets',
        settings: [
          {
            id: 'quiet',
            label: 'Quiet',
            render: ({ setValue }) => (
              <button
                type="button"
                onClick={() => {
                  setValue('wifi', false);
                  setValue('motion', true);
                }}
              >
                Use quiet preset
              </button>
            ),
          },
        ],
      },
    ];
    render(<Host applyMode="save" sections={sections} onSave={onSave} />);
    await user.click(await screen.findByRole('button', { name: 'Use quiet preset' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({ ...testValues, wifi: false, motion: true });
  });

  describe('while a save is pending', () => {
    it('UIC-SETTINGS-DIALOG-4.2 stays open with what the reader changed since', async () => {
      const user = userEvent.setup();
      const saves = [deferred(), deferred()];
      const onSave = vi.fn(() => saves[onSave.mock.calls.length - 1]?.promise);
      render(<Host applyMode="save" onSave={onSave} />);
      await user.click(await screen.findByRole('checkbox', { name: 'Wireless' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(nearby());
      await act(async () => saves[0]?.resolve());
      expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
      expect(nearby()).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(onSave).toHaveBeenLastCalledWith({ ...testValues, wifi: false, bluetooth: true });
      await act(async () => saves[1]?.resolve());
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('UIC-SETTINGS-DIALOG-4.2 closes when the reader put a later change back', async () => {
      const user = userEvent.setup();
      const save = deferred();
      render(<Host applyMode="save" onSave={() => save.promise} />);
      await user.click(await screen.findByRole('checkbox', { name: 'Wireless' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(nearby());
      await user.click(nearby());
      await act(async () => save.resolve());
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('UIC-SETTINGS-DIALOG-4.2 leaves a later opening alone once discarded', async () => {
      const user = userEvent.setup();
      const save = deferred();
      render(<Host applyMode="save" onSave={() => save.promise} />);
      await user.click(await screen.findByRole('checkbox', { name: 'Wireless' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.keyboard('{Escape}');
      await user.click(await screen.findByRole('button', { name: 'Discard' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await user.click(screen.getByRole('button', { name: 'Open' }));
      await user.click(await screen.findByRole('checkbox', { name: 'Wireless' }));
      await act(async () => save.resolve());
      expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
      expect(wireless()).not.toBeChecked();
    });

    it('UIC-SETTINGS-DIALOG-4.2 UIC-SETTINGS-DIALOG-4.3 drops a refusal of an opening that was discarded', async () => {
      const user = userEvent.setup();
      const save = deferred();
      render(<Host applyMode="save" onSave={() => save.promise} />);
      await user.click(await screen.findByRole('checkbox', { name: 'Wireless' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.keyboard('{Escape}');
      await user.click(await screen.findByRole('button', { name: 'Discard' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      await user.click(screen.getByRole('button', { name: 'Open' }));
      await screen.findByRole('dialog', { name: 'Settings' });
      await act(async () => save.reject(createSettingsError('motion', 'Refused late.')));
      expect(screen.getByRole('heading', { name: 'Network' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('UIC-SETTINGS-DIALOG-4.2 drops the draft and its question when the host closes the dialog', async () => {
    const user = userEvent.setup();
    const props = { applyMode: 'save', onOpenChange: vi.fn() } as const;
    const { rerender } = render(<Host {...props} isOpen />);
    await user.click(await screen.findByRole('checkbox', { name: 'Wireless' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await screen.findByRole('alertdialog', { name: 'Unsaved changes' });
    rerender(<Host {...props} isOpen={false} />);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    rerender(<Host {...props} isOpen />);
    const dialog = await screen.findByRole('dialog', { name: 'Settings' });
    expect(within(dialog).getByRole('checkbox', { name: 'Wireless' })).toBeChecked();
    expect(dialog.closest('.ui-settings-dialog')).not.toHaveAttribute('data-dirty');
  });
});
