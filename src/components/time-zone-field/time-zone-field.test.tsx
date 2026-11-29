import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { TimeZoneField } from './time-zone-field.js';
import { describeZones, sortZones } from './time-zones.js';

const zones = ['Asia/Kathmandu', 'America/New_York', 'UTC', 'Asia/Kolkata', 'Australia/Lord_Howe'];
const july = new Date('2026-07-01T12:00:00Z');
const january = new Date('2026-01-15T12:00:00Z');

const trigger = () => screen.getByRole('button', { name: /Zone$/ });
const optionLabels = () =>
  screen
    .getAllByRole('option')
    .map((option) => option.querySelector('.ui-select-field__option-label')?.textContent);

describe('describeZones', () => {
  it('UIC-TIME-ZONE-FIELD-1.2 reads offsets at the reference instant, half and quarter hours included', () => {
    const summer = sortZones(describeZones(zones, 'en-US', july));
    expect(summer.map(({ id, offset }) => [id, offset])).toEqual([
      ['America/New_York', -240],
      ['UTC', 0],
      ['Asia/Kolkata', 330],
      ['Asia/Kathmandu', 345],
      ['Australia/Lord_Howe', 630],
    ]);
    expect(
      summer.map((entry) => entry.offsetText).filter((text) => text !== summer[1]?.offsetText),
    ).toEqual(['GMT-04:00', 'GMT+05:30', 'GMT+05:45', 'GMT+10:30']);
    const winter = describeZones(zones, 'en-US', january);
    expect(winter.find((entry) => entry.id === 'America/New_York')?.offset).toBe(-300);
    expect(winter.find((entry) => entry.id === 'Australia/Lord_Howe')?.offset).toBe(660);
  });

  it('UIC-TIME-ZONE-FIELD-1.2 orders historical offsets that differ by seconds', () => {
    const entries = describeZones(
      ['Africa/Blantyre', 'Africa/Khartoum'],
      'en-US',
      new Date('1900-01-01T00:00:00Z'),
    );
    expect(sortZones(entries).map(({ id }) => id)).toEqual(['Africa/Khartoum', 'Africa/Blantyre']);
    expect(entries[0]?.offset).toBeCloseTo(130 + 18 / 60);
    expect(entries[1]?.offset).toBeCloseTo(130 + 8 / 60);
  });

  it('UIC-TIME-ZONE-FIELD-1.2 keeps the sortable offset when the displayed locale uses other digits', () => {
    const id = 'Asia/Kathmandu';
    const locale = 'ar-EG';
    const displayed = new Intl.DateTimeFormat(locale, { timeZone: id, timeZoneName: 'longOffset' });
    expect(describeZones([id], locale, january)[0]).toMatchObject({
      id,
      offset: 345,
      offsetText: displayed.formatToParts(january).find((part) => part.type === 'timeZoneName')
        ?.value,
    });
  });

  it('UIC-TIME-ZONE-FIELD-1.3 leaves out unreadable zones and offsets without a reference', () => {
    const entries = describeZones(['Mars/Base', 'Asia/Kolkata', 'Asia/Kolkata'], 'en-US', null);
    expect(entries).toEqual([
      { id: 'Asia/Kolkata', offset: null, offsetText: '', name: 'India Standard Time' },
    ]);
  });
});

describe('TimeZoneField', () => {
  it('UIC-TIME-ZONE-FIELD-1.1 UIC-TIME-ZONE-FIELD-1.2 lists zones by offset and finds them by id, name or offset', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <form aria-label="Settings">
        <TimeZoneField
          label="Zone"
          name="zone"
          zones={zones}
          referenceDate={july}
          defaultValue="UTC"
          onChange={onChange}
        />
      </form>,
    );
    expect(trigger().closest('.ui-time-zone-field')).toHaveClass('ui-select-field');
    await user.click(trigger());
    expect(optionLabels()).toEqual([
      'America/New York',
      'UTC',
      'Asia/Kolkata',
      'Asia/Kathmandu',
      'Australia/Lord Howe',
    ]);
    expect(screen.getByRole('option', { name: /Kolkata/ })).toHaveTextContent(
      'GMT+05:30 · India Standard Time',
    );
    await user.keyboard('india');
    expect(optionLabels()).toEqual(['Asia/Kolkata']);
    await user.clear(screen.getByRole('searchbox'));
    await user.keyboard('+05:45');
    await user.click(screen.getByRole('option', { name: /Kathmandu/ }));
    expect(onChange).toHaveBeenLastCalledWith('Asia/Kathmandu');
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Settings' });
    expect(new FormData(form).get('zone')).toBe('Asia/Kathmandu');
  });

  it('UIC-TIME-ZONE-FIELD-1.2 shows zone names without offsets for an invalid reference date', async () => {
    const user = userEvent.setup();
    render(
      <TimeZoneField
        label="Zone"
        zones={zones}
        referenceDate={new Date(NaN)}
        value="Asia/Kolkata"
      />,
    );
    await user.click(trigger());
    const option = screen.getByRole('option', { name: /Kolkata/ });
    expect(option).toHaveTextContent('India Standard Time');
    expect(option).not.toHaveTextContent('GMT+05:30');
  });

  it('UIC-TIME-ZONE-FIELD-1.3 keeps a chosen alias outside the zones and flags an unknown one', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <TimeZoneField
        label="Zone"
        zones={['UTC']}
        referenceDate={january}
        value="US/Eastern"
        validationMode="immediate"
      />,
    );
    expect(trigger()).toHaveTextContent('US/Eastern');
    await user.click(trigger());
    expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(2);
    await user.keyboard('{Escape}');
    rerender(
      <TimeZoneField label="Zone" zones={['UTC']} value="Mars/Base" validationMode="immediate" />,
    );
    expect(screen.getByText('Not a known time zone')).toBeInTheDocument();
  });

  it('UIC-TIME-ZONE-FIELD-1.3 offers the actual uncontrolled selection after the list changes', async () => {
    const user = userEvent.setup();
    const show = (ids: string[]) => (
      <TimeZoneField label="Zone" zones={ids} defaultValue="UTC" referenceDate={july} />
    );
    const { rerender } = render(show(['UTC', 'America/New_York']));
    await user.click(trigger());
    await user.click(screen.getByRole('option', { name: /New York/ }));
    rerender(show(['UTC']));
    await user.click(trigger());
    expect(screen.getByRole('option', { name: /New York/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('UIC-TIME-ZONE-FIELD-1.3 reports an unknown nonempty identifier on a required field', () => {
    render(<TimeZoneField label="Zone" value=" " isRequired />);
    expect(screen.getByText('Not a known time zone')).toBeInTheDocument();
  });

  it('UIC-TIME-ZONE-FIELD-1.3 keeps an explicit empty selection separate from the default', async () => {
    const user = userEvent.setup();
    render(
      <TimeZoneField
        label="Zone"
        zones={['UTC']}
        defaultValue="US/Eastern"
        value={null}
        referenceDate={july}
      />,
    );
    await user.click(trigger());
    expect(optionLabels()).toEqual(['UTC']);
  });

  it('UIC-TIME-ZONE-FIELD-1.3 describes the committed initial selection outside the offered zones', async () => {
    const user = userEvent.setup();
    render(
      <TimeZoneField
        label="Zone"
        zones={['UTC']}
        defaultValue="UTC"
        committedValue="America/New_York"
        referenceDate={july}
      />,
    );
    expect(trigger()).toHaveTextContent('America/New York');
    await user.click(trigger());
    expect(screen.getByRole('option', { name: /New York/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('UIC-TIME-ZONE-FIELD-1.2 resolves an explicit instant on either side of an off-quarter-hour transition', () => {
    const ids = ['Africa/Monrovia'];
    const show = (instant: Date) => (
      <TimeZoneField label="Zone" zones={ids} referenceDate={instant} defaultOpen />
    );
    const { rerender } = render(show(new Date('1972-01-07T00:44:29.999Z')));
    const option = () => screen.getByRole('option', { name: /Monrovia/ });
    expect(option()).toHaveTextContent('GMT-00:44:30');
    const transition = new Date('1972-01-07T00:44:30.000Z');
    rerender(show(transition));
    expect(option()).not.toHaveTextContent('GMT-00:44:30');
    expect(option()).toHaveTextContent(/GMT(?:\+00:00)? · /);
    const formats = vi.spyOn(Intl, 'DateTimeFormat');
    try {
      rerender(show(new Date(transition.getTime())));
      expect(formats.mock.calls.filter(([, options]) => options?.timeZoneName)).toHaveLength(0);
    } finally {
      formats.mockRestore();
    }
  });

  it('UIC-TIME-ZONE-FIELD-1.2 reuses the provider clock offset until the next quarter hour', () => {
    const ids = ['Africa/Monrovia'];
    const show = (instant: string) => (
      <UiProvider getNow={() => new Date(instant)}>
        <TimeZoneField label="Zone" zones={ids} defaultOpen />
      </UiProvider>
    );
    const { rerender } = render(show('1972-01-07T00:44:29.999Z'));
    const option = () => screen.getByRole('option', { name: /Monrovia/ });
    expect(option()).toHaveTextContent('GMT-00:44:30');
    const formats = vi.spyOn(Intl, 'DateTimeFormat');
    try {
      rerender(show('1972-01-07T00:44:30.000Z'));
      expect(option()).toHaveTextContent('GMT-00:44:30');
      expect(formats.mock.calls.filter(([, options]) => options?.timeZoneName)).toHaveLength(0);
      rerender(show('1972-01-07T00:45:00.000Z'));
      expect(option()).not.toHaveTextContent('GMT-00:44:30');
      expect(option()).toHaveTextContent(/GMT(?:\+00:00)? · /);
    } finally {
      formats.mockRestore();
    }
  });

  it('UIC-TIME-ZONE-FIELD-1.2 describes the listed zones once while the chosen zone changes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <TimeZoneField label="Zone" zones={zones} referenceDate={july} value="UTC" />,
    );
    await user.click(trigger());
    const formats = vi.spyOn(Intl, 'DateTimeFormat');
    // Formats that describe a zone; checking that a value is a zone makes a plain one.
    const described = () =>
      formats.mock.calls.filter(([, options]) => options?.timeZoneName !== undefined).length;
    try {
      rerender(
        <TimeZoneField label="Zone" zones={zones} referenceDate={july} value="Asia/Kolkata" />,
      );
      expect(described()).toBe(0);
      // A chosen zone outside the list is described alone.
      rerender(
        <TimeZoneField label="Zone" zones={zones} referenceDate={july} value="Europe/Paris" />,
      );
      expect(described()).toBe(2);
    } finally {
      formats.mockRestore();
    }
  });
});
