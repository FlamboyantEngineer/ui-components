import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { ColorField } from '../src/components/color-field/color-field.js';
import { DateTimeField } from '../src/components/date-time-field/date-time-field.js';
import type { FieldIssue, FieldValidation } from '../src/components/field/field.js';
import { MultiDateField } from '../src/components/multi-date-field/multi-date-field.js';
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
});
