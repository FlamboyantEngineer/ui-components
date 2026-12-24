import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { chooseFieldMenuItem, TextField } from '../../../test/field-fixtures.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { namesOf } from '../../../test/records.js';
import { fr, ja } from '../../core/locales/index.js';
import type { ControlSize } from '../../core/props.js';
import { UiProvider } from '../../core/provider.js';
import { Input } from '../../primitives/index.js';
import { BooleanField } from '../boolean-field/boolean-field.js';
import { Choice, ChoiceGroup } from '../choice-group/choice-group.js';
import { DateTimeField } from '../date-time-field/date-time-field.js';
import { NumberField } from '../number-field/number-field.js';
import { RatingField } from '../rating-field/rating-field.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import { Field, type FieldLabelLayout, FieldPreviousValue, useFieldState } from './field.js';
import { FieldMenus } from './menus/index.js';

function root(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-field');
}

function parts(container: HTMLElement) {
  return Array.from(root(container)?.children ?? []).map((node) =>
    node.className.replace(/^.*ui-field__([a-z-]+).*$/, '$1'),
  );
}

const sizesOf = (size?: ControlSize) => {
  const { container, unmount } = render(
    <TextField
      showRestoreButton
      size={size}
      options={{ value: 'Pear', committedValue: 'Apple' }}
      help="Tip"
      showHelpButton
    />,
  );
  expectHooksMatchSpec(container, 'FIELD');
  const sizes = [
    root(container),
    ...['.ui-field-restore-button', '.ui-field__help'].map((selector) =>
      container.querySelector(selector),
    ),
  ].map((element) => element?.getAttribute('data-size'));
  unmount();
  return sizes;
};

function Marked({ showRestoreButton }: { showRestoreButton?: boolean }) {
  const state = useFieldState<string>({ defaultValue: 'Fig', committedValue: 'Fig' });
  return (
    <Field state={state} label="Fruit" showRestoreButton={showRestoreButton}>
      {(control) => (
        <>
          <Input
            {...control}
            value={state.value}
            onChange={(event) => state.setValue(event.target.value)}
          />
          <FieldPreviousValue onRestore={() => state.restore()}>Fig</FieldPreviousValue>
        </>
      )}
    </Field>
  );
}

const colon = () => document.querySelector('.ui-field__colon');

const validateFruit = (value: string) => {
  if (value === 'Stone') return { severity: 'error' as const, message: 'Not a fruit.' };
  if (value === 'Lime') return { severity: 'warning' as const, message: 'Very sour.' };
  return null;
};

const validateLength = (value: string) =>
  value.length > 3
    ? [
        { severity: 'error' as const, message: 'Too long.', validity: 'tooLong' as const },
        { severity: 'error' as const, message: 'Use capitals.' },
      ]
    : null;

describe('Field', () => {
  it('UIC-FIELD-1.1 labels the control it renders and focuses it from the label', async () => {
    const user = userEvent.setup();
    const { container } = render(<TextField id="fruit" />);
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    const label = container.querySelector('label');
    expect(label).toHaveClass('ui-field__label');
    expect(label).toHaveAttribute('for', 'fruit-control');
    expect(input).toHaveAttribute('id', 'fruit-control');
    expect(input).toHaveAttribute('aria-labelledby', 'fruit-label');
    await user.click(screen.getByText('Fruit'));
    expect(input).toHaveFocus();
    expectHooksMatchSpec(container, 'FIELD', { slots: ['label', 'control', 'message'] });
  });

  it('UIC-FIELD-1.1 highlights the label text under a text match scope', () => {
    render(
      <TextMatchProvider query="ap">
        <TextField label="Grape" />
      </TextMatchProvider>,
    );
    expect(screen.getByText('ap').tagName).toBe('MARK');
    expect(screen.getByRole('textbox', { name: 'Grape' })).toBeInTheDocument();
  });

  it('UIC-FIELD-1.2 places the label for each layout and keeps the control named', () => {
    const order: Record<FieldLabelLayout, string[]> = {
      'label-control': ['label', 'control', 'message'],
      'control-label': ['control', 'label', 'message'],
      'label-colon-control': ['label', 'control', 'message'],
      'control-only': ['control', 'message'],
      responsive: ['label', 'control', 'message'],
    };
    for (const layout of namesOf(order)) {
      const { container, unmount } = render(<TextField labelLayout={layout} />);
      expect(root(container)).toHaveAttribute('data-label-layout', layout);
      expect(parts(container)).toEqual(order[layout]);
      const input = screen.getByRole('textbox', { name: 'Fruit' });
      const [named, unnamed] =
        layout === 'control-only'
          ? ['aria-label', 'aria-labelledby']
          : ['aria-labelledby', 'aria-label'];
      expect(input).toHaveAttribute(named);
      expect(input).not.toHaveAttribute(unnamed);
      const colon = container.querySelector('.ui-field__colon');
      expect(Boolean(colon)).toBe(layout === 'label-colon-control');
      if (colon) expect(colon).toHaveAttribute('aria-hidden', 'true');
      expectHooksMatchSpec(container, 'FIELD');
      unmount();
    }
  });

  it('UIC-FIELD-1.2 writes the label colon with the punctuation of the language', () => {
    const { rerender } = render(<TextField labelLayout="label-colon-control" />);
    expect(colon()).toHaveTextContent(/^:$/);
    rerender(
      <UiProvider locale="fr-FR" translation={fr}>
        <TextField labelLayout="label-colon-control" />
      </UiProvider>,
    );
    expect(colon()?.textContent).toBe('\u00a0:');
    rerender(
      <UiProvider locale="ja-JP" translation={ja}>
        <TextField labelLayout="label-colon-control" />
      </UiProvider>,
    );
    expect(colon()).toHaveTextContent('：');
  });

  it('UIC-FIELD-1.3 UIC-FIELD-1.6 describes the control with the description then the decoration', () => {
    const { container } = render(
      <TextField
        id="fruit"
        description="Pick a seasonal fruit."
        decoration={<span>Imported</span>}
      />,
    );
    expect(parts(container)).toEqual(['label', 'control', 'decoration', 'description', 'message']);
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'aria-describedby',
      'fruit-description fruit-decoration',
    );
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription(
      'Pick a seasonal fruit. Imported',
    );
    expectHooksMatchSpec(container, 'FIELD', { slots: ['description', 'decoration'] });
  });

  it('UIC-FIELD-1.3 UIC-FIELD-1.4 UIC-FIELD-1.6 draws zero description, help and decoration', () => {
    const { container, rerender } = render(
      <TextField id="fruit" description={0} help={0} showHelpButton decoration={0} />,
    );
    expect(container.querySelector('.ui-field__decoration')).toHaveTextContent('0');
    expect(container.querySelector('.ui-field__description')).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: 'Help for Fruit' })).toHaveAccessibleDescription('0');
    expect(screen.getByRole('textbox')).toHaveAttribute(
      'aria-describedby',
      'fruit-description fruit-decoration',
    );
    rerender(<TextField id="fruit" description="" help={false} decoration={null} />);
    expect(parts(container)).toEqual(['label', 'control', 'message']);
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-describedby');
  });

  it('UIC-FIELD-1.4 draws a help button whose tooltip and description carry the help', async () => {
    const user = userEvent.setup();
    const { container } = render(<TextField help="Ripe fruit only." showHelpButton />);
    const button = screen.getByRole('button', { name: 'Help for Fruit' });
    expect(button).toHaveClass('ui-field__help', 'ui-button');
    expect(button).toHaveAccessibleDescription('Ripe fruit only.');
    expect(button.querySelector('[data-glyph="help"]')).not.toBeNull();
    await user.tab();
    await user.tab();
    expect(button).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Ripe fruit only.');
    expectHooksMatchSpec(container, 'FIELD', { slots: ['help'] });
  });

  it('UIC-FIELD-1.4 shows help inline below the control without a help button by default', () => {
    const { container } = render(<TextField help="Ripe fruit only." />);
    expect(screen.queryByRole('button', { name: 'Help for Fruit' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription('Ripe fruit only.');
    expect(container.querySelector('.ui-field__description')).toHaveTextContent('Ripe fruit only.');
  });

  it('UIC-FIELD-1.5 marks a required field without naming the asterisk', () => {
    const { container } = render(<TextField options={{ isRequired: true, defaultValue: 'Fig' }} />);
    const marker = container.querySelector('.ui-field__label .ui-field__required');
    expect(marker).toHaveTextContent('*');
    expect(marker).toHaveAttribute('aria-hidden', 'true');
    expect(root(container)).toHaveAttribute('data-required', 'true');
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    expect(input).toBeRequired();
    expectHooksMatchSpec(container, 'FIELD', { slots: ['required'] });
  });

  it('UIC-FIELD-1.7 locks the control and hides dirty state while read-only or disabled', () => {
    const options = { committedValue: 'Fig', value: 'Plum' };
    const { container, rerender } = render(
      <TextField options={{ ...options, isReadOnly: true }} />,
    );
    expect(root(container)).toHaveAttribute('data-readonly', 'true');
    expect(root(container)).not.toHaveAttribute('data-dirty');
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Restore Fruit' })).not.toBeInTheDocument();
    rerender(<TextField options={{ ...options, isDisabled: true }} />);
    expect(root(container)).toHaveAttribute('data-disabled', 'true');
    expect(screen.getByRole('textbox')).toBeDisabled();
    expectHooksMatchSpec(container, 'FIELD');
  });

  it('UIC-FIELD-1.8 appends the caller class, forwards data attributes and derives part ids', () => {
    const { container } = render(
      <TextField id="city" className="caller" data-testid="probe" description="Where" />,
    );
    const field = root(container);
    expect(field).toHaveClass('ui-field', 'caller');
    expect(field).toHaveAttribute('id', 'city');
    expect(field).toHaveAttribute('data-testid', 'probe');
    expect(container.querySelector('#city-description')).toHaveClass('ui-field__description');
    expect(container.querySelector('#city-message')).toHaveClass('ui-field__message');
    const generated = render(<TextField label="Town" />).container;
    const input = generated.querySelector('input');
    expect(input?.id).toMatch(/-control$/);
    expect(input?.getAttribute('aria-labelledby')).toBe(input?.id.replace(/-control$/, '-label'));
    expect(root(generated)).not.toHaveAttribute('id');
  });

  it('UIC-FIELD-1.10 publishes its size and sizes its buttons one step below', () => {
    expect(sizesOf()).toEqual(['md', 'sm', 'sm']);
    expect(sizesOf('xs')).toEqual(['xs', 'xs', 'xs']);
    expect(sizesOf('sm')).toEqual(['sm', 'xs', 'xs']);
    expect(sizesOf('lg')).toEqual(['lg', 'md', 'md']);
  });

  it('UIC-FIELD-1.13 publishes where it shows the value an edit replaced', () => {
    const { container, rerender } = render(<TextField />);
    expect(root(container)).toHaveAttribute('data-change-layout', 'inline');
    rerender(<TextField changeLayout="stacked" />);
    expect(root(container)).toHaveAttribute('data-change-layout', 'stacked');
    expectHooksMatchSpec(container, 'FIELD');
  });

  it('UIC-FIELD-1.12 publishes its density and keeps every part in a compact field', async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<TextField showRestoreButton />);
    expect(root(container)).toHaveAttribute('data-density', 'default');
    unmount();
    const view = render(
      <TextField
        showRestoreButton
        density="compact"
        labelLayout="label-colon-control"
        description="Pick one."
        options={{
          defaultValue: 'Stone',
          committedValue: 'Stone',
          validate: (value) =>
            value === 'Stone' ? { severity: 'error', message: 'Not a fruit.' } : null,
        }}
      />,
    );
    expect(root(view.container)).toHaveAttribute('data-density', 'compact');
    expectHooksMatchSpec(view.container, 'FIELD');
    const input = screen.getByRole('textbox', { name: 'Fruit' });
    const message = view.container.querySelector('.ui-field__message');
    expect(message).toHaveAttribute('aria-live', 'polite');
    expect(message).toHaveTextContent('Not a fruit.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await user.clear(input);
    await user.type(input, 'Pear');
    expect(message).toBeEmptyDOMElement();
    expect(root(view.container)).toHaveAttribute('data-dirty', 'true');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Restore Fruit' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('Stone');
  });

  it('UIC-FIELD-2.3 publishes dirty state while the value differs from the committed value', async () => {
    const user = userEvent.setup();
    const { container } = render(<TextField options={{ committedValue: 'Fig' }} />);
    expect(root(container)).not.toHaveAttribute('data-dirty');
    await user.type(screen.getByRole('textbox'), 's');
    expect(root(container)).toHaveAttribute('data-dirty', 'true');
    await user.keyboard('{Backspace}');
    expect(root(container)).not.toHaveAttribute('data-dirty');
  });

  it('UIC-FIELD-3.2 UIC-FIELD-3.3 publishes each status with its message and control ARIA', () => {
    const { container, rerender } = render(
      <TextField
        id="f"
        description="Any fruit"
        options={{ value: 'Kiwi', validate: validateFruit }}
      />,
    );
    const input = screen.getByRole('textbox');
    const message = container.querySelector('.ui-field__message');
    expect(root(container)).toHaveAttribute('data-validation', 'valid');
    expect(message).toBeEmptyDOMElement();
    expect(message).not.toHaveAttribute('data-severity');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).toHaveAttribute('aria-describedby', 'f-description');

    rerender(
      <TextField
        id="f"
        description="Any fruit"
        options={{ value: 'Stone', validate: validateFruit }}
      />,
    );
    expect(root(container)).toHaveAttribute('data-validation', 'invalid');
    expect(message).toHaveTextContent('Not a fruit.');
    expect(message).toHaveAttribute('data-severity', 'error');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-errormessage', 'f-message');
    expect(input).toHaveAttribute('aria-describedby', 'f-description f-message');
    expectHooksMatchSpec(container, 'FIELD');

    rerender(
      <TextField
        id="f"
        description="Any fruit"
        options={{ value: 'Lime', validate: validateFruit }}
      />,
    );
    expect(root(container)).toHaveAttribute('data-validation', 'warning');
    expect(message).toHaveAttribute('data-severity', 'warning');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-errormessage');
    expect(input).toHaveAccessibleDescription('Any fruit Very sour.');

    rerender(
      <TextField id="f" options={{ value: 'Kiwi', validate: validateFruit, isPending: true }} />,
    );
    expect(root(container)).toHaveAttribute('data-validation', 'pending');
    expect(message).toHaveTextContent('Validating');
    expect(message).not.toHaveAttribute('data-severity');
    expect(input).toHaveAttribute('aria-describedby', 'f-message');
    expectHooksMatchSpec(container, 'FIELD');
  });

  it('UIC-FIELD-3.6 renders the message from the validation and its issues', () => {
    const { container, rerender } = render(
      <TextField
        id="f"
        options={{ value: 'Plum!', validate: validateLength }}
        renderMessage={(validation, issues) => (
          <ul data-status={validation.status}>
            {issues.map((issue) => (
              <li key={issue.message}>
                {issue.validity === 'tooLong' ? 'Four letters at most.' : issue.message}
              </li>
            ))}
          </ul>
        )}
      />,
    );
    const message = container.querySelector('.ui-field__message');
    expect(message?.querySelector('ul')).toHaveAttribute('data-status', 'invalid');
    expect([...(message?.querySelectorAll('li') ?? [])].map((item) => item.textContent)).toEqual([
      'Four letters at most.',
      'Use capitals.',
    ]);
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription(
      'Four letters at most. Use capitals.',
    );
    rerender(
      <TextField
        id="f"
        options={{ value: 'Fig', validate: validateLength }}
        renderMessage={() => 'Unused'}
      />,
    );
    expect(message).toBeEmptyDOMElement();
  });

  it('UIC-FIELD-3.4 keeps one polite live region for the messages', async () => {
    const user = userEvent.setup();
    const { container } = render(<TextField options={{ isRequired: true, defaultValue: 'Fig' }} />);
    const region = container.querySelector('.ui-field__message');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveAttribute('aria-atomic', 'true');
    await user.clear(screen.getByRole('textbox'));
    expect(container.querySelector('.ui-field__message')).toBe(region);
    expect(region).toHaveTextContent('A value is required.');
  });

  it('UIC-FIELD-4.1 restores the committed value and keeps focus on the control', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TextField showRestoreButton options={{ committedValue: 'Fig' }} />,
    );
    const input = screen.getByRole('textbox');
    await user.type(input, 's');
    const restore = screen.getByRole('button', { name: 'Restore Fruit' });
    expect(restore).toHaveClass('ui-field-restore-button');
    expectHooksMatchSpec(container, 'FIELD');
    await user.click(restore);
    expect(input).toHaveValue('Fig');
    expect(input).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Restore Fruit' })).not.toBeInTheDocument();
  });

  it('UIC-FIELD-4.1 draws the restore button inside the control slot, after the control, only while dirty', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TextField showRestoreButton options={{ committedValue: 'Fig' }} />,
    );
    const slot = container.querySelector('.ui-field__control');
    expect(slot?.querySelector('.ui-field-restore-button')).toBeNull();
    await user.type(screen.getByRole('textbox'), 's');
    const restore = screen.getByRole('button', { name: 'Restore Fruit' });
    expect(restore.parentElement).toBe(slot);
    expect(slot?.lastElementChild).toBe(restore);
  });

  it('UIC-FIELD-4.1 UIC-FIELD-9.2 draws no restore button without showRestoreButton, and keeps Reset in the menu', async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(
      <FieldMenus>
        <Marked />
      </FieldMenus>,
    );
    const input = screen.getByRole('textbox');
    await user.type(input, 's');
    expect(root(container)).toHaveAttribute('data-dirty', 'true');
    expect(root(container)).not.toHaveAttribute('data-restore-button');
    expect(screen.queryByRole('button', { name: /^Restore/ })).not.toBeInTheDocument();
    await chooseFieldMenuItem(user, input, 'Reset');
    expect(input).toHaveValue('Fig');
    unmount();
    const view = render(<Marked showRestoreButton />);
    expect(root(view.container)).toHaveAttribute('data-restore-button', 'true');
    await user.type(screen.getByRole('textbox'), 's');
    expect(screen.getByRole('button', { name: 'Restore Fruit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore Fig' })).toBeInTheDocument();
  });

  it('UIC-FIELD-2.7 shows no dirty state or Restore for a plain input', async () => {
    const user = userEvent.setup();
    const { container } = render(<TextField options={{ tracksChanges: false }} />);
    await user.type(screen.getByRole('textbox'), 'Fig');
    expect(root(container)).not.toHaveAttribute('data-dirty');
    expect(screen.queryByRole('button', { name: 'Restore Fruit' })).not.toBeInTheDocument();
  });

  it('UIC-FIELD-4.1 UIC-SLOT-REGISTRY-1.2 moves keyboard focus to the control before the button leaves', async () => {
    const user = userEvent.setup();
    // The caller controls the committed value, so leaving the input keeps the field dirty.
    render(<TextField showRestoreButton options={{ committedValue: 'Fig' }} />);
    const input = screen.getByRole('textbox');
    await user.type(input, 's');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Restore Fruit' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('Fig');
    expect(input).toHaveFocus();
    act(() => input.blur());
  });

  it.each([
    ['a date', <DateTimeField key="date" label="Start" />],
    ['a slider', <NumberField key="slider" label="Start" display="slider" />],
    ['a range slider', <NumberField key="range" label="Start" display="slider" range />],
    ['a rating', <RatingField key="rating" label="Start" />],
    ['a segmented boolean', <BooleanField key="boolean" label="Start" variant="segmented" />],
    [
      'a choice group',
      <ChoiceGroup key="choice" label="Start">
        <Choice value="a">A</Choice>
        <Choice value="b">B</Choice>
      </ChoiceGroup>,
    ],
    ['a text', <TextField key="text" label="Start" />],
  ])(
    'UIC-FIELD-1.1 focuses the control of %s field by a press on its label',
    async (_name, field) => {
      const user = userEvent.setup();
      const { container } = render(field);
      const label = screen.getByText('Start', { selector: 'label, label *' });
      await user.click(label);
      const focused = document.activeElement;
      expect(focused).not.toBe(document.body);
      expect(root(container)).toContainElement(htmlElement(focused));
      // A press on the label only focuses: it picks nothing.
      expect(root(container)).not.toHaveAttribute('data-changed');
      expect(container.querySelector(':checked')).toBeNull();
    },
  );

  it('UIC-FIELD-1.1 leaves focus alone when the label of a disabled group is pressed', async () => {
    const user = userEvent.setup();
    render(<RatingField label="Start" isDisabled />);
    await user.click(screen.getByText('Start', { selector: 'label, label *' }));
    expect(document.body).toHaveFocus();
  });
});
