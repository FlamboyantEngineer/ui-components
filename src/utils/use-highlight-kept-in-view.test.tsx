import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResizeObserverStub } from '../../test/observers.js';
import { useHighlightKeptInView } from './use-highlight-kept-in-view.js';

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

function List({ isActive = true }: { isActive?: boolean }) {
  const ref = useHighlightKeptInView(isActive);
  return (
    <>
      <input aria-label="Filter" />
      <div ref={ref} role="listbox" aria-label="Rows">
        <div role="presentation">
          <div role="option" aria-selected={false}>
            First
          </div>
          <div role="option" aria-selected={false} data-focused="true">
            Second
          </div>
        </div>
      </div>
    </>
  );
}

const resize = () => FakeObserver.latest?.report();

describe('useHighlightKeptInView', () => {
  it('UIC-SELECT-FIELD-7.3 UIC-COMBOBOX-4.1 reveals the highlighted option as rows are measured', () => {
    render(<List />);
    resize();
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' });
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByRole('option', { name: 'Second' }));
  });

  it('UIC-SELECT-FIELD-7.3 leaves the scroll to the reader after a hand scroll until the next key', async () => {
    const user = userEvent.setup();
    render(<List />);
    fireEvent.wheel(screen.getByRole('listbox'));
    resize();
    expect(scrollIntoView).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox'), 'a');
    resize();
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it('UIC-SELECT-FIELD-7.3 watches nothing for a list that draws every row', () => {
    render(<List isActive={false} />);
    expect(FakeObserver.latest).toBeNull();
  });
});
