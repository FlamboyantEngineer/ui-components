import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { testSections, type TestValues, testValues } from '../../../test/settings-fixtures.js';
import { SettingsDialog, type SettingsDialogProps } from './settings-dialog.js';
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
});
