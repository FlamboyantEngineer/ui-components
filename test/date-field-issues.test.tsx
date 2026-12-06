import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ColorField } from '../src/components/color-field/color-field.js';
import { DateTimeField } from '../src/components/date-time-field/date-time-field.js';
import type { FieldIssue, FieldValidation } from '../src/components/field/field.js';
import { MultiDateField } from '../src/components/multi-date-field/multi-date-field.js';
import { PeriodField } from '../src/components/period-field/period-field.js';
import { RelativeDateField } from '../src/components/relative-date-field/relative-date-field.js';
import { UiProvider } from '../src/core/provider.js';

/** Words each issue by its validity, so the message shows which validity the field gave. */
const byValidity = (_validation: FieldValidation, issues: readonly FieldIssue[]) =>
  issues.map((issue) => issue.validity ?? 'none').join(' ');

function expectValidity(element: ReactElement, validity: string) {
  const { unmount } = render(
    <UiProvider locale="en-US" timeZone="UTC" getNow={() => new Date('2026-04-20T12:00:00Z')}>
      {element}
    </UiProvider>,
  );
  expect(screen.getByText(validity)).toBeInTheDocument();
  unmount();
}

describe('date and color field issues', () => {
  it('UIC-FIELD-3.6 UIC-DATE-TIME-FIELD-3.1 gives each date issue a validity', () => {
    const shared = { label: 'Due', renderMessage: byValidity };
    expectValidity(<DateTimeField {...shared} defaultValue="2026-02-30" />, 'badInput');
    expectValidity(
      <DateTimeField {...shared} defaultValue="2026-04-01" minValue="2026-04-10" />,
      'rangeUnderflow',
    );
    expectValidity(
      <DateTimeField {...shared} defaultValue="2026-04-30" maxValue="2026-04-10" />,
      'rangeOverflow',
    );
    expectValidity(
      <DateTimeField
        {...shared}
        defaultValue="2026-04-18"
        isDateUnavailable={(date) => date === '2026-04-18'}
      />,
      'customError',
    );
  });

  it('UIC-FIELD-3.6 UIC-RELATIVE-DATE-FIELD-1.4 gives each relative date issue a validity', () => {
    const shared = { label: 'Due', renderMessage: byValidity };
    expectValidity(<RelativeDateField {...shared} defaultValue="soon" />, 'badInput');
    expectValidity(
      <RelativeDateField {...shared} defaultValue="2026-04-01" minValue="2026-04-10" />,
      'rangeUnderflow',
    );
    expectValidity(
      <RelativeDateField {...shared} defaultValue="2026-04-30" maxValue="2026-04-10" />,
      'rangeOverflow',
    );
  });

  it('UIC-FIELD-3.6 UIC-MULTI-DATE-FIELD-1.3 gives each multiple date issue a validity', () => {
    const shared = { label: 'Days', renderMessage: byValidity };
    expectValidity(<MultiDateField {...shared} defaultValue={['2026-02-30']} />, 'badInput');
    expectValidity(
      <MultiDateField {...shared} defaultValue={['2026-04-01']} minValue="2026-04-10" />,
      'rangeUnderflow',
    );
    expectValidity(
      <MultiDateField {...shared} defaultValue={['2026-04-30']} maxValue="2026-04-10" />,
      'rangeOverflow',
    );
    expectValidity(
      <MultiDateField
        {...shared}
        defaultValue={['2026-04-18']}
        isDateUnavailable={(date) => date === '2026-04-18'}
      />,
      'customError',
    );
    expectValidity(
      <MultiDateField {...shared} defaultValue={['2026-04-01', '2026-04-02']} maxValues={1} />,
      'customError',
    );
  });

  it('UIC-FIELD-3.6 UIC-COLOR-FIELD-2.3 gives an unreadable color a validity', () => {
    expectValidity(
      <ColorField label="Accent" defaultValue="not a color" renderMessage={byValidity} />,
      'badInput',
    );
  });

  it('UIC-DATE-TIME-FIELD-1.4 reads a bound by its meaning, not its shape', () => {
    const shared = { label: 'Due', renderMessage: byValidity };
    // A day bounds a date and time from the start of that day to its end.
    expectValidity(
      <DateTimeField
        {...shared}
        mode="date-time"
        minValue="2026-04-20"
        defaultValue="2026-04-19T23:30"
      />,
      'rangeUnderflow',
    );
    expectValidity(
      <DateTimeField
        {...shared}
        mode="date-time"
        maxValue="2026-04-20"
        defaultValue="2026-04-21T00:00"
      />,
      'rangeOverflow',
    );
    expectValidity(
      <DateTimeField
        {...shared}
        mode="date-time-range"
        maxValue="2026-04-20"
        defaultValue={{ start: '2026-04-20T08:00', end: '2026-04-21T09:00' }}
      />,
      'rangeOverflow',
    );
    // A date and time bounds a date by the day it is written on.
    expectValidity(
      <DateTimeField {...shared} maxValue="2026-04-10T15:00" defaultValue="2026-04-11" />,
      'rangeOverflow',
    );
  });

  it('UIC-DATE-TIME-FIELD-1.4 keeps a value on the bound day within it', () => {
    render(
      <DateTimeField
        label="Due"
        mode="date-time"
        minValue="2026-04-20"
        maxValue="2026-04-20"
        defaultValue="2026-04-20T23:59"
        renderMessage={byValidity}
      />,
    );
    expect(screen.getByRole('group', { name: 'Due' })).not.toHaveAttribute('aria-invalid');
  });

  it('UIC-MULTI-DATE-FIELD-1.4 UIC-PERIOD-FIELD-1.3 UIC-RELATIVE-DATE-FIELD-2.4 read a bound by its meaning', () => {
    expectValidity(
      <MultiDateField
        label="Days"
        minValue="2026-04-10T08:00"
        defaultValue={['2026-04-01']}
        renderMessage={byValidity}
      />,
      'rangeUnderflow',
    );
    expectValidity(
      <PeriodField
        label="Period"
        minValue="2026-04-20"
        defaultValue="2026-03"
        renderMessage={byValidity}
      />,
      'rangeUnderflow',
    );
    expectValidity(
      <PeriodField
        label="Year"
        granularity="year"
        maxValue="2025-12-31"
        defaultValue="2026"
        renderMessage={byValidity}
      />,
      'rangeOverflow',
    );
    expectValidity(
      <RelativeDateField
        label="Due"
        maxValue="2026-04-10T15:00"
        defaultValue="2026-04-11"
        renderMessage={byValidity}
      />,
      'rangeOverflow',
    );
  });

  it('UIC-DATE-TIME-FIELD-1.4 warns once in development about a bound it cannot read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const field = <DateTimeField label="Due" minValue="next week" defaultValue="2026-04-01" />;
      const { rerender } = render(field);
      rerender(field);
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        '[ui-components] DateTimeField ignores minValue "next week": it is no date or date and time.',
      );
    } finally {
      warn.mockRestore();
    }
  });
});
