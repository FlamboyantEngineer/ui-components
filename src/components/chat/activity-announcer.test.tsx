import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActivityAnnouncer } from './activity-announcer.js';

describe('ActivityAnnouncer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('UIC-CHAT-10.2 waits no longer than its interval after the device clock is set back', () => {
    vi.useFakeTimers({ now: new Date('2026-03-10T12:00:00Z') });
    const { rerender } = render(<ActivityAnnouncer message="One" />);
    expect(screen.getByRole('status')).toHaveTextContent('One');
    vi.setSystemTime(new Date('2026-03-10T11:00:00Z'));
    rerender(<ActivityAnnouncer message="Two" />);
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(screen.getByRole('status')).toHaveTextContent('One');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Two');
  });
});
