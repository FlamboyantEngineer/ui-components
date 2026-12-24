import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { resizeEntry, ResizeObserverStub } from '../../test/observers.js';
import { requireDefined } from './require-defined.js';
import { useRoomGrowth } from './use-room-growth.js';

/** Records the watched boxes; `report` gives those named by `data-box` their new widths. */
function installBoxes() {
  const observed = new Set<Element>();
  const observers: ResizeObserverStub[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class extends ResizeObserverStub {
      constructor(callback: ResizeObserverCallback) {
        super(callback);
        observers.push(this);
      }

      override observe(target: Element): void {
        observed.add(target);
      }

      override disconnect(): void {
        observed.clear();
      }
    },
  );
  const report = (widths: Partial<Record<string, number>>) => {
    const observer = requireDefined(observers.at(-1));
    const entries = [...observed].flatMap((target) => {
      const width = widths[target.getAttribute('data-box') ?? ''];
      return width === undefined ? [] : [resizeEntry(target, { width })];
    });
    act(() => observer.callback(entries, observer));
  };
  return { observed, report };
}

function Fixture({ isActive, onGrow }: { isActive: boolean; onGrow: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useRoomGrowth(() => ref.current, { isActive, onGrow });
  return (
    <div data-box="outer">
      <div data-box="inner" ref={ref} />
    </div>
  );
}

describe('useRoomGrowth', () => {
  it('UIC-SEGMENTED-CHOICE-1.10 UIC-MESSAGE-COMPOSER-6.4 reports room around an element that keeps its width', () => {
    const boxes = installBoxes();
    const onGrow = vi.fn();
    render(<Fixture isActive onGrow={onGrow} />);
    boxes.report({ outer: 200, inner: 100 });
    expect(onGrow).not.toHaveBeenCalled();
    // Narrower, or wider together with the element: it knows its own room.
    boxes.report({ outer: 150 });
    boxes.report({ outer: 180, inner: 130 });
    expect(onGrow).not.toHaveBeenCalled();
    boxes.report({ outer: 300 });
    expect(onGrow).toHaveBeenCalledTimes(1);
  });

  it('UIC-SEGMENTED-CHOICE-1.10 UIC-MESSAGE-COMPOSER-6.4 counts room that grew before the first report', () => {
    const boxes = installBoxes();
    const onGrow = vi.fn();
    // jsdom lays every box out 0 wide when watching starts; the outer box has grown by the first report.
    render(<Fixture isActive onGrow={onGrow} />);
    boxes.report({ outer: 300, inner: 0 });
    expect(onGrow).toHaveBeenCalledTimes(1);
  });

  it('UIC-SEGMENTED-CHOICE-1.10 UIC-MESSAGE-COMPOSER-6.4 watches nothing while inactive', () => {
    const boxes = installBoxes();
    const { rerender } = render(<Fixture isActive onGrow={() => {}} />);
    expect(boxes.observed.size).toBeGreaterThan(0);
    rerender(<Fixture isActive={false} onGrow={() => {}} />);
    expect(boxes.observed.size).toBe(0);
  });
});
