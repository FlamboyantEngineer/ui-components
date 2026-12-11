import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Choice, ChoiceGroup } from './choice-group.js';

describe('ChoiceGroup on the server', () => {
  it('UIC-CHOICE-GROUP-3.3 renders select-all enabled and partly ticked from the value', () => {
    const template = document.createElement('template');
    template.innerHTML = renderToString(
      <ChoiceGroup
        label="Toppings"
        selectionMode="multiple"
        selectAllLabel="All"
        defaultValue={['a']}
      >
        <Choice value="a">A</Choice>
        <Choice value="b">B</Choice>
      </ChoiceGroup>,
    );
    const all = template.content.querySelector<HTMLInputElement>(
      '.ui-choice-group__select-all input',
    );
    expect(all).not.toBeNull();
    expect(all?.disabled).toBe(false);
    expect(all?.closest('[data-indeterminate]')).not.toBeNull();
  });
});
