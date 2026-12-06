import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { memoizeCollection } from './memoize-collection.js';

function setup() {
  const onRender = vi.fn();
  const Keys = memoizeCollection(function Keys(props: {
    keys: readonly string[];
    selected?: Set<string>;
    label?: string;
  }) {
    onRender();
    return <p>{[props.label, ...props.keys, ...(props.selected ?? [])].join(' ')}</p>;
  });
  return { Keys, onRender };
}

describe('memoizeCollection (UIC-COMPOSITION-4.1)', () => {
  it('renders nothing again for the same props', () => {
    const { Keys, onRender } = setup();
    const keys = ['a'];
    const { rerender } = render(<Keys keys={keys} label="x" />);
    rerender(<Keys keys={keys} label="x" />);
    rerender(<Keys keys={keys} label="x" />);
    expect(onRender).toHaveBeenCalledTimes(1);
  });

  it('renders again for a changed, added or removed prop', () => {
    const { Keys, onRender } = setup();
    const keys = ['a'];
    const { rerender } = render(<Keys keys={keys} label="x" />);
    rerender(<Keys keys={keys} label="y" />);
    rerender(<Keys keys={keys} />);
    rerender(<Keys keys={['a']} />);
    expect(onRender).toHaveBeenCalledTimes(4);
  });

  it('follows an array or Set changed in place', () => {
    const { Keys, onRender } = setup();
    const keys = ['a'];
    const selected = new Set(['s']);
    const { rerender } = render(<Keys keys={keys} selected={selected} />);
    keys.push('b');
    rerender(<Keys keys={keys} selected={selected} />);
    expect(screen.getByText('a b s')).toBeInTheDocument();
    selected.add('t');
    rerender(<Keys keys={keys} selected={selected} />);
    expect(screen.getByText('a b s t')).toBeInTheDocument();
    rerender(<Keys keys={keys} selected={selected} />);
    expect(onRender).toHaveBeenCalledTimes(3);
  });
});
