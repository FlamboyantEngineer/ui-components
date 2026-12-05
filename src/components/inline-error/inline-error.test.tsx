import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { HistoryGlyph, RefreshGlyph } from '../../core/glyphs.js';
import { UiProvider } from '../../core/provider.js';
import { requireDefined } from '../../utils/require-defined.js';
import { InlineError } from './inline-error.js';

describe('InlineError', () => {
  it('UIC-INLINE-ERROR-1.1 owns one atomic, assertive alert around rich content', () => {
    const { container, rerender } = render(
      <InlineError>
        <ul>
          <li>Choose a folder</li>
          <li>Enter a name</li>
        </ul>
      </InlineError>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveClass('ui-inline-error__message');
    expect(alert.tagName).toBe('DIV');
    expect(alert).toHaveAttribute('aria-live', 'assertive');
    expect(alert).toHaveAttribute('aria-atomic', 'true');
    expect(alert.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(alert.querySelectorAll('[aria-live], [role="status"]')).toHaveLength(0);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'INLINE-ERROR', { slots: ['icon', 'message'] });

    // The retry button sits beside the message, so its label and progress are never announced.
    rerender(<InlineError onRetry={() => new Promise(() => {})}>Unavailable</InlineError>);
    expect(screen.getByRole('alert')).not.toContainElement(
      screen.getByRole('button', { name: 'Retry' }),
    );
    expect(container.firstElementChild).not.toHaveAttribute('role');
  });

  it('UIC-INLINE-ERROR-1.2 draws a decorative error glyph before the message', () => {
    const { container } = render(<InlineError>Unavailable</InlineError>);
    const icon = container.querySelector('.ui-inline-error__icon');
    expect(icon).toHaveClass('ui-icon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('data-glyph', 'error');
    expect(icon?.nextElementSibling).toHaveClass('ui-inline-error__message');
  });

  it('UIC-INLINE-ERROR-1.3 draws a Retry link without an icon that never submits', async () => {
    const onRetry = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const { container, rerender } = render(
      <form onSubmit={onSubmit}>
        <InlineError onRetry={onRetry}>Unavailable</InlineError>
      </form>,
    );
    const retry = screen.getByRole('button', { name: 'Retry' });
    expect(retry).toHaveClass('ui-button', 'ui-inline-error__retry');
    expect(retry).toHaveAttribute('type', 'button');
    expect(retry).toHaveAttribute('data-variant', 'link');
    expect(retry).toHaveAttribute('data-size', 'xs');
    expect(retry).toHaveAttribute('data-underline', 'hover');
    expect(retry.querySelector('svg')).toBeNull();
    await userEvent.click(retry);
    retry.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onRetry).toHaveBeenCalledTimes(3);
    expect(onSubmit).not.toHaveBeenCalled();
    expectHooksMatchSpec(container, 'INLINE-ERROR', { slots: ['icon', 'message', 'retry'] });

    rerender(
      <UiProvider messages={{ retry: 'Réessayer' }}>
        <InlineError onRetry={onRetry}>Indisponible</InlineError>
        <InlineError onRetry={onRetry} retryLabel="Reload versions">
          Unavailable
        </InlineError>
      </UiProvider>,
    );
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload versions' })).toBeInTheDocument();

    rerender(
      <InlineError onRetry={onRetry} retryIcon={RefreshGlyph}>
        Unavailable
      </InlineError>,
    );
    expect(
      screen.getByRole('button', { name: 'Retry' }).querySelector('[data-glyph="refresh"]'),
    ).toBeInTheDocument();
  });

  it('UIC-INLINE-ERROR-1.4 refuses disabled recovery and stays pending while a retry runs', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <InlineError onRetry={onRetry} isRetryDisabled>
        Unavailable
      </InlineError>,
    );
    const retry = screen.getByRole('button', { name: 'Retry' });
    expect(retry).toBeDisabled();
    await userEvent.click(retry);
    expect(onRetry).not.toHaveBeenCalled();

    let settle!: () => void;
    const slow = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle = resolve;
        }),
    );
    rerender(<InlineError onRetry={slow}>Unavailable</InlineError>);
    expect(screen.getByRole('button')).toBe(retry);
    await userEvent.click(retry);
    expect(retry).toHaveAttribute('data-pending', 'true');
    await userEvent.click(retry);
    expect(slow).toHaveBeenCalledTimes(1);
    settle();
    await waitFor(() => expect(retry).not.toHaveAttribute('data-pending'));

    const onRetryError = vi.fn();
    const failure = new Error('still offline');
    rerender(
      <InlineError onRetry={() => Promise.reject(failure)} onRetryError={onRetryError}>
        Unavailable
      </InlineError>,
    );
    await userEvent.click(retry);
    await waitFor(() => expect(onRetryError).toHaveBeenCalledWith(failure));
  });

  it('UIC-INLINE-ERROR-1.5 hides natively and forwards id, class and data attributes', () => {
    const { container, rerender } = render(
      <InlineError id="error" className="caller" data-testid="probe">
        Unavailable
      </InlineError>,
    );
    const root = htmlElement(screen.getByRole('alert').parentElement);
    expect(root).toHaveClass('ui-inline-error', 'caller');
    expect(root).toHaveAttribute('id', 'error');
    expectHooksMatchSpec(container, 'INLINE-ERROR', { callerAttributes: [] });

    rerender(
      <InlineError id="error" className="caller" data-testid="probe" hidden>
        Unavailable
      </InlineError>,
    );
    expect(screen.getByRole('alert', { hidden: true }).parentElement).toBe(root);
    expect(root.hidden).toBe(true);
    expect(root).toHaveTextContent('Unavailable');
  });

  it('UIC-INLINE-ERROR-1.6 draws suggested actions as links after Retry, in order', async () => {
    const reload = vi.fn();
    const onError = vi.fn();
    const failure = new Error('gone');
    const { container } = render(
      <InlineError
        onRetry={() => {}}
        actions={[
          {
            id: 'reload',
            label: 'Reload the current version',
            icon: HistoryGlyph,
            onAction: reload,
          },
          { id: 'copy', label: 'Keep a copy', onAction: () => Promise.reject(failure), onError },
          { id: 'help', label: 'Get help', onAction: () => {}, isDisabled: true },
        ]}
      >
        A newer version was saved elsewhere.
      </InlineError>,
    );
    const links = screen.getAllByRole('button');
    expect(links.map((link) => link.textContent)).toEqual([
      'Retry',
      'Reload the current version',
      'Keep a copy',
      'Get help',
    ]);
    const first = requireDefined(links[1]);
    const second = requireDefined(links[2]);
    const third = requireDefined(links[3]);
    for (const link of [first, second, third]) {
      expect(link).toHaveClass('ui-button', 'ui-inline-error__action');
      expect(link).toHaveAttribute('data-variant', 'link');
    }
    expect(first.querySelector('[data-glyph="history"]')).toBeInTheDocument();
    expect(second.querySelector('svg')).toBeNull();
    await userEvent.click(first);
    expect(reload).toHaveBeenCalledTimes(1);
    await userEvent.click(second);
    await waitFor(() => expect(onError).toHaveBeenCalledWith(failure));
    expect(third).toBeDisabled();
    expectHooksMatchSpec(container, 'INLINE-ERROR', {
      slots: ['icon', 'message', 'retry', 'action'],
    });
  });

  it('UIC-INLINE-ERROR-2.1 draws each tone with its glyph and urgency on one element', () => {
    const { container, rerender } = render(<InlineError>Name is taken</InlineError>);
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveAttribute('data-tone', 'danger');
    for (const [tone, glyph, role, live] of [
      ['warning', 'warning', 'status', 'polite'],
      ['success', 'success', 'status', 'polite'],
      ['danger', 'error', 'alert', 'assertive'],
    ] as const) {
      rerender(<InlineError tone={tone}>Message</InlineError>);
      expect(container.firstElementChild).toBe(root);
      expect(root).toHaveAttribute('data-tone', tone);
      const message = root.querySelector('.ui-inline-error__message');
      expect(message).toHaveAttribute('role', role);
      expect(message).toHaveAttribute('aria-live', live);
      expect(message).toHaveAttribute('aria-atomic', 'true');
      expect(root.querySelector('.ui-inline-error__icon')).toHaveAttribute('data-glyph', glyph);
      expect(root).not.toHaveAttribute('data-pending');
      expectHooksMatchSpec(container, 'INLINE-ERROR', { slots: ['icon', 'message'] });
    }
  });

  it('UIC-INLINE-ERROR-2.2 shows a pending check as a polite status with a spinner', () => {
    const { container, rerender } = render(<InlineError isPending>Checking the name…</InlineError>);
    const message = screen.getByRole('status');
    expect(message).toHaveAttribute('aria-live', 'polite');
    const root = htmlElement(message.parentElement);
    expect(root).toHaveAttribute('data-pending', 'true');
    expect(root).not.toHaveAttribute('aria-busy');
    const spinner = root.querySelector('.ui-inline-error__spinner');
    expect(spinner).toHaveAttribute('aria-hidden', 'true');
    expect(spinner).toBe(root.firstElementChild);
    expect(root.querySelector('.ui-inline-error__icon')).toBeNull();
    expectHooksMatchSpec(container, 'INLINE-ERROR', { slots: ['spinner', 'message'] });

    rerender(<InlineError tone="success">The name is free</InlineError>);
    expect(screen.getByRole('status')).toBe(message);
    expect(root.querySelector('.ui-inline-error__spinner')).toBeNull();
    expect(root).not.toHaveAttribute('data-pending');
  });
});

describe('InlineError root ref', () => {
  it('UIC-INLINE-ERROR-1.5 forwards ref to its root', () => {
    const ref = { current: null as HTMLDivElement | null };
    const { container } = render(<InlineError ref={ref}>Unavailable</InlineError>);
    expect(ref.current).not.toBeNull();
    expect(ref.current).toBe(container.querySelector('.ui-inline-error'));
  });
});
