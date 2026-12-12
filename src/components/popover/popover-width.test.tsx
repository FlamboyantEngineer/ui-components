import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, type RefObject } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { resizeEntry, ResizeObserverStub } from '../../../test/observers.js';
import { requireDefined } from '../../utils/require-defined.js';
import { Button } from '../button/button.js';
import { Popover, PopoverTrigger } from './popover.js';

afterEach(() => vi.unstubAllGlobals());

function watchBorderBoxes() {
  const observed = new Map<Element, ResizeObserverStub>();
  vi.stubGlobal(
    'ResizeObserver',
    class extends ResizeObserverStub {
      override observe(target: Element, options?: ResizeObserverOptions) {
        if (options?.box === 'border-box') observed.set(target, this);
      }
      override unobserve(target: Element) {
        if (observed.get(target) === this) observed.delete(target);
      }
      override disconnect() {
        for (const target of observed.keys()) this.unobserve(target);
      }
    },
  );
  function resize(anchor: Element, width: number) {
    const observer = requireDefined(observed.get(anchor));
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, 32));
    const entry = resizeEntry(anchor, { width: 140 }, { width });
    act(() => observer.callback([entry], observer));
  }
  return { observed, resize };
}

function Page({ anchor }: { anchor?: RefObject<Element | null> }) {
  return (
    <PopoverTrigger>
      <Button>Show</Button>
      <Popover title="Filters" matchTriggerWidth triggerRef={anchor}>
        <input aria-label="City" />
      </Popover>
    </PopoverTrigger>
  );
}

describe('Matching the anchor width', () => {
  it('UIC-POPOVER-1.6 tracks padding changes to a trigger only while open', async () => {
    const user = userEvent.setup();
    const { observed, resize } = watchBorderBoxes();
    render(<Page />);
    const trigger = screen.getByRole('button', { name: 'Show' });
    expect(observed.has(trigger)).toBe(false);
    await user.click(trigger);
    const panel = htmlElement(document.querySelector('.ui-popover'));
    resize(trigger, 160);
    expect(panel.style.getPropertyValue('--trigger-width')).toBe('160px');
    resize(trigger, 200);
    expect(panel.style.getPropertyValue('--trigger-width')).toBe('200px');
    await user.keyboard('{Escape}');
    expect(observed.has(trigger)).toBe(false);
  });

  it('UIC-POPOVER-1.6 moves observation to the replacement under the same ref without losing a draft', async () => {
    const user = userEvent.setup();
    const { observed, resize } = watchBorderBoxes();
    const anchor = createRef<HTMLDivElement>();
    const { rerender } = render(
      <div key="one" ref={anchor}>
        Anchor 1
      </div>,
    );
    render(<Page anchor={anchor} />);
    const first = screen.getByText('Anchor 1');
    await user.click(screen.getByRole('button', { name: 'Show' }));
    const draft = screen.getByRole('textbox', { name: 'City' });
    const panel = htmlElement(draft.closest('.ui-popover'));
    resize(first, 176);
    await user.type(draft, 'Lisbon');
    rerender(
      <div key="two" ref={anchor}>
        Anchor 2
      </div>,
    );
    resize(first, 0);
    expect(observed.has(first)).toBe(false);
    resize(screen.getByText('Anchor 2'), 258);
    expect(panel.style.getPropertyValue('--trigger-width')).toBe('258px');
    expect(draft).toHaveFocus();
    expect(draft).toHaveValue('Lisbon');
  });
});
