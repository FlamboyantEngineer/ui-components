import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef } from 'react';
import { expect, it, vi } from 'vitest';
import { useFilledText } from './filled-text.js';

function FillableInput({ onFill }: { onFill: (text: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useFilledText(ref, onFill);
  return <input ref={ref} aria-label="Amount" />;
}

it('UIC-NUMBER-FIELD-2.1 tells a filled number from a typed one whose change comes after focus left', async () => {
  const user = userEvent.setup();
  const onFill = vi.fn();
  render(<FillableInput onFill={onFill} />);
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' });
  await user.type(input, '12');
  // Chromium sends the change of typed text once the input is no longer the active element.
  await user.tab();
  expect(input).not.toHaveFocus();
  fireEvent(input, new Event('change', { bubbles: true }));
  expect(onFill).not.toHaveBeenCalled();
  input.value = '9';
  fireEvent(input, new Event('input', { bubbles: true }));
  fireEvent(input, new Event('change', { bubbles: true }));
  expect(onFill).toHaveBeenCalledExactlyOnceWith('9');
});
