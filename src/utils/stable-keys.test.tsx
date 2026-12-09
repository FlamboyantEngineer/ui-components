import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { assignOccurrenceKeys, keepKeyedValues, toOccurrenceKey } from './stable-keys.js';

function Entry({ label }: { label: string }) {
  const [ticks, setTicks] = useState(0);
  return (
    <button type="button" onClick={() => setTicks((value) => value + 1)}>
      {label} {ticks}
    </button>
  );
}

function List({ values }: { values: string[] }) {
  return (
    <>
      {assignOccurrenceKeys(values, (value) => value).map(({ key, value }) => (
        <Entry key={key} label={value} />
      ))}
    </>
  );
}

describe('assignOccurrenceKeys', () => {
  it('UIC-STABLE-KEYS-1.1 keys values by identity and occurrence without changing the input', () => {
    const fruit = Object.freeze(['apple', 'pear', 'apple', 'plum', 'apple']);
    expect(assignOccurrenceKeys(fruit, (value) => value)).toEqual([
      { key: 'apple:0', value: 'apple' },
      { key: 'pear:0', value: 'pear' },
      { key: 'apple:1', value: 'apple' },
      { key: 'plum:0', value: 'plum' },
      { key: 'apple:2', value: 'apple' },
    ]);
    expect(fruit).toEqual(['apple', 'pear', 'apple', 'plum', 'apple']);
    const people = [{ name: 'Ada' }, { name: 'Grace' }];
    const keyed = assignOccurrenceKeys(people, (person) => person.name);
    expect(keyed.map((entry) => entry.key)).toEqual(['Ada:0', 'Grace:0']);
    expect(keyed[0]?.value).toBe(people[0]);
    expect(assignOccurrenceKeys([], String)).toEqual([]);
  });

  it('UIC-STABLE-KEYS-1.1 names the key of a given occurrence as assignOccurrenceKeys does', () => {
    const keyed = assignOccurrenceKeys(['apple', 'apple'], (value) => value);
    expect(keyed.map((entry) => entry.key)).toEqual([
      toOccurrenceKey('apple', 0),
      toOccurrenceKey('apple', 1),
    ]);
  });

  it('UIC-STABLE-KEYS-1.2 keeps entry state when other entries are inserted or removed', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<List values={['pear', 'plum']} />);
    await user.click(screen.getByRole('button', { name: 'plum 0' }));
    rerender(<List values={['apple', 'pear', 'plum']} />);
    expect(screen.getByRole('button', { name: 'plum 1' })).toBeInTheDocument();
    rerender(<List values={['plum']} />);
    expect(screen.getByRole('button', { name: 'plum 1' })).toBeInTheDocument();
  });
});

describe('keepKeyedValues', () => {
  it('UIC-STABLE-KEYS-1.3 keeps the earlier entry of an unchanged key and value', () => {
    const before = assignOccurrenceKeys(['apple', 'pear'], (value) => value);
    const after = keepKeyedValues(
      assignOccurrenceKeys(['apple', 'plum', 'pear'], (value) => value),
      before,
    );
    expect(after.map((entry) => entry.key)).toEqual(['apple:0', 'plum:0', 'pear:0']);
    expect(after[0]).toBe(before[0]);
    expect(after[2]).toBe(before[1]);
  });

  it('UIC-STABLE-KEYS-1.3 gives a new entry when the value under a key changed', () => {
    const first = { id: 'a', size: 1 };
    const before = assignOccurrenceKeys([first], (value) => value.id);
    const after = keepKeyedValues(
      assignOccurrenceKeys([{ id: 'a', size: 2 }], (value) => value.id),
      before,
    );
    expect(after[0]).not.toBe(before[0]);
    expect(after[0]?.value.size).toBe(2);
  });
});
