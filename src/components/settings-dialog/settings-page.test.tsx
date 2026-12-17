import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { testSections, testValues } from '../../../test/settings-fixtures.js';
import { SettingsView } from './settings-view.js';

function rowOf(setting: string) {
  return htmlElement(document.querySelector(`.ui-property-row[data-setting="${setting}"]`));
}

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
});
