import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { memo, useCallback, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { countCommits, totalDrawn } from '../../../test/render-counts.js';
import { TextField } from '../text-field/text-field.js';
import { Form } from './form.js';

const names = Array.from({ length: 30 }, (_, index) => `field${index}`);

const Row = memo(function Row({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (name: string, value: string) => void;
}) {
  return (
    <TextField label={name} name={name} value={value} onChange={(next) => onChange(name, next)} />
  );
});

/** A form whose values live in the parent, each field in a row the host memoized. */
function Host() {
  const [values, setValues] = useState<Record<string, string>>({});
  const change = useCallback(
    (name: string, value: string) => setValues((current) => ({ ...current, [name]: value })),
    [],
  );
  return (
    <Form aria-label="Many">
      {names.map((name) => (
        <Row key={name} name={name} value={values[name] ?? ''} onChange={change} />
      ))}
    </Form>
  );
}

describe('Form render cost', () => {
  it('UIC-FORM-1.1 draws only the field being typed in when the parent renders', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const first = screen.getByRole('textbox', { name: 'field0' });
    await user.click(first);
    await user.keyboard('a');
    const typing = await countCommits(() => user.keyboard('b'));
    expect(first).toHaveValue('ab');
    // Every field drew on each key before: 227 components for 30 fields, 2,117 for 300.
    expect(typing.drawn.TextField).toBeLessThanOrEqual(2);
    expect(totalDrawn(typing)).toBeLessThan(40);
  });
});
