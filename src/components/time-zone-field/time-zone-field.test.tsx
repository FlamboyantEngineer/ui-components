import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { stubOffscreenCanvas } from '../../../test/canvas.js';
import { UiProvider } from '../../core/provider.js';
import { TimeZoneField } from './time-zone-field.js';
import {
  type DateFormatMaker,
  describeZones,
  describeZonesInSlices,
  isTimeZone,
  listPlatformZones,
  readOffset,
  sortZones,
} from './time-zones.js';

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
    const summer = sortZones(describeZones(zones, { locale: 'en-US', at: july }));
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
    const winter = describeZones(zones, { locale: 'en-US', at: january });
    expect(winter.find((entry) => entry.id === 'America/New_York')?.offset).toBe(-300);
    expect(winter.find((entry) => entry.id === 'Australia/Lord_Howe')?.offset).toBe(660);
  });

  it('UIC-TIME-ZONE-FIELD-1.3 leaves out unreadable zones and offsets without a reference', () => {
    const entries = describeZones(['Mars/Base', 'Asia/Kolkata', 'Asia/Kolkata'], {
      locale: 'en-US',
      at: null,
    });
    expect(entries).toEqual([
      { id: 'Asia/Kolkata', offset: null, offsetText: '', name: 'India Standard Time' },
    ]);
  });
});

describe('the zone search', () => {
  const renamed = ['Asia/Calcutta', 'Europe/Kiev', 'Asia/Saigon', 'America/New_York'];

  it.each([
    ['kolkata', 'Asia/Calcutta'],
    ['Kyiv', 'Europe/Kiev'],
    ['ho chi minh', 'Asia/Saigon'],
    ['Asia/Ho_Chi_Minh', 'Asia/Saigon'],
    ['America/New_York', 'America/New York'],
  ])('UIC-TIME-ZONE-FIELD-1.2 finds a zone by %s', async (text, label) => {
    const user = userEvent.setup();
    render(<TimeZoneField label="Zone" zones={renamed} referenceDate={july} />);
    await user.click(trigger());
    await user.keyboard(text);
    expect(optionLabels()).toEqual([label]);
  });

  it.each([
    ['en-US', 'GMT+5:45', 'Asia/Kathmandu'],
    ['fi-FI', '+5:45', 'Asia/Kathmandu'],
    ['fr-FR', '-02:30', 'America/St Johns'],
    ['sv-SE', 'UTC-2:30', 'America/St Johns'],
  ])('UIC-TIME-ZONE-FIELD-1.2 finds an offset in %s by %s', async (locale, text, label) => {
    const user = userEvent.setup();
    render(
      <UiProvider locale={locale}>
        <TimeZoneField
          label="Zone"
          zones={['Asia/Kathmandu', 'America/St_Johns', 'UTC']}
          referenceDate={july}
        />
      </UiProvider>,
    );
    await user.click(trigger());
    await user.keyboard(text);
    expect(optionLabels()).toEqual([label]);
  });
});

describe('historical offsets', () => {
  it('UIC-TIME-ZONE-FIELD-1.2 orders zones whose offsets differ by seconds', () => {
    const entries = describeZones(['Africa/Blantyre', 'Africa/Khartoum'], {
      locale: 'en-US',
      at: new Date('1900-01-01T00:00:00Z'),
    });
    expect(sortZones(entries).map(({ id }) => id)).toEqual(['Africa/Khartoum', 'Africa/Blantyre']);
    expect(entries[0]?.offset).toBeCloseTo(130 + 18 / 60);
    expect(entries[1]?.offset).toBeCloseTo(130 + 8 / 60);
  });
});

/** Counts the date formats a describing makes, which are the platform's own. */
function countingMaker() {
  const made = { count: 0 };
  const make: DateFormatMaker = (locale, options) => {
    made.count += 1;
    return new Intl.DateTimeFormat(locale, options);
  };
  return { made, make };
}

describe('describeZones keeps strings, not formats', () => {
  it('UIC-TIME-ZONE-FIELD-1.2 makes two formats a zone once per locale and instant, and keeps none', () => {
    const { made, make } = countingMaker();
    const at = new Date('2026-03-02T09:15:00Z');
    const first = describeZones(zones, { locale: 'de', at, make });
    expect(made.count).toBe(zones.length * 2);
    // The strings are kept: the same locale and instant make no format.
    expect(describeZones(zones, { locale: 'de', at, make })).toEqual(first);
    expect(made.count).toBe(zones.length * 2);
    // Two other instants push the first out; describing it again makes its formats again, so
    // no format was kept between the calls.
    describeZones(zones, { locale: 'de', at: july, make });
    describeZones(zones, { locale: 'de', at: january, make });
    made.count = 0;
    expect(describeZones(zones, { locale: 'de', at, make })).toEqual(first);
    expect(made.count).toBe(zones.length * 2);
  });

  it('UIC-TIME-ZONE-FIELD-1.2 describes a long list a slice at a time, yielding between slices', async () => {
    vi.useFakeTimers();

    const { made, make } = countingMaker();
    const many = listPlatformZones().slice(0, 120);
    const at = new Date('2026-05-05T05:00:00Z');
    const done = describeZonesInSlices(many, {
      locale: 'fr',
      at,
      signal: new AbortController().signal,
      make,
    });
    // The first slice runs at once; the rest wait for the page between slices.
    expect(made.count).toBe(50 * 2);
    await vi.runAllTimersAsync();
    await done;
    expect(made.count).toBe(120 * 2);
    // The list built afterwards makes no format.
    describeZones(many, { locale: 'fr', at, make });
    expect(made.count).toBe(120 * 2);
  });
});

describe('TimeZoneField', () => {
  it('UIC-TIME-ZONE-FIELD-1.2 shows a committed zone by its readable identifier before the list opens', () => {
    const { unmount } = render(<TimeZoneField label="Zone" committedValue="America/New_York" />);
    expect(trigger()).toHaveTextContent('America/New York');
    unmount();
    render(<TimeZoneField label="Zone" value="Asia/Kolkata" committedValue="America/New_York" />);
    expect(trigger()).toHaveTextContent('Asia/Kolkata');
  });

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
        referenceDate={new Date(Number.NaN)}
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

  it('UIC-TIME-ZONE-FIELD-1.3 keeps the zone the reader picked once the host narrows the zones', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const show = (ids: string[]) => (
      <TimeZoneField
        label="Zone"
        zones={ids}
        defaultValue="UTC"
        referenceDate={july}
        onChange={onChange}
      />
    );
    const { rerender } = render(show(['UTC', 'America/New_York']));
    await user.click(trigger());
    await user.click(screen.getByRole('option', { name: /New York/ }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('America/New_York');
    rerender(show(['UTC']));
    await user.click(trigger());
    expect(screen.getByRole('option', { name: /New York/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('UIC-TIME-ZONE-FIELD-1.3 offers the committed zone an uncontrolled field starts from', async () => {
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

  it('UIC-TIME-ZONE-FIELD-1.3 leaves the default out of the list of a controlled empty field', async () => {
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

  it('UIC-TIME-ZONE-FIELD-1.2 describes the listed zones once while the chosen zone changes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <TimeZoneField label="Zone" zones={zones} referenceDate={july} value="UTC" />,
    );
    await user.click(trigger());
    // Each described zone formats its name and its offset once.
    const formatted = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
    try {
      rerender(
        <TimeZoneField label="Zone" zones={zones} referenceDate={july} value="Asia/Kolkata" />,
      );
      expect(formatted).not.toHaveBeenCalled();
      // A chosen zone outside the list is described alone.
      rerender(
        <TimeZoneField label="Zone" zones={zones} referenceDate={july} value="Europe/Paris" />,
      );
      expect(formatted).toHaveBeenCalledTimes(2);
    } finally {
      formatted.mockRestore();
    }
  });

  it('UIC-TIME-ZONE-FIELD-1.2 UIC-TIME-ZONE-FIELD-1.3 makes no date format while it stays closed', () => {
    const formats = vi.spyOn(Intl, 'DateTimeFormat');
    try {
      const { rerender } = render(
        <TimeZoneField label="Zone" referenceDate={july} value="Asia/Kolkata" />,
      );
      rerender(<TimeZoneField label="Zone" referenceDate={july} value="Asia/Kathmandu" />);
      rerender(<TimeZoneField label="Zone" referenceDate={july} value="Asia/Kathmandu" />);
      expect(trigger()).toHaveTextContent('Asia/Kathmandu');
      expect(formats).not.toHaveBeenCalled();
    } finally {
      formats.mockRestore();
    }
  });

  it('UIC-TIME-ZONE-FIELD-1.2 builds the list when the pointer or focus reaches the trigger', async () => {
    const user = userEvent.setup();
    // Instants no other test describes, so no kept strings stand in for formatting.
    const may = new Date('2026-05-05T05:05:00Z');
    const november = new Date('2026-11-05T05:05:00Z');
    const formatted = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
    try {
      render(
        <>
          <TimeZoneField label="Zone" zones={zones} referenceDate={may} value="UTC" />
          <TimeZoneField label="Other zone" zones={zones} referenceDate={november} value="UTC" />
        </>,
      );
      expect(formatted).not.toHaveBeenCalled();
      await user.hover(trigger());
      // Each of the five zones formats its name and offset; the list stays closed.
      await waitFor(() => expect(formatted).toHaveBeenCalledTimes(10));
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      await user.tab();
      await user.tab();
      expect(screen.getByRole('button', { name: /Other zone$/ })).toHaveFocus();
      await waitFor(() => expect(formatted).toHaveBeenCalledTimes(20));
    } finally {
      formatted.mockRestore();
    }
  });
});

describe('time zone checks', () => {
  it('UIC-TIME-ZONE-FIELD-1.3 tries an identifier outside the platform list once', () => {
    const formats = vi.spyOn(Intl, 'DateTimeFormat');
    try {
      expect(isTimeZone('Asia/Kolkata')).toBe(true);
      expect(formats).not.toHaveBeenCalled();
      expect(isTimeZone('Mars/Olympus')).toBe(false);
      expect(isTimeZone('Mars/Olympus')).toBe(false);
      expect(isTimeZone('US/Mountain')).toBe(true);
      expect(isTimeZone('US/Mountain')).toBe(true);
      expect(formats).toHaveBeenCalledTimes(2);
    } finally {
      formats.mockRestore();
    }
  });

  it('UIC-TIME-ZONE-FIELD-1.2 reads offset signs as plus, hyphen or minus sign only', () => {
    expect(readOffset('GMT+05:30')).toBe(330);
    expect(readOffset('GMT-04:00')).toBe(-240);
    expect(readOffset('UTC\u221203:30')).toBe(-210);
    expect(readOffset('GMT')).toBe(0);
    // A comma lies between the two signs; it is no sign.
    expect(readOffset('GMT,05:00')).toBe(0);
    // Digits of another numbering system are not read here.
    expect(readOffset('GMT+\u0660\u0665:\u0663\u0660')).toBeNull();
  });

  it('UIC-TIME-ZONE-FIELD-1.2 reads offsets in locales that write minus signs or other digits', () => {
    for (const locale of ['fr', 'ar-EG', 'fa', 'bn', 'da', 'fi', 'id', 'si', 'sl', 'eu']) {
      const entries = sortZones(describeZones(zones, { locale, at: january }));
      expect(entries.map(({ id, offset }) => [id, offset])).toEqual([
        ['America/New_York', -300],
        ['UTC', 0],
        ['Asia/Kolkata', 330],
        ['Asia/Kathmandu', 345],
        ['Australia/Lord_Howe', 660],
      ]);
    }
  });
});

it('UIC-TIME-ZONE-FIELD-1.2 keeps its shown zone listed when the host gives another default', () => {
  const { rerender } = render(<TimeZoneField label="Zone" defaultValue="Europe/Oslo" />);
  rerender(<TimeZoneField label="Zone" defaultValue="UTC" />);
  expect(trigger()).toHaveTextContent('Europe/Oslo');
  expect(trigger()).not.toHaveAttribute('data-missing');
});

it('UIC-TIME-ZONE-FIELD-1.2 keeps the width of its trigger as the full list arrives', async () => {
  const measureText = vi.fn((text: string) => ({ width: text.length * 7 }));
  stubOffscreenCanvas({ measureText, font: '' });
  const user = userEvent.setup();
  render(<TimeZoneField label="Zone" zones={zones} defaultValue="UTC" />);
  // The open list hides the trigger from assistive technology, so its field is found before.
  const field = trigger().closest<HTMLElement>('.ui-select-field__select');
  const readWidth = () => field?.style.getPropertyValue('--ui-select-field-label-width');
  const width = `${'Australia/Lord Howe'.length * 7}px`;
  expect(readWidth()).toBe(width);
  await user.click(trigger());
  expect(screen.getAllByRole('option')).toHaveLength(zones.length);
  expect(readWidth()).toBe(width);
});
