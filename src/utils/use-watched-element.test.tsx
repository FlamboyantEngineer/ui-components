import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useWatchedElement } from './use-watched-element.js';

const one = ['one'];
const two = ['two'];

const stop = vi.fn<(id: string) => void>();
const start = vi.fn((element: Element) => () => stop(element.id));

function Watcher({ id, columns = one }: { id: string | null; columns?: readonly string[] }) {
  useWatchedElement(() => (id === null ? null : document.getElementById(id)), start, columns);
  return (
    <>
      <p id="a" />
      <p id="b" />
    </>
  );
}

it('UIC-TABLE-4.5 watches an element once until the element or the key changes, and stops on unmount', () => {
  const { rerender, unmount } = render(<Watcher id="a" />);
  rerender(<Watcher id="a" />);
  expect(start).toHaveBeenCalledTimes(1);
  rerender(<Watcher id="b" />);
  expect(stop).toHaveBeenLastCalledWith('a');
  expect(start).toHaveBeenCalledTimes(2);
  rerender(<Watcher id="b" columns={two} />);
  expect(stop).toHaveBeenLastCalledWith('b');
  expect(start).toHaveBeenCalledTimes(3);
  rerender(<Watcher id={null} columns={two} />);
  expect(stop).toHaveBeenCalledTimes(3);
  rerender(<Watcher id="a" columns={two} />);
  unmount();
  expect(stop).toHaveBeenCalledTimes(4);
});
