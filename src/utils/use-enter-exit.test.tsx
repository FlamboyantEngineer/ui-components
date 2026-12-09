import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationStub } from '../../test/animations.js';
import { deferred } from '../../test/deferred.js';
import { useEnterExit } from './use-enter-exit.js';

function Notice({ isOpen, readsEnterLater }: { isOpen: boolean; readsEnterLater?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { isMounted, isEntering, isExiting } = useEnterExit(ref, isOpen, { readsEnterLater });
  if (!isMounted) return null;
  return (
    <div ref={ref} data-entering={isEntering || undefined} data-exiting={isExiting || undefined}>
      Saved
    </div>
  );
}

interface FakeAnimation {
  animation: Animation;
  finish: () => void;
  cancel: () => void;
}

function createAnimation({
  playState,
  endTime,
}: { playState?: AnimationPlayState; endTime?: number } = {}): FakeAnimation {
  const run = deferred();
  const animation = new AnimationStub({ finished: run.promise, playState });
  if (endTime !== undefined) {
    animation.effect = {
      getComputedTiming: () => ({ endTime }),
      getTiming: () => ({}),
      updateTiming() {},
    };
  }
  return {
    animation,
    finish: () => run.resolve(),
    cancel: () => run.reject(new DOMException('Cancelled', 'AbortError')),
  };
}

/** Gives every element the animations returned by `next`, as `Element.getAnimations` would. */
function stubAnimations(next: () => FakeAnimation[]) {
  const getAnimations = vi.fn(() => next().map(({ animation }) => animation));
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value: getAnimations,
  });
  return getAnimations;
}

afterEach(() => {
  delete (Element.prototype as Partial<Element>).getAnimations;
});

describe('useEnterExit', () => {
  it('UIC-ENTER-EXIT-1.1 mounts while open and unmounts at once without animations', () => {
    const { rerender } = render(<Notice isOpen={false} />);
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    rerender(<Notice isOpen />);
    const notice = screen.getByText('Saved');
    expect(notice).not.toHaveAttribute('data-entering');
    expect(notice).not.toHaveAttribute('data-exiting');
    rerender(<Notice isOpen={false} />);
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('UIC-ENTER-EXIT-1.2 stays entering until the enter animations finish', async () => {
    const animation = createAnimation();
    stubAnimations(() => [animation]);
    render(<Notice isOpen />);
    expect(screen.getByText('Saved')).toHaveAttribute('data-entering', 'true');
    await act(async () => animation.finish());
    expect(screen.getByText('Saved')).not.toHaveAttribute('data-entering');
  });

  it('UIC-ENTER-EXIT-1.3 stays mounted and exiting until the exit animations finish', async () => {
    let animations: FakeAnimation[] = [];
    stubAnimations(() => animations);
    const { rerender } = render(<Notice isOpen />);
    expect(screen.getByText('Saved')).not.toHaveAttribute('data-entering');

    const fade = createAnimation();
    const slide = createAnimation();
    animations = [fade, slide];
    rerender(<Notice isOpen={false} />);
    expect(screen.getByText('Saved')).toHaveAttribute('data-exiting', 'true');
    await act(async () => fade.finish());
    expect(screen.getByText('Saved')).toHaveAttribute('data-exiting', 'true');
    await act(async () => slide.finish());
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('UIC-ENTER-EXIT-1.3 waits for the remaining animation after another is cancelled', async () => {
    let animations: FakeAnimation[] = [];
    stubAnimations(() => animations);
    const { rerender } = render(<Notice isOpen />);
    const fade = createAnimation();
    const slide = createAnimation();
    animations = [fade, slide];
    rerender(<Notice isOpen={false} />);
    await act(async () => fade.cancel());
    expect(screen.getByText('Saved')).toHaveAttribute('data-exiting', 'true');
    await act(async () => slide.cancel());
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('UIC-ENTER-EXIT-1.3 completes a cancelled exit alongside paused and infinite animations', async () => {
    let animations: FakeAnimation[] = [];
    stubAnimations(() => animations);
    const { rerender } = render(<Notice isOpen />);
    const fade = createAnimation();
    animations = [
      fade,
      createAnimation({ playState: 'paused' }),
      createAnimation({ endTime: Infinity }),
    ];
    rerender(<Notice isOpen={false} />);
    expect(screen.getByText('Saved')).toHaveAttribute('data-exiting', 'true');
    await act(async () => fade.cancel());
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('UIC-ENTER-EXIT-1.4 keeps the element when it reopens during its exit', async () => {
    let animations: FakeAnimation[] = [];
    stubAnimations(() => animations);
    const { rerender } = render(<Notice isOpen />);
    const notice = screen.getByText('Saved');
    const fade = createAnimation();
    animations = [fade];
    rerender(<Notice isOpen={false} />);
    animations = [];
    rerender(<Notice isOpen />);
    expect(screen.getByText('Saved')).toBe(notice);
    expect(notice).not.toHaveAttribute('data-exiting');
    expect(notice).not.toHaveAttribute('data-entering');
    await act(async () => fade.finish());
    expect(screen.getByText('Saved')).toBe(notice);
  });

  it('UIC-ENTER-EXIT-1.2 reads the enter animations a frame later with readsEnterLater', async () => {
    vi.useFakeTimers();
    const fade = createAnimation();
    const getAnimations = stubAnimations(() => [fade]);
    render(<Notice isOpen readsEnterLater />);
    const notice = screen.getByText('Saved');
    expect(getAnimations).not.toHaveBeenCalled();
    expect(notice).toHaveAttribute('data-entering', 'true');
    act(() => {
      vi.advanceTimersToNextFrame();
    });
    expect(getAnimations).toHaveBeenCalledTimes(1);
    await act(async () => fade.finish());
    expect(notice).not.toHaveAttribute('data-entering');
    vi.useRealTimers();
  });
});
