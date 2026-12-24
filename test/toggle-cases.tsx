import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ComponentType, FormEvent, ReactNode, Ref } from 'react';
import { expect, vi } from 'vitest';
import { elementOf } from './elements.js';
import { expectHooksMatchSpec } from './hooks.js';

/** The props Checkbox and Switch share, as far as these cases use them. */
interface ToggleProps {
  children?: ReactNode;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  isReadOnly?: boolean;
  isRequired?: boolean;
  onChange?: (isSelected: boolean) => void;
  ref?: Ref<HTMLLabelElement>;
  size?: 'sm' | 'md';
  [data: `data-${string}`]: string | undefined;
}

/** A labelled native input drawn as something else: the component, its role and its hook class. */
interface ToggleCase {
  Toggle: ComponentType<ToggleProps>;
  role: 'checkbox' | 'switch';
}

/** The part drawn for the input (`drawing`), the label and Space each flip the toggle. */
export async function expectFlipsFromEveryPart({
  Toggle,
  role,
  drawing,
}: ToggleCase & { drawing: string }) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const { container } = render(<Toggle onChange={onChange}>Whole word</Toggle>);
  await user.click(elementOf(container.querySelector(drawing), 'Element'));
  expect(onChange).toHaveBeenLastCalledWith(true);
  await user.click(screen.getByText('Whole word'));
  expect(onChange).toHaveBeenLastCalledWith(false);
  screen.getByRole(role).focus();
  await user.keyboard(' ');
  expect(onChange).toHaveBeenLastCalledWith(true);
  expect(screen.getByRole(role)).toBeChecked();
}

/** The root takes the caller's class name and data attributes and publishes its size. */
export function expectToggleRootProps({ Toggle, role }: ToggleCase) {
  const { container } = render(
    <Toggle className="dense" data-test="option">
      Option
    </Toggle>,
  );
  const root = container.querySelector(`.ui-${role}`);
  expect(root).toHaveClass(`ui-${role}`, 'dense');
  expect(root).toHaveAttribute('data-test', 'option');
  expectHooksMatchSpec(container, role.toUpperCase(), { callerAttributes: ['data-test'] });
  expect(root).toHaveAttribute('data-size', 'md');
  const small = render(<Toggle size="sm">Small</Toggle>).container;
  expect(small.querySelector(`.ui-${role}`)).toHaveAttribute('data-size', 'sm');
}

/** `ref` holds the root label and `inputRef` the input. */
export function expectToggleRefs({ Toggle, role }: ToggleCase) {
  const ref = { current: null as HTMLLabelElement | null };
  const input = { current: null as HTMLInputElement | null };
  const { container } = render(
    <Toggle ref={ref} inputRef={input}>
      Subscribe
    </Toggle>,
  );
  expect(ref.current).not.toBeNull();
  expect(ref.current).toBe(container.querySelector(`.ui-${role}`));
  expect(ref.current?.tagName).toBe('LABEL');
  expect(input.current).toBe(screen.getByRole(role, { name: 'Subscribe' }));
}

/** A required toggle that is off blocks its form, but not while it is read-only. */
export async function expectReadOnlyBlocksNoForm({ Toggle }: Pick<ToggleCase, 'Toggle'>) {
  const user = userEvent.setup();
  const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault());
  const form = (isReadOnly: boolean) => (
    <form onSubmit={onSubmit}>
      <Toggle isRequired isReadOnly={isReadOnly}>
        Accept
      </Toggle>
      <button type="submit">Send</button>
    </form>
  );
  const { rerender } = render(form(false));
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(onSubmit).not.toHaveBeenCalled();
  rerender(form(true));
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(onSubmit).toHaveBeenCalledTimes(1);
}
