import { describe, expect, it } from 'vitest';
import { moveLiveView, readLiveExtent, readLiveRange } from './live-view.js';

describe('UIC-CHART-19.2 live view', () => {
  it('fills a young stream from its oldest sample, then follows the newest', () => {
    const following = { isFollowing: true, span: null } as const;
    expect(readLiveExtent([0, 3], 10)).toEqual([0, 10]);
    expect(readLiveRange(following, [0, 3], 10)).toEqual([0, 10]);
    expect(readLiveRange(following, [5, 25], 10)).toEqual([15, 25]);
    expect(readLiveRange({ isFollowing: true, span: 4 }, [5, 25], 10)).toEqual([21, 25]);
  });

  it('holds a range, sliding it at its width once the stream drops the samples under it', () => {
    const held = { isFollowing: false, span: 4, held: [2, 6] } as const;
    expect(readLiveRange(held, [0, 30], 10)).toEqual([2, 6]);
    expect(readLiveRange(held, [5, 30], 10)).toEqual([5, 9]);
  });

  it('holds a moved view, follows one that reaches the newest sample, and resets to the span', () => {
    const options = { extent: [0, 30], moving: [0, 30] } as const;
    expect(moveLiveView([12, 18], options)).toEqual({
      isFollowing: false,
      span: 6,
      held: [12, 18],
    });
    expect(moveLiveView([25, 30], options)).toEqual({ isFollowing: true, span: 5 });
    expect(moveLiveView([0, 30], options)).toEqual({ isFollowing: true, span: null });
  });
});
