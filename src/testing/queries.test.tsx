import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { elementOf } from '../../test/elements.js';
import { appleAndPear } from '../../test/option-fixtures.js';
import { ComboboxField } from '../components/combobox/combobox.js';
import { FileField } from '../components/file-field/file-field.js';
import { SelectField } from '../components/select-field/select-field.js';
import { getFieldDescription, getFieldError, getHookElement } from './index.js';

describe('testing queries', () => {
  it('UIC-TESTING-3.1 finds a root or slot hook element and names a missing one', () => {
    const { container } = render(
      <SelectField label="Fruit" options={appleAndPear} defaultValue="apple" />,
    );
    const root = getHookElement(container, 'select-field');
    expect(root).toHaveClass('ui-select-field');
    expect(getHookElement(root, 'select-field')).toBe(root);
    expect(getHookElement(root, 'select-field', 'trigger')).toBe(
      screen.getByRole('button', { name: 'Apple Fruit' }),
    );
    expect(() => getHookElement(root, 'select-field', 'chips')).toThrow(
      'No element with the hook class ui-select-field__chips is rendered.',
    );
  });

  it('UIC-TESTING-3.2 reads the description a host gave before a note the control writes', () => {
    const { container, rerender } = render(
      <FileField label="File" description="PDF up to 5 MB" onSelect={() => {}} />,
    );
    const field = getHookElement(container, 'file-field');
    expect(getFieldDescription(field)).toBe('PDF up to 5 MB');
    rerender(<FileField label="File" onSelect={() => {}} />);
    expect(getFieldDescription(field)).toBe('One file');
  });

  it('UIC-TESTING-3.2 reads the error and description a field control announces', () => {
    const { container, rerender } = render(
      <SelectField label="Fruit" options={appleAndPear} description="Pick one." isRequired />,
    );
    const field = getHookElement(container, 'select-field');
    expect(getFieldError(field)).toBe('A value is required.');
    expect(getFieldDescription(field)).toBe('Pick one.');
    rerender(<SelectField label="Fruit" options={appleAndPear} defaultValue="pear" />);
    expect(getFieldError(field)).toBeNull();
    expect(getFieldDescription(field)).toBeNull();
  });

  it('UIC-TESTING-3.2 skips warnings and reads a combobox from its input', () => {
    const { rerender } = render(
      <SelectField
        label="Fruit"
        options={appleAndPear}
        defaultValue="pear"
        validate={() => ({ severity: 'warning', message: 'Pears are seasonal.' })}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Pear Fruit' });
    expect(getFieldError(trigger)).toBeNull();
    rerender(
      <ComboboxField
        label="Fruit"
        description="Type a fruit."
        errorMessage="Choose a fruit."
        defaultItems={appleAndPear}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    expect(getFieldError(input)).toBe('Choose a fruit.');
    expect(getFieldDescription(input)).toBe('Type a fruit.');
  });
});

describe('testing queries in a shadow root', () => {
  it('UIC-TESTING-3.2 reads the messages a control in a shadow root names in its own tree', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<input aria-describedby="hint problem"><p id="hint" class="ui-field__description">Pick one.</p><p id="problem" class="ui-field__message">Required.</p>';
    // Elements with the same IDs in the document are another tree's.
    document.body.insertAdjacentHTML(
      'beforeend',
      '<p id="hint" class="ui-field__description">Page hint</p><p id="problem" class="ui-field__message">Page error</p>',
    );
    const input = elementOf(shadow.querySelector('input'), 'HTMLInputElement');
    expect(getFieldError(input)).toBe('Required.');
    expect(getFieldDescription(input)).toBe('Pick one.');
    const light = document.createElement('input');
    document.body.append(light);
    light.setAttribute('aria-describedby', 'problem');
    expect(getFieldError(light)).toBe('Page error');
    document.body.replaceChildren();
  });
});
