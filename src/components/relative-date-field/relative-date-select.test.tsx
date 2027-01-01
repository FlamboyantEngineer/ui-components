import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type FormEvent, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderInLocale } from '../../../test/relative-date-fixtures.js';
import { fr } from '../../core/locales/fr.js';
import { UiProvider } from '../../core/provider.js';
import { Form } from '../form/form.js';
import { RelativeDateField } from './relative-date-field.js';

function optionTexts() {
  return screen.getAllByRole('option').map((option) => option.textContent);
}

const endOfMonth = (now: Date) =>
  new Date(now.getFullYear(), now.getMonth() + 1, 0).toLocaleDateString('sv-SE');

describe('RelativeDateField presets', () => {
  it('UIC-RELATIVE-DATE-FIELD-2.2 lists caller labels and commits computed presets', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    renderInLocale(
      <RelativeDateField
        label="Due"
        presets={[
          { amount: 2, unit: 'week', label: 'In a fortnight' },
          { amount: 1, unit: 'day' },
          { label: 'End of month', getValue: endOfMonth },
        ]}
        onCommit={onCommit}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Due$/ }));
    expect(optionTexts()).toEqual(['In a fortnight', 'Tomorrow', 'End of month']);
    await user.click(screen.getByRole('option', { name: 'End of month' }));
    expect(onCommit).toHaveBeenLastCalledWith('2026-05-31');
    await user.click(screen.getByRole('button', { name: /Due$/ }));
    await user.click(screen.getByRole('option', { name: 'In a fortnight' }));
    expect(onCommit).toHaveBeenLastCalledWith('2026-06-06');
  });

  it('UIC-RELATIVE-DATE-FIELD-2.2 reports nothing when the preset gives the value the field holds', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderInLocale(
      <RelativeDateField
        label="Due"
        presets={[
          { amount: 0, unit: 'day' },
          { amount: 1, unit: 'day' },
        ]}
        defaultValue="2026-05-23"
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Due/ }));
    await user.click(screen.getByRole('option', { name: 'Today' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-RELATIVE-DATE-FIELD-2.2 leaves out a preset whose amount is no whole number, with a warning', async () => {
    const user = userEvent.setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderInLocale(
      <RelativeDateField
        label="Due"
        presets={[
          { amount: 2.5, unit: 'month' },
          { amount: Infinity, unit: 'day' },
          { amount: 1, unit: 'day' },
        ]}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Due/ }));
    expect(optionTexts()).toEqual(['Tomorrow']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('(2.5) is not a whole number'));
  });

  it('UIC-RELATIVE-DATE-FIELD-2.3 commits relative ranges and reads them relative to now', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container } = renderInLocale(
      <RelativeDateField label="Period" mode="date-range" onCommit={onCommit} />,
    );
    const root = container.querySelector('.ui-relative-date-field');
    expect(root).toHaveAttribute('data-mode', 'date-range');
    await user.click(screen.getByRole('button', { name: /Period$/ }));
    expect(optionTexts()).toEqual(['Today', 'Last 7 days', 'Last 30 days', 'Next 7 days']);
    await user.click(screen.getByRole('option', { name: 'Last 7 days' }));
    // Seven calendar days, today included.
    expect(onCommit).toHaveBeenLastCalledWith({ start: '2026-05-17', end: '2026-05-23' });
    expect(screen.getByRole('button', { name: '6 days ago – Today Period' })).toBeInTheDocument();
    expect(root).toHaveAttribute('data-relation', 'present');
    const preview = container.querySelector('.ui-relative-date-field__preview');
    expect(preview?.tagName).toBe('SPAN');
    expect(
      [...(preview?.querySelectorAll('time') ?? [])].map((node) => node.getAttribute('datetime')),
    ).toEqual(['2026-05-17', '2026-05-23']);
    await user.click(screen.getByRole('button', { name: /Period$/ }));
    await user.click(screen.getByRole('option', { name: 'Next 7 days' }));
    expect(onCommit).toHaveBeenLastCalledWith({ start: '2026-05-23', end: '2026-05-29' });
    expect(root).toHaveAttribute('data-relation', 'present');
  });

  it('UIC-RELATIVE-DATE-FIELD-2.3 names range periods from the provider and relates past ranges', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <UiProvider locale="en-US" messages={{ lastPeriod: 'Previous {period}' }}>
        <RelativeDateField
          label="Period"
          mode="date-range"
          defaultValue={{ start: '2026-05-01', end: '2026-05-10' }}
          presets={[{ amount: -2, unit: 'week' }]}
        />
      </UiProvider>,
    );
    expect(container.querySelector('.ui-relative-date-field')).toHaveAttribute(
      'data-relation',
      'past',
    );
    await user.click(screen.getByRole('button', { name: /Period$/ }));
    expect(optionTexts()).toEqual(['Previous 2 weeks']);
  });

  it('UIC-RELATIVE-DATE-FIELD-2.3 names a range of no units Today, whatever its unit', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    renderInLocale(
      <RelativeDateField
        label="Period"
        mode="date-range"
        presets={[
          { amount: 0, unit: 'week' },
          { amount: 0, unit: 'month' },
        ]}
        onCommit={onCommit}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Period$/ }));
    expect(optionTexts()).toEqual(['Today', 'Today']);
    await user.click(screen.getAllByRole('option', { name: 'Today' })[0] ?? document.body);
    expect(onCommit).toHaveBeenLastCalledWith({ start: '2026-05-23', end: '2026-05-23' });
  });

  it('UIC-RELATIVE-DATE-FIELD-2.3 words a period in the language of its message', async () => {
    const user = userEvent.setup();
    const presets = [
      { amount: -7, unit: 'day' },
      { amount: 1, unit: 'month' },
    ] as const;
    const { rerender } = render(
      <UiProvider locale="de-DE">
        <RelativeDateField label="Period" mode="date-range" presets={presets} />
      </UiProvider>,
    );
    await user.click(screen.getByRole('button', { name: /Period$/ }));
    expect(optionTexts()).toEqual(['Last 7 days', 'Next 1 month']);
    rerender(
      <UiProvider locale="ar-EG" translation={fr}>
        <RelativeDateField label="Period" mode="date-range" presets={presets} />
      </UiProvider>,
    );
    // French sets a no-break space before the unit.
    const texts = optionTexts().map((text) => text?.replaceAll('\u00a0', ' '));
    expect(texts).toEqual(['٧ jours avant aujourd’hui', '١ mois à partir d’aujourd’hui']);
  });

  it('UIC-RELATIVE-DATE-FIELD-2.4 flags a reversed range and disables a reversed preset', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    const { container } = renderInLocale(
      <Form aria-label="Plan" validationBehavior="aria" onSubmit={onSubmit}>
        <RelativeDateField
          label="Period"
          name="period"
          mode="date-range"
          defaultValue={{ start: '2026-05-25', end: '2026-05-23' }}
          presets={[
            { label: 'Backwards', getValue: () => ({ start: '2026-05-25', end: '2026-05-23' }) },
            { amount: 7, unit: 'day' },
          ]}
          onCommit={onCommit}
        />
        <button type="submit">Send</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.querySelector('.ui-relative-date-field')).toHaveAttribute(
      'data-validation',
      'invalid',
    );
    expect(container.querySelector('.ui-field__message')).toHaveTextContent(
      'Choose a value on or after May 25, 2026.',
    );
    await user.click(screen.getByRole('button', { name: /Period$/ }));
    expect(screen.getByRole('option', { name: 'Backwards' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('option', { name: 'Backwards' }));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('UIC-RELATIVE-DATE-FIELD-2.4 disables presets outside the bounds and flags values outside', async () => {
    const user = userEvent.setup();
    const { container } = renderInLocale(
      <RelativeDateField
        label="Due"
        defaultValue="2026-05-20"
        minValue="2026-05-23"
        maxValue="2026-05-27"
        showCalendar
      />,
    );
    expect(container.querySelector('.ui-relative-date-field')).toHaveAttribute(
      'data-validation',
      'invalid',
    );
    expect(container.querySelector('.ui-field__message')).toHaveTextContent(
      'Choose a value on or after May 23, 2026.',
    );
    await user.click(screen.getByRole('button', { name: /Due$/ }));
    expect(screen.getByRole('option', { name: 'Today' })).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('option', { name: 'Yesterday' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('option', { name: 'Next week' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: /May 28, 2026/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('UIC-RELATIVE-DATE-FIELD-2.4 refuses a preset whose value left the bounds while the list was open', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    let now = new Date('2026-04-20T12:00:00Z');
    let late = false;
    const clock = () => now;
    function Controlled() {
      const [value, setValue] = useState<string | null>(null);
      return (
        <RelativeDateField
          label="Due"
          value={value}
          onChange={setValue}
          timeZone="UTC"
          maxValue="2026-04-20"
          presets={[
            { amount: 0, unit: 'day' },
            { label: 'Deadline', getValue: () => (late ? '2026-04-22' : '2026-04-20') },
          ]}
          onCommit={onCommit}
        />
      );
    }
    render(
      <UiProvider locale="en-US" getNow={clock}>
        <Controlled />
      </UiProvider>,
    );
    await user.click(screen.getByRole('button', { name: /Due$/ }));
    now = new Date('2026-04-21T00:00:01Z');
    await user.click(screen.getByRole('option', { name: 'Today' }));
    expect(onCommit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Due$/ }));
    now = new Date('2026-04-20T12:00:00Z');
    late = true;
    await user.click(screen.getByRole('option', { name: 'Deadline' }));
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Due$/ })).toHaveTextContent('Select');
  });

  it('UIC-RELATIVE-DATE-FIELD-2.4 flags a value its mode cannot read and refuses such presets', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    const { container } = renderInLocale(
      <Form aria-label="Plan" validationBehavior="aria" onSubmit={onSubmit}>
        <RelativeDateField
          label="Due"
          defaultValue="2026-02-30"
          presets={[
            { label: 'Broken', getValue: () => 'not-a-date' },
            { amount: 1, unit: 'day' },
          ]}
          onCommit={onCommit}
        />
        <RelativeDateField label="Call" mode="date-time" defaultValue="2026-05-23T08:05:00Z" />
        <button type="submit">Send</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).not.toHaveBeenCalled();
    const roots = [...container.querySelectorAll('.ui-relative-date-field')];
    expect(roots.map((root) => root.getAttribute('data-validation'))).toEqual(['invalid', 'valid']);
    expect(roots[0]?.querySelector('.ui-field__message')).toHaveTextContent('Enter a valid date.');
    await user.click(screen.getByRole('button', { name: /Due$/ }));
    expect(screen.getByRole('option', { name: 'Broken' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('option', { name: 'Broken' }));
    expect(onCommit).not.toHaveBeenCalled();
  });
});
