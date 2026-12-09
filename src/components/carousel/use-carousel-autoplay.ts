'use client';

import {
  type FocusEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { isNode } from '../../utils/is-element.js';
import { usePrefersReducedMotion } from '../../utils/prefers-reduced-motion.js';
import { useLatest } from '../../utils/use-latest.js';

interface CarouselAutoplayOptions {
  /** Whether the carousel rotates on its own at all. */
  isEnabled: boolean;
  /** The time each slide shows, in milliseconds. */
  interval: number;
  /** The shown slide; each new slide gets a whole interval. */
  index: number;
  /** Shows the next slide. */
  onAdvance: () => void;
}

export interface CarouselAutoplay {
  /** Advancing on its own now: enabled, not stopped, and neither hovered nor focused. */
  isRotating: boolean;
  /** The reader stopped rotation, or it started stopped because they prefer reduced motion. */
  isStopped: boolean;
  /** Stops or restarts rotation. */
  toggle: () => void;
  /** The button that stops and starts rotation, whose own focus does not pause it. */
  rotationRef: RefObject<HTMLButtonElement | HTMLAnchorElement | null>;
  /** Handlers for the carousel's root that pause rotation while it is hovered or focused. */
  pauseHandlers: {
    onPointerEnter: (event: PointerEvent) => void;
    onPointerLeave: () => void;
    onFocus: (event: FocusEvent) => void;
    onBlur: (event: FocusEvent) => void;
  };
}

const maximumTimerDelay = 2 ** 31 - 1;

/** Repeats the advance even if the host holds the index. Long waits use bounded timer chunks. */
function scheduleRotation(interval: number, advance: () => void): () => void {
  let started = performance.now();
  const schedule = (remaining: number) =>
    setTimeout(tick, Math.min(Math.ceil(remaining), maximumTimerDelay));
  function tick() {
    const now = performance.now();
    const remaining = interval - (now - started);
    if (remaining > 0) {
      timer = schedule(remaining);
      return;
    }
    started = now;
    // Give effect cleanup the next timer before a host callback can change or unmount the carousel.
    timer = schedule(interval);
    advance();
  }
  let timer = schedule(interval);
  return () => clearTimeout(timer);
}

/**
 * Advances a carousel every `interval` while it is enabled and not stopped, pausing while the
 * pointer rests on it or focus is inside it, except on its rotation button. A reader who prefers
 * reduced motion has rotation stopped, following the preference until they start or stop it.
 */
export function useCarouselAutoplay({
  isEnabled,
  interval,
  index,
  onAdvance,
}: CarouselAutoplayOptions): CarouselAutoplay {
  const prefersReducedMotion = usePrefersReducedMotion();
  // The reader's own choice from the rotation button, or null to follow their motion preference.
  const [choice, setChoice] = useState<boolean | null>(null);
  const isStopped = choice ?? prefersReducedMotion;
  const [isHovered, setHovered] = useState(false);
  const [isFocused, setFocused] = useState(false);
  const rotationRef = useRef<HTMLButtonElement | HTMLAnchorElement | null>(null);
  const advance = useLatest(onAdvance);
  const isRotating = isEnabled && !isStopped && !isHovered && !isFocused;
  useEffect(() => {
    if (!isRotating) return undefined;
    return scheduleRotation(interval, () => advance.current());
  }, [isRotating, interval, index, advance]);
  return {
    isRotating,
    isStopped,
    toggle: () => setChoice(!isStopped),
    rotationRef,
    pauseHandlers: {
      onPointerEnter: (event) => setHovered(event.pointerType === 'mouse'),
      onPointerLeave: () => setHovered(false),
      onFocus: (event) => setFocused(event.target !== rotationRef.current),
      onBlur: (event) => {
        const next = event.relatedTarget;
        if (!(isNode(next) && event.currentTarget.contains(next))) setFocused(false);
      },
    },
  };
}
