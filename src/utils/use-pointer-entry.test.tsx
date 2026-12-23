import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { DOMAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { getInteractionModality, setInteractionModality } from '../primitives/index.js';
import { usePointerEntry } from './use-pointer-entry.js';

function Trigger({
  props,
  isDisabled = false,
}: {
  props: DOMAttributes<Element>;
  isDisabled?: boolean;
}) {
  return (
    <button type="button" {...usePointerEntry(props, isDisabled)}>
      Preview
    </button>
  );
}

// React Aria reads the input modality from its document listeners, so every pointer move a test
// makes sets it to `pointer`, as a real one does. A trigger that appears under a still pointer (a
// layout change, a keyboard scroll) gets its pointer enter without any movement, which user-event
// cannot produce: those tests dispatch the boundary and move events themselves (T9).

/** A pointer enter with no movement, as a layout change under a still pointer sends. */
function enterWithoutMovement(target: Element) {
  // eslint-disable-next-line testing-library/prefer-user-event -- a pointer enter that layout causes, with no movement
  fireEvent.pointerOver(target, { pointerType: 'mouse' });
}

/** A real pointer move over `target`, which React Aria counts as pointer input. */
function moveOver(target: Element) {
  // eslint-disable-next-line testing-library/prefer-user-event -- the move after an enter without movement, so no second enter
  fireEvent.pointerMove(target, { pointerType: 'mouse' });
}

describe('initial pointer entry', () => {
  // Before any input the modality is unknown, which the hook treats as it treats these two; React
  // Aria offers no way back to unknown, so only these are set (T12).
  it.each(['keyboard', 'virtual'] as const)(
    'UIC-HOVER-CARD-1.2 UIC-TOOLTIP-1.2 continues a %s entry only on real pointer movement',
    (modality) => {
      setInteractionModality(modality);
      expect(getInteractionModality()).toBe(modality);
      const onPointerEnter = vi.fn();
      const onPointerMove = vi.fn();
      render(<Trigger props={{ onPointerEnter, onPointerMove }} />);
      const trigger = screen.getByRole('button', { name: 'Preview' });
      enterWithoutMovement(trigger);
      expect(onPointerEnter).not.toHaveBeenCalled();
      moveOver(trigger);
      expect(getInteractionModality()).toBe('pointer');
      expect(onPointerEnter).toHaveBeenCalledOnce();
      expect(onPointerEnter.mock.calls[0]?.[0]).toHaveProperty('type', 'pointermove');
      moveOver(trigger);
      expect(onPointerEnter).toHaveBeenCalledOnce();
      expect(onPointerMove).toHaveBeenCalledTimes(2);
    },
  );

  it.each(['leave', 'blur', 'disable', 'unmount'] as const)(
    'UIC-HOVER-CARD-1.2 UIC-TOOLTIP-1.2 cancels a pending entry on %s',
    async (cancel) => {
      const user = userEvent.setup();
      const onPointerEnter = vi.fn();
      const props = { onPointerEnter };
      const { rerender, unmount } = render(<Trigger props={props} />);
      const trigger = screen.getByRole('button', { name: 'Preview' });
      await user.tab();
      expect(getInteractionModality()).toBe('keyboard');
      enterWithoutMovement(trigger);
      expect(onPointerEnter).not.toHaveBeenCalled();
      // eslint-disable-next-line testing-library/prefer-user-event -- the pointer leaves the trigger it entered without movement
      if (cancel === 'leave') fireEvent.pointerOut(trigger, { pointerType: 'mouse' });
      if (cancel === 'blur') await user.tab();
      if (cancel === 'disable') rerender(<Trigger props={props} isDisabled />);
      if (cancel === 'unmount') unmount();
      moveOver(cancel === 'leave' || cancel === 'unmount' ? document.body : trigger);
      expect(onPointerEnter).not.toHaveBeenCalled();
    },
  );

  it('UIC-HOVER-CARD-1.2 leaves established pointer and touch entries to React Aria', async () => {
    const user = userEvent.setup();
    setInteractionModality('pointer');
    const onPointerEnter = vi.fn();
    render(<Trigger props={{ onPointerEnter }} />);
    const trigger = screen.getByRole('button', { name: 'Preview' });
    await user.pointer({ target: trigger, coords: { x: 20, y: 10 } });
    await user.pointer({ target: trigger, coords: { x: 21, y: 10 } });
    expect(onPointerEnter).toHaveBeenCalledOnce();
    await user.unhover(trigger);
    setInteractionModality('keyboard');
    await user.pointer({ keys: '[TouchA>]', target: trigger });
    expect(onPointerEnter).toHaveBeenCalledTimes(2);
    await user.pointer({ keys: '[/TouchA]' });
  });
});
