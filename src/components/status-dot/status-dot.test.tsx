import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { StatusDot as RootStatusDot } from '../../index.js';
import { StatusDot } from './status-dot.js';

describe('StatusDot', () => {
  it('UIC-STATUS-DOT-1.1 is an image named by its words, in its tone, with them as its tooltip', () => {
    const ref = createRef<HTMLSpanElement>();
    const { container } = render(
      <StatusDot description="Unsaved changes" tone="warning" id="dot" ref={ref} />,
    );
    const dot = screen.getByRole('img', { name: 'Unsaved changes' });
    expect(dot).toBe(ref.current);
    expect(dot).toHaveAttribute('id', 'dot');
    expect(dot).toHaveAttribute('data-tone', 'warning');
    expect(dot).toHaveAttribute('title', 'Unsaved changes');
    expect(RootStatusDot).toBe(StatusDot);
    expectHooksMatchSpec(container, 'STATUS-DOT');
  });

  it('UIC-STATUS-DOT-1.1 is hidden from assistive technology where its words are read elsewhere', () => {
    const { container } = render(<StatusDot description="Running" isDescribedElsewhere />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const dot = container.querySelector('.ui-status-dot');
    expect(dot).toHaveAttribute('aria-hidden', 'true');
    expect(dot).toHaveAttribute('data-tone', 'info');
    expect(dot).toHaveAttribute('title', 'Running');
  });
});
