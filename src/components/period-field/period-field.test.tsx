import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { PeriodField } from './period-field.js';

const trigger = (name: RegExp) => screen.getByRole('button', { name });
const periods = () => within(screen.getByRole('listbox')).getAllByRole('option');

describe('PeriodField', () => {
  it('UIC-PERIOD-FIELD-1.1 UIC-PERIOD-FIELD-1.2 picks a month and submits it as YYYY-MM', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <UiProvider timeZone="Pacific/Kiritimati">
        <form aria-label="Report">
          <PeriodField label="Period" name="period" defaultValue="2026-03" onChange={onChange} />
        </form>
      </UiProvider>,
    );
    expect(trigger(/^Period/)).toHaveAccessibleName('Period March 2026');
    await user.click(trigger(/^Period/));
    expect(screen.getByRole('listbox')).toHaveAccessibleName('2026');
    expect(periods().map((option) => option.textContent)).toEqual([
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
    expect(screen.getByRole('option', { name: 'March 2026' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('option', { name: 'March 2026' })).toHaveFocus();
    await user.click(screen.getByRole('option', { name: 'April 2026' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-04');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Report' });
    expect(new FormData(form).get('period')).toBe('2026-04');
    expectHooksMatchSpec(document.body, 'PERIOD-FIELD', { slots: ['trigger', 'value'] });
  });

  it('UIC-PERIOD-FIELD-1.1 reports nothing when the month it holds is picked again', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PeriodField label="Period" defaultValue="2026-03" onChange={onChange} />);
    await user.click(trigger(/^Period/));
    await user.click(screen.getByRole('option', { name: 'March 2026' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-PERIOD-FIELD-1.3 pages years, disables periods beyond the bounds and flags a value beyond them', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <PeriodField
        label="Season"
        granularity="year"
        minValue="2019"
        maxValue="2030"
        defaultValue="2031"
        validationMode="immediate"
        onChange={onChange}
      />,
    );
    expect(screen.getByText('Choose a value on or before 2030.')).toBeInTheDocument();
    await user.click(trigger(/^Season/));
    expect(screen.getByRole('listbox')).toHaveAccessibleName('2028 – 2039');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: '2031' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByRole('listbox')).toHaveAccessibleName('2016 – 2027');
    expect(screen.getByRole('option', { name: '2018' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Previous' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('option', { name: '2020' }));
    expect(onChange).toHaveBeenLastCalledWith('2020');
    expect(screen.queryByText('Choose a value on or before 2030.')).not.toBeInTheDocument();
    expectHooksMatchSpec(document.body, 'PERIOD-FIELD', { slots: ['trigger'] });
  });

  it.each([
    ['a minimum after today', { minValue: '2090-01' }, '2090', 'January 2090'],
    ['a maximum before today', { maxValue: '2001-06' }, '2001', 'January 2001'],
  ] as const)(
    'UIC-PERIOD-FIELD-1.3 opens without a value on a page the bounds allow, for %s',
    async (_case, bounds, heading, first) => {
      const user = userEvent.setup();
      render(<PeriodField label="Period" {...bounds} />);
      await user.click(trigger(/^Period/));
      expect(screen.getByRole('listbox')).toHaveAccessibleName(heading);
      expect(screen.getByRole('option', { name: first })).toHaveFocus();
      expect(screen.getByRole('option', { name: first })).not.toHaveAttribute('aria-disabled');
    },
  );

  it.each([
    ['0001', '1 – 11', 'Previous', 11],
    ['9999', '9996 – 9999', 'Next', 4],
  ] as const)(
    'UIC-PERIOD-FIELD-1.2 stops year pages at %s',
    async (value, heading, limit, count) => {
      const user = userEvent.setup();
      render(<PeriodField label="Year" granularity="year" defaultValue={value} />);
      await user.click(trigger(/^Year/));
      expect(screen.getByRole('listbox')).toHaveAccessibleName(heading);
      expect(periods()).toHaveLength(count);
      expect(screen.getByRole('button', { name: limit })).toHaveAttribute('aria-disabled', 'true');
    },
  );

  it.each([
    ['0001-01', 'Previous'],
    ['9999-12', 'Next'],
  ] as const)('UIC-PERIOD-FIELD-1.2 stops month pages at %s', async (value, limit) => {
    const user = userEvent.setup();
    render(<PeriodField label="Month" defaultValue={value} />);
    await user.click(trigger(/^Month/));
    expect(periods()).toHaveLength(12);
    expect(screen.getByRole('button', { name: limit })).toHaveAttribute('aria-disabled', 'true');
  });

  it('UIC-PERIOD-FIELD-1.1 shows an unreadable value as itself and clears with Delete', async () => {
    const user = userEvent.setup();
    render(<PeriodField label="Period" defaultValue="2026-3" validationMode="immediate" />);
    expect(trigger(/^Period/)).toHaveTextContent('2026-3');
    expect(screen.getByText('Enter a valid date.')).toBeInTheDocument();
    trigger(/^Period/).focus();
    await user.keyboard('{Delete}');
    expect(trigger(/^Period/)).toHaveTextContent('Select an option');
  });

  it('UIC-PERIOD-FIELD-1.2 rebuilds the open page and focus when the granularity changes', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onChange = vi.fn();
    const props = { label: 'Period', isOpen: true, onOpenChange, onChange };
    const { rerender } = render(<PeriodField {...props} value="2026-03" />);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('listbox')).toHaveAccessibleName('2027');

    rerender(<PeriodField {...props} granularity="year" value="2026" />);
    expect(screen.getByRole('dialog', { name: 'Period' })).toBeVisible();
    expect(screen.getByRole('listbox')).toHaveAccessibleName('2016 – 2027');
    expect(periods()).toHaveLength(12);
    expect(screen.getByRole('option', { name: '2026', selected: true })).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();

    rerender(<PeriodField {...props} value="2026-08" />);
    expect(screen.getByRole('listbox')).toHaveAccessibleName('2026');
    expect(screen.getByRole('option', { name: 'August 2026', selected: true })).toHaveFocus();
  });

  it('UIC-PERIOD-FIELD-1.2 closes when the chosen period is picked again', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<PeriodField label="Period" defaultValue="2026-03" onCommit={onCommit} />);
    await user.click(trigger(/^Period/));
    await user.click(screen.getByRole('option', { name: 'March 2026' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger(/^Period/)).toHaveAccessibleName('Period March 2026');
    await user.click(trigger(/^Period/));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger(/^Period/)).toHaveAccessibleName('Period March 2026');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('UIC-PERIOD-FIELD-1.1 names Gregorian months where the locale counts other months', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="fa-IR">
        <PeriodField label="Period" defaultValue="2026-03" />
      </UiProvider>,
    );
    const name = new Intl.DateTimeFormat('fa-IR', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
      calendar: 'gregory',
    }).format(Date.UTC(2026, 2, 1));
    expect(trigger(/^Period/)).toHaveAccessibleName(`Period ${name}`);
    await user.click(trigger(/^Period/));
    expect(screen.getByRole('option', { name })).toHaveAttribute('aria-selected', 'true');
  });

  it('UIC-PERIOD-FIELD-1.4 takes its open state from the owner, and stays closed while locked', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <PeriodField label="Period" defaultValue="2026-03" isOpen onOpenChange={onOpenChange} />,
    );
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    rerender(
      <PeriodField
        label="Period"
        defaultValue="2026-03"
        isOpen
        isReadOnly
        onOpenChange={onOpenChange}
      />,
    );
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('UIC-PERIOD-FIELD-1.4 starts open on request and reports closing', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<PeriodField label="Period" defaultOpen onOpenChange={onOpenChange} />);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
