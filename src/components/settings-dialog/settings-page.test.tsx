import { act, render, screen, within } from '@testing-library/react';
import { type UserEvent, userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { testSections, type TestValues, testValues } from '../../../test/settings-fixtures.js';
import { type SettingRenderProps, type SettingsSection, SettingsView } from './settings-view.js';

function rowOf(setting: string) {
  return htmlElement(document.querySelector(`.ui-property-row[data-setting="${setting}"]`));
}

const press = (user: UserEvent, name: string) => user.click(screen.getByRole('button', { name }));

describe('SettingsPage', () => {
  it('UIC-SETTINGS-DIALOG-1.3 heads the page and lays its settings out as rows and groups', () => {
    render(<SettingsView sections={testSections} values={testValues} />);
    const page = htmlElement(document.querySelector('.ui-settings-view__page'));
    expect(within(page).getByRole('heading', { name: 'Network' })).toHaveClass(
      'ui-settings-view__page-title',
    );
    expect(within(page).getByText('How the device connects.')).toHaveClass(
      'ui-settings-view__page-description',
    );
    expect(rowOf('wifi')).toHaveTextContent('Wireless');
    const radios = within(page).getByRole('group', { name: 'Radios' });
    expect(within(radios).getByText('Nearby accessories.')).toBeInTheDocument();
    expect(rowOf('wifi').compareDocumentPosition(radios)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('UIC-SETTINGS-DIALOG-1.4 draws a custom page with standard rows from renderSetting', () => {
    render(<SettingsView sections={testSections} values={testValues} defaultCurrentKey="about" />);
    const body = htmlElement(document.querySelector('.ui-settings-view__page-body'));
    expect(within(body).getByText('Model and serial number.')).toBeInTheDocument();
    expect(rowOf('name')).toHaveAttribute('data-wide', 'true');
    expect(within(body).getAllByRole('textbox')).toHaveLength(1);
  });

  it('UIC-SETTINGS-DIALOG-3.1 hands values to controls and reports a copy with the new value', async () => {
    const user = userEvent.setup();
    const onValuesChange = vi.fn();
    render(
      <SettingsView sections={testSections} values={testValues} onValuesChange={onValuesChange} />,
    );
    const wireless = screen.getByRole('checkbox', { name: 'Wireless' });
    expect(wireless).toBeChecked();
    await user.click(wireless);
    expect(onValuesChange).toHaveBeenCalledWith({ ...testValues, wifi: false }, 'wifi');
    expect(testValues.wifi).toBe(true);
    const label = htmlElement(rowOf('wifi').querySelector('label'));
    expect(label).toHaveAttribute('for', wireless.id);
  });

  it('UIC-SETTINGS-DIALOG-1.2 starts each page fresh when sections share a page component', async () => {
    const user = userEvent.setup();
    const sections: SettingsSection<TestValues>[] = ['Alpha', 'Beta'].map((label) => ({
      id: label,
      label,
      renderPage: () => <input aria-label="Token" />,
    }));
    render(<SettingsView sections={sections} values={testValues} />);
    await user.type(screen.getByRole('textbox', { name: 'Token' }), 'alpha token');
    await user.click(screen.getByRole('row', { name: 'Beta' }));
    expect(screen.getByRole('heading', { name: 'Beta' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Token' })).toHaveValue('');
  });

  describe('several writes', () => {
    interface Address {
      host: string;
      port: string;
    }

    let writeLate: SettingRenderProps<Address>['setValue'] | undefined;

    const network: SettingsSection<Address>[] = [
      {
        id: 'net',
        label: 'Network',
        settings: [
          {
            id: 'defaults',
            label: 'Defaults',
            render: ({ values, setValue }) => (
              <>
                <output aria-label="Address">{`${values.host}:${values.port}`}</output>
                <button
                  type="button"
                  onClick={() => {
                    setValue('host', 'h1');
                    setValue('port', 'p1');
                  }}
                >
                  Use defaults
                </button>
                <button type="button" onClick={() => setValue('port', 'p2')}>
                  Next port
                </button>
                <button
                  type="button"
                  onClick={() => {
                    writeLate = setValue;
                  }}
                >
                  Check host
                </button>
              </>
            ),
          },
        ],
      },
    ];

    function Network({ accepts = () => true }: { accepts?: (values: Address) => boolean }) {
      const [values, setValues] = useState<Address>({ host: 'h0', port: 'p0' });
      return (
        <SettingsView
          sections={network}
          values={values}
          onValuesChange={(next) => {
            if (accepts(next)) setValues(next);
          }}
        />
      );
    }

    it('UIC-SETTINGS-DIALOG-3.1 keeps every value a control writes in one event', async () => {
      const user = userEvent.setup();
      render(<Network />);
      await press(user, 'Use defaults');
      expect(screen.getByRole('status', { name: 'Address' })).toHaveTextContent('h1:p1');
    });

    it('UIC-SETTINGS-DIALOG-3.1 builds a late write on the values of today', async () => {
      const user = userEvent.setup();
      render(<Network />);
      await press(user, 'Check host');
      await press(user, 'Next port');
      act(() => writeLate?.('host', 'checked'));
      expect(screen.getByRole('status', { name: 'Address' })).toHaveTextContent('checked:p2');
    });

    it('UIC-SETTINGS-DIALOG-3.1 leaves a write the host refused out of the next one', async () => {
      const user = userEvent.setup();
      render(<Network accepts={({ host }) => host === 'h0'} />);
      await press(user, 'Use defaults');
      await press(user, 'Next port');
      expect(screen.getByRole('status', { name: 'Address' })).toHaveTextContent('h0:p2');
    });
  });
});
