import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { elementOf, htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { Badge } from '../badge/badge.js';
import { CopyButton } from '../copy-button/copy-button.js';
import { Shortcut } from '../shortcut/shortcut.js';
import { VisuallyHidden } from './visually-hidden.js';

function isHidden(element: Element): boolean {
  const style = htmlElement(element).style;
  return style.position === 'absolute' && style.width === '1px' && style.overflow === 'hidden';
}

describe('VisuallyHidden', () => {
  it('UIC-VISUALLY-HIDDEN-1.1 UIC-VISUALLY-HIDDEN-2.1 hides content visually and keeps it for assistive technology', () => {
    const { container } = render(
      <button type="button">
        <span aria-hidden="true">×</span>
        <VisuallyHidden>Remove Lemon tart</VisuallyHidden>
      </button>,
    );
    const hidden = htmlElement(container.querySelector('.ui-visually-hidden'));
    expect(hidden.tagName).toBe('DIV');
    expect(isHidden(hidden)).toBe(true);
    expect(hidden).toHaveTextContent('Remove Lemon tart');
    expect(screen.getByRole('button', { name: 'Remove Lemon tart' })).toBeInTheDocument();
    expect(hidden).not.toHaveAttribute('data-focus-within');
    expect(hidden).toHaveAttribute('data-reveal-placement', 'flow');
    expectHooksMatchSpec(container, 'VISUALLY-HIDDEN');
  });

  it('UIC-VISUALLY-HIDDEN-1.2 renders the element type the content needs', () => {
    const { container } = render(
      <p>
        12 kg <VisuallyHidden as="span">of apples</VisuallyHidden>
      </p>,
    );
    const hidden = htmlElement(container.querySelector('.ui-visually-hidden'));
    expect(hidden.tagName).toBe('SPAN');
    expect(isHidden(hidden)).toBe(true);
    expect(container.querySelector('p')).toHaveTextContent('12 kg of apples');
  });

  it('UIC-VISUALLY-HIDDEN-1.3 appends the caller class and forwards id, data and DOM props', async () => {
    const onFocus = vi.fn();
    const { container } = render(
      <VisuallyHidden
        isFocusable
        className="caller"
        id="hint"
        data-variant="caller"
        onFocus={onFocus}
      >
        <a href="#main">Skip</a>
      </VisuallyHidden>,
    );
    const hidden = screen.getByRole('link', { name: 'Skip' }).parentElement;
    expect(hidden).toHaveClass('ui-visually-hidden', 'caller');
    expect(hidden).toHaveAttribute('id', 'hint');
    expect(hidden).toHaveAttribute('data-variant', 'caller');
    await userEvent.tab();
    expect(onFocus).toHaveBeenCalled();
    expect(hidden).toHaveAttribute('data-focus-within', 'true');
    expectHooksMatchSpec(container, 'VISUALLY-HIDDEN', { callerAttributes: ['data-variant'] });
  });

  it('UIC-VISUALLY-HIDDEN-2.2 shows focusable content while it or a descendant has focus', async () => {
    const { container } = render(
      <>
        <VisuallyHidden isFocusable>
          <a href="#recipes">Skip to recipes</a>
        </VisuallyHidden>
        <button type="button">Next</button>
      </>,
    );
    const hidden = htmlElement(container.querySelector('.ui-visually-hidden'));
    expect(isHidden(hidden)).toBe(true);
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Skip to recipes' })).toHaveFocus();
    expect(isHidden(hidden)).toBe(false);
    expect(hidden).toHaveAttribute('data-focus-within', 'true');
    expectHooksMatchSpec(container, 'VISUALLY-HIDDEN');
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
    expect(isHidden(hidden)).toBe(true);
    expect(hidden).not.toHaveAttribute('data-focus-within');
  });

  it('UIC-VISUALLY-HIDDEN-2.2 keeps content hidden while focused unless it is focusable', () => {
    const { container } = render(
      <VisuallyHidden>
        <a href="#recipes">Skip to recipes</a>
      </VisuallyHidden>,
    );
    act(() => screen.getByRole('link').focus());
    const hidden = htmlElement(container.querySelector('.ui-visually-hidden'));
    expect(isHidden(hidden)).toBe(true);
    expect(hidden).not.toHaveAttribute('data-focus-within');
  });

  it('UIC-VISUALLY-HIDDEN-2.3 publishes overlay placement without leaking props and preserves focus events', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const { container } = render(
      <>
        <VisuallyHidden
          isFocusable
          revealPlacement="overlay"
          data-reveal-placement="flow"
          id="overlay-skip"
          className="caller"
          onFocus={onFocus}
          onBlur={onBlur}
        >
          <a href="#content">Skip to content</a>
        </VisuallyHidden>
        <button type="button">Next</button>
      </>,
    );
    const wrapper = screen.getByRole('link').parentElement;
    expect(wrapper).toHaveAttribute('data-reveal-placement', 'overlay');
    expect(wrapper).not.toHaveAttribute('revealPlacement');
    expect(wrapper).toHaveAttribute('id', 'overlay-skip');
    expect(wrapper).toHaveClass('caller');
    await userEvent.tab();
    expect(wrapper).toHaveAttribute('data-focus-within', 'true');
    expect(onFocus).toHaveBeenCalledOnce();
    await userEvent.tab();
    expect(wrapper).not.toHaveAttribute('data-focus-within');
    expect(onBlur).toHaveBeenCalledOnce();
    expectHooksMatchSpec(container, 'VISUALLY-HIDDEN');
  });

  it('UIC-VISUALLY-HIDDEN-1.4 renders the hidden text of library components with its hook', () => {
    render(
      <>
        <Badge variant="dot" tone="success" aria-label="Recipe published" />
        <Shortcut chord="Ctrl+Shift+K" platform="windows" />
        <CopyButton value="Lemon tart" />
      </>,
    );
    const hidden = [
      screen.getByText('Recipe published'),
      document.querySelector('.ui-shortcut__text'),
      document.querySelector('.ui-copy-button__status'),
    ];
    for (const element of hidden) {
      expect(element).toHaveClass('ui-visually-hidden');
      expect(isHidden(elementOf(element, 'Element'))).toBe(true);
    }
  });
});
