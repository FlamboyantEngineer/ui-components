import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { Form } from '../form/form.js';
import { type DateRangeValue, DateTimeField } from './date-time-field.js';

function entries(form: HTMLFormElement) {
  return [...new FormData(form).entries()].map(([name, value]) => `${name}=${String(value)}`);
}

describe('DateTimeField forms', () => {
  it('UIC-DATE-TIME-FIELD-4.4 submits single values and range ends as canonical text', () => {
    const { container } = render(
      <form>
        <DateTimeField label="Due" name="due" defaultValue="2026-04-13" />
        <DateTimeField label="At" mode="time" name="at" />
        <DateTimeField
          label="Stay"
          mode="date-range"
          startName="from"
          endName="to"
          defaultValue={{ start: '2026-04-06', end: '2026-04-10' }}
        />
        <DateTimeField label="Off" name="off" defaultValue="2026-01-01" isDisabled />
      </form>,
    );
    expect(entries(elementOf(container.querySelector('form'), 'HTMLFormElement'))).toEqual([
      'due=2026-04-13',
      'at=',
      'from=2026-04-06',
      'to=2026-04-10',
    ]);
  });
});

function Ranged({ value }: { value: DateRangeValue }) {
  return (
    <DateTimeField label="Stay" mode="date-range" startName="start" endName="end" value={value} />
  );
}

describe('DateTimeField range errors from a form', () => {
  const range = { start: '2026-04-20', end: '2026-04-22' };

  it('UIC-DATE-TIME-FIELD-4.4 UIC-FIELD-3.9 shows an endpoint error and blocks the submission', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <Form validationErrors={{ end: 'Endpoint rejected' }} onSubmit={onSubmit}>
        <Ranged value={range} />
        <button type="submit">Save</button>
      </Form>,
    );
    expect(screen.getByText('Endpoint rejected')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('UIC-DATE-TIME-FIELD-4.4 UIC-FIELD-3.9 clears an endpoint error once that end changes', () => {
    const errors = { start: 'Start rejected', end: 'End rejected' };
    const { rerender } = render(
      <Form validationErrors={errors}>
        <Ranged value={range} />
      </Form>,
    );
    expect(screen.getByText('Start rejected')).toBeInTheDocument();
    rerender(
      <Form validationErrors={errors}>
        <Ranged value={{ ...range, start: '2026-04-19' }} />
      </Form>,
    );
    expect(screen.queryByText('Start rejected')).not.toBeInTheDocument();
    expect(screen.getByText('End rejected')).toBeInTheDocument();
    rerender(
      <Form validationErrors={errors}>
        <Ranged value={{ start: '2026-04-19', end: '2026-04-23' }} />
      </Form>,
    );
    expect(screen.queryByText('End rejected')).not.toBeInTheDocument();
  });
});

function segmentTexts(container: HTMLElement) {
  return [...container.querySelectorAll('.ui-date-time-field__segment')].flatMap((segment) =>
    segment.getAttribute('data-type') !== 'literal' ? [segment.textContent] : [],
  );
}

function Pantry({ children }: { children: React.ReactNode }) {
  const [keepsEdits, setKeepsEdits] = useState(true);
  return (
    <form
      aria-label="Pantry"
      onReset={(event) => {
        if (keepsEdits) event.preventDefault();
      }}
    >
      {children}
      <button type="button" onClick={() => setKeepsEdits(false)}>
        Allow reset
      </button>
      <button type="reset">Reset</button>
    </form>
  );
}

describe('DateTimeField native reset', () => {
  it('UIC-DATE-TIME-FIELD-4.5 UIC-FIELD-2.6 keeps segments typed in part through a cancelled reset', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Pantry>
        <DateTimeField label="Due" name="due" onChange={onChange} />
        <DateTimeField label="Stay" mode="date-range" startName="from" endName="to" />
        <DateTimeField label="At" mode="time" name="at" />
      </Pantry>,
    );
    const [month, , , startMonth, startDay, , endMonth, , , hour] =
      screen.getAllByRole('spinbutton');
    await user.click(htmlElement(month));
    await user.keyboard('4');
    await user.click(htmlElement(startMonth));
    await user.keyboard('5');
    await user.click(htmlElement(startDay));
    await user.keyboard('1');
    await user.click(htmlElement(endMonth));
    await user.keyboard('6');
    await user.click(htmlElement(hour));
    await user.keyboard('9');
    const typed = segmentTexts(container);
    expect(typed.filter((text) => /\d/.test(text ?? ''))).toHaveLength(5);
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(segmentTexts(container)).toEqual(typed));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Allow reset' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() =>
      expect(segmentTexts(container).filter((text) => /\d/.test(text ?? ''))).toEqual([]),
    );
  });
});

describe('Canonical form values', () => {
  it('UIC-DATE-TIME-FIELD-4.4 submits the same local minute before and after a round trip', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const validate = vi.fn(() => null);
    const validateAsync = vi.fn(() => Promise.resolve(null));
    render(
      <form aria-label="Visit">
        <DateTimeField
          label="Call"
          name="at"
          mode="date-time"
          timeZone="Asia/Tokyo"
          defaultValue="2026-04-13T03:00:33Z"
          onChange={onChange}
          validate={validate}
          validateAsync={validateAsync}
        />
      </form>,
    );
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Visit' });
    const noon = '2026-04-13T12:00';
    expect(entries(form)).toEqual(['at=' + noon]);
    expect(validate).toHaveBeenLastCalledWith(noon);
    await waitFor(() =>
      expect(validateAsync).toHaveBeenLastCalledWith(noon, expect.any(AbortSignal)),
    );
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('spinbutton', { name: /^minute/i }));
    await user.keyboard('{ArrowUp}{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith(noon);
    expect(entries(form)).toEqual(['at=' + noon]);
  });

  it('UIC-DATE-TIME-FIELD-4.4 writes both ends in the chosen zone and precision without changing the supplied range', () => {
    const value = Object.freeze({ start: '2026-04-13T03:15:20Z', end: '2026-04-13T04:30:50Z' });
    const validate = vi.fn(() => null);
    const onChange = vi.fn();
    render(
      <form aria-label="Trip">
        <DateTimeField
          label="Conference"
          mode="date-time-range"
          timeZone="Asia/Tokyo"
          valueKind="zoned"
          granularity="hour"
          startName="from"
          endName="to"
          value={value}
          validate={validate}
          onChange={onChange}
        />
      </form>,
    );
    const start = '2026-04-13T12:00:00+09:00[Asia/Tokyo]';
    const end = '2026-04-13T13:00:00+09:00[Asia/Tokyo]';
    expect(entries(screen.getByRole<HTMLFormElement>('form'))).toEqual([
      'from=' + start,
      'to=' + end,
    ]);
    expect(validate).toHaveBeenLastCalledWith({ start, end });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-DATE-TIME-FIELD-4.4 UIC-DATE-TIME-FIELD-1.4 refuses a submitted minute below a fractional minimum', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
    render(
      <Form aria-label="Times" onSubmit={onSubmit}>
        <DateTimeField
          label="Start"
          name="start"
          mode="time"
          defaultValue="08:15:59"
          minValue="08:15:00.500"
          hourCycle={24}
        />
        <button type="submit">Save</button>
      </Form>,
    );
    expect(entries(screen.getByRole<HTMLFormElement>('form'))).toEqual(['start=08:15']);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/on or after 08:16/)).toBeInTheDocument();
  });
});

it('UIC-DATE-TIME-FIELD-4.4 re-reads the original value when precision or zone changes', () => {
  const onChange = vi.fn();
  const visit = (timeZone: string, granularity: 'second' | 'minute') => (
    <form aria-label="Visit">
      <DateTimeField
        label="Call"
        name="at"
        mode="date-time"
        defaultValue="2026-04-13T03:00:33Z"
        timeZone={timeZone}
        granularity={granularity}
        onChange={onChange}
      />
    </form>
  );
  const { rerender } = render(visit('Asia/Tokyo', 'minute'));
  const form = screen.getByRole<HTMLFormElement>('form', { name: 'Visit' });
  expect(entries(form)).toEqual(['at=2026-04-13T12:00']);
  rerender(visit('UTC', 'second'));
  expect(entries(form)).toEqual(['at=2026-04-13T03:00:33']);
  expect(onChange).not.toHaveBeenCalled();
});
