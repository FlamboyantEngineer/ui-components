import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResizeObserverStub } from '../../test/observers.js';
import { boxRect } from '../../test/rects.js';
import { isElement } from './is-element.js';
import { useFocusKeptInView } from './use-focus-kept-in-view.js';

class FakeObserver extends ResizeObserverStub {
  static latest: FakeObserver | null = null;
  constructor(callback: ResizeObserverCallback) {
    super(callback);
    FakeObserver.latest = this;
  }
  report() {
    this.callback([], this);
  }
}

const scrollIntoView = vi.fn();
const original = Element.prototype.scrollIntoView;

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeObserver);
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.unstubAllGlobals();
  Element.prototype.scrollIntoView = original;
  scrollIntoView.mockClear();
  FakeObserver.latest = null;
});

function Scroller({ isActive = true }: { isActive?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusKeptInView(ref, isActive);
  return (
    <>
      <div ref={ref} role="region" aria-label="Rows">
        <div>
          <button type="button">Summary</button>
        </div>
      </div>
      <button type="button">Outside</button>
    </>
  );
}

/** Waits for `count` animation frames. */
const frames = async (count: number) => {
  for (let frame = 0; frame < count; frame += 1)
    await new Promise((done) => {
      requestAnimationFrame(done);
    });
};
const resize = () => FakeObserver.latest?.report();
const revealed = () => {
  const element: unknown = scrollIntoView.mock.contexts.at(-1);
  return isElement(element) ? element : undefined;
};

describe('useFocusKeptInView', () => {
  it('UIC-TABLE-7.5 reveals the focused cell again when measured rows change the content size', async () => {
    const user = userEvent.setup();
    render(<Scroller />);
    await user.click(screen.getByRole('button', { name: 'Summary' }));
    resize();
    expect(revealed()).toBe(screen.getByRole('button', { name: 'Summary' }));
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('UIC-TABLE-7.5 leaves the scroll to the reader after a hand scroll or once focus leaves', async () => {
    const user = userEvent.setup();
    render(<Scroller />);
    const summary = screen.getByRole('button', { name: 'Summary' });
    await user.click(summary);
    fireEvent.wheel(screen.getByRole('region', { name: 'Rows' }));
    resize();
    expect(scrollIntoView).not.toHaveBeenCalled();
    summary.focus();
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    resize();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-7.5 leaves the scroll to code that scrolls the rows after the focus move settled', async () => {
    const user = userEvent.setup();
    render(<Scroller />);
    await user.click(screen.getByRole('button', { name: 'Summary' }));
    await frames(3);
    const rows = screen.getByRole('region', { name: 'Rows' });
    rows.scrollTop = 200;
    fireEvent.scroll(rows);
    resize();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-7.5 keeps the focused cell when a shorter content moves the scroll offset', async () => {
    const user = userEvent.setup();
    render(<Scroller />);
    const rows = screen.getByRole('region', { name: 'Rows' });
    const height = vi.spyOn(rows, 'scrollHeight', 'get').mockReturnValue(1000);
    rows.scrollTop = 800;
    const summary = screen.getByRole('button', { name: 'Summary' });
    await user.click(summary);
    await frames(3);
    // The rows measure shorter than their estimate, and the browser clamps the offset.
    height.mockReturnValue(940);
    rows.scrollTop = 740;
    fireEvent.scroll(rows);
    resize();
    expect(revealed()).toBe(summary);
  });

  it('UIC-TABLE-7.5 leaves the scroll to the reader who scrolls the page around the rows', async () => {
    const user = userEvent.setup();
    render(<Scroller />);
    await user.click(screen.getByRole('button', { name: 'Summary' }));
    await frames(3);
    const rows = screen.getByRole('region', { name: 'Rows' });
    vi.spyOn(rows, 'getBoundingClientRect').mockReturnValue(boxRect({ top: -500 }));
    fireEvent.scroll(document);
    resize();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('UIC-TABLE-7.5 does nothing for a table that does not measure its rows', async () => {
    const user = userEvent.setup();
    render(<Scroller isActive={false} />);
    await user.click(screen.getByRole('button', { name: 'Summary' }));
    expect(FakeObserver.latest).toBeNull();
  });
});
