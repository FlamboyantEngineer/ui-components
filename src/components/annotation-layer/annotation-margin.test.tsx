import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Key } from '../../core/props.js';
import { toAnchorTop } from './anchor-geometry.js';
import { AnnotationContext } from './annotation-context.js';
import { AnnotationMargin } from './annotation-margin.js';

const rectAt = (top: number) => [{ top, left: 0, width: 10, height: 10 }];

/**
 * A margin over two annotations whose cards each hold a note button, a reply box and a menu button
 * that opens a portal menu.
 */
function MenuCards({
  clearsCurrentOnBlur,
  onNote,
}: {
  clearsCurrentOnBlur?: boolean;
  /** Called with the note button's name when it is clicked. */
  onNote?: (name: string) => void;
}) {
  const [currentKey, setCurrentKey] = useState<Key | null>(null);
  const [menuFor, setMenuFor] = useState<Key | null>(null);
  const anchors = ['first', 'second'].map((id, index) => ({
    annotation: { id },
    rects: rectAt(index * 40),
    top: index * 40,
  }));
  return (
    <>
      <AnnotationContext value={{ anchors, currentKey, setCurrentKey, layer: null }}>
        <AnnotationMargin
          clearsCurrentOnBlur={clearsCurrentOnBlur}
          renderCard={(annotation, { isCurrent }) => (
            <>
              <button type="button" onClick={(event) => onNote?.(event.currentTarget.textContent)}>
                Note {annotation.id}
                {isCurrent ? ' (current)' : ''}
              </button>
              <input aria-label={`Reply to ${annotation.id}`} aria-haspopup="listbox" />
              <button type="button" aria-haspopup="menu" onClick={() => setMenuFor(annotation.id)}>
                More for {annotation.id}
              </button>
              {menuFor === annotation.id
                ? createPortal(
                    <div role="menu" aria-label="Actions">
                      <button type="button" role="menuitem" autoFocus>
                        Edit
                      </button>
                    </div>,
                    document.body,
                  )
                : null}
            </>
          )}
        />
      </AnnotationContext>
      <button type="button">Outside</button>
      <output>{String(currentKey)}</output>
    </>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

const rect = (top: number) => [{ top, left: 0, width: 10, height: 10 }];

describe('AnnotationMargin', () => {
  it('UIC-ANNOTATION-LAYER-2.10 opens a card menu without making the card current', async () => {
    const user = userEvent.setup();
    render(<MenuCards />);
    await user.click(screen.getByRole('button', { name: 'More for second' }));
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('null');
    await user.click(screen.getByRole('button', { name: 'Note second' }));
    expect(screen.getByRole('status')).toHaveTextContent('second');
  });

  it('UIC-ANNOTATION-LAYER-2.10 makes the card current when focus enters a text box that offers completions', async () => {
    const user = userEvent.setup();
    render(<MenuCards />);
    await user.click(screen.getByRole('textbox', { name: 'Reply to second' }));
    expect(screen.getByRole('status')).toHaveTextContent('second');
  });

  it('UIC-ANNOTATION-LAYER-2.11 activates a pressed card only once the press is released and its click has run', async () => {
    const user = userEvent.setup();
    const clicks: string[] = [];
    render(<MenuCards onNote={(name) => clicks.push(name)} />);
    const note = screen.getByRole('button', { name: 'Note second' });
    await user.pointer({ keys: '[MouseLeft>]', target: note });
    expect(note).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('null');
    await user.pointer({ keys: '[/MouseLeft]', target: note });
    // The control acted while its card was still where it was pressed, inactive.
    expect(clicks).toEqual(['Note second']);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('second'));
  });

  it('UIC-ANNOTATION-LAYER-2.11 leaves a pressed card inactive when its control sends focus elsewhere', async () => {
    const user = userEvent.setup();
    render(<MenuCards onNote={() => screen.getByRole('button', { name: 'Outside' }).focus()} />);
    await user.click(screen.getByRole('button', { name: 'Note second' }));
    await act(
      () =>
        new Promise((resolve) => {
          setTimeout(resolve, 10);
        }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('null');
  });

  it('UIC-ANNOTATION-LAYER-2.11 activates a card at once when focus comes from the keyboard', () => {
    render(<MenuCards />);
    act(() => {
      screen.getByRole('button', { name: 'Note second' }).focus();
    });
    expect(screen.getByRole('status')).toHaveTextContent('second');
  });

  it('UIC-ANNOTATION-LAYER-2.9 makes no annotation current once focus leaves the margin, with clearsCurrentOnBlur', async () => {
    const user = userEvent.setup();
    render(<MenuCards clearsCurrentOnBlur />);
    await user.click(screen.getByRole('button', { name: 'Note first' }));
    expect(screen.getByRole('status')).toHaveTextContent('first');
    await user.click(screen.getByRole('button', { name: 'More for first' }));
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Note first (current)' }));
    expect(screen.getByRole('status')).toHaveTextContent('first');
    await user.click(screen.getByRole('button', { name: 'Outside' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('null'));
  });

  it('UIC-ANNOTATION-LAYER-2.9 cancels a pending blur clear when the host disables it', () => {
    vi.useFakeTimers();
    const { rerender } = render(<MenuCards clearsCurrentOnBlur />);
    act(() => {
      screen.getByRole('button', { name: 'Note first' }).focus();
    });
    act(() => {
      screen.getByRole('button', { name: 'Outside' }).focus();
    });
    rerender(<MenuCards clearsCurrentOnBlur={false} />);
    act(() => {
      vi.runOnlyPendingTimers();
    });
    expect(screen.getByRole('status')).toHaveTextContent('first');
  });

  it('UIC-ANNOTATION-LAYER-2.2 finds the first anchor line in a large set of rectangles', () => {
    const rects = Array.from({ length: 200_000 }, (_, index) => ({
      top: 200_000 - index,
      left: 0,
      width: 10,
      height: 1,
    }));
    render(
      <AnnotationContext
        value={{
          anchors: [{ annotation: { id: 'note' }, rects, top: toAnchorTop(rects) }],
          currentKey: null,
          setCurrentKey: () => {},
          layer: null,
        }}
      >
        <AnnotationMargin renderCard={() => 'Note'} />
      </AnnotationContext>,
    );
    const card = screen.getByRole('listitem');
    expect(card).toHaveTextContent('Note');
    expect(card.style.top).toBe('1px');
  });

  it.each(['cards', 'icons'] as const)(
    'UIC-ANNOTATION-LAYER-2.7 starts each %s entry where getInlineOffset places it',
    (presentation) => {
      const anchors = [
        { annotation: { id: 'first' }, rects: rect(0), top: 0 },
        { annotation: { id: 'second' }, rects: rect(40), top: 40 },
      ];
      render(
        <AnnotationContext
          value={{ anchors, currentKey: null, setCurrentKey: () => {}, layer: null }}
        >
          <AnnotationMargin
            presentation={presentation}
            getInlineOffset={(annotation) => (annotation.id === 'second' ? -24 : undefined)}
            renderCard={() => 'Note'}
          />
        </AnnotationContext>,
      );
      const [first, second] = screen.getAllByRole('listitem');
      expect(first?.style.insetInlineStart).toBe('');
      expect(second?.style.insetInlineStart).toBe('-24px');
      expect(second?.style.top).toBe('40px');
    },
  );
});
