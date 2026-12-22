/**
 * The share of a glide spent speeding up, and again slowing down; the rest is at full speed. Six
 * thirteenths: each ramp lasts twice the cruise of a 30% ramp, at the same peak speed.
 */
const rampShare = 6 / 13;
/** The shortest and longest glide, in milliseconds, and how much each pixel of travel adds. */
const shortestGlide = 292.5;
const longestGlide = 520;
const glideBase = 195;
const glidePerPixel = 0.2925;

/**
 * How far along a glide is at `progress` (0 to 1): it speeds up evenly through the first
 * `rampShare` of the time, travels at full speed, then slows down evenly to a stop, so the speed
 * draws a trapezoid and the position never overshoots.
 */
export function easeGlide(progress: number): number {
  const time = Math.min(1, Math.max(0, progress));
  const fullSpeed = 1 / (1 - rampShare);
  if (time < rampShare) return (fullSpeed * time * time) / (2 * rampShare);
  if (time <= 1 - rampShare) return fullSpeed * (rampShare / 2 + time - rampShare);
  const left = 1 - time;
  return 1 - (fullSpeed * left * left) / (2 * rampShare);
}

/** How long a glide over `distance` pixels lasts, in milliseconds. */
export function resolveGlideDuration(distance: number): number {
  return Math.min(
    longestGlide,
    Math.max(shortestGlide, glideBase + Math.abs(distance) * glidePerPixel),
  );
}

/** Input by which a reader scrolls the view themselves. */
const readerInputs = ['wheel', 'touchstart', 'pointerdown'] as const;

/** A glide of the viewport's scroll position towards a target that may move while it runs. */
export interface ScrollGlide {
  /** Whether a glide is running. */
  isRunning(): boolean;
  /** Stops the glide where it is. */
  cancel(): void;
  /** Moves the glide's start along with content that moved by `delta` pixels under the view. */
  shift(delta: number): void;
}

interface GlideSteps {
  /** Where the glide ends, read on every frame, or null when the target is gone. */
  target(): number | null;
  /** Writes a position the glide reached. Returns false when the glide must stop. */
  step(top: number): boolean;
  /** Runs once the glide reached its target. */
  done(): void;
  /** Runs when the reader's own input stopped the glide where it is. */
  interrupted(): void;
}

/**
 * Glides `viewport` from where it is to `steps.target()`, one write per animation frame. A reader
 * who asks for reduced motion, or a view with no animation frames, gets the end at once.
 */
export function startGlide(viewport: HTMLElement, steps: GlideSteps): ScrollGlide {
  const view = viewport.ownerDocument.defaultView;
  let from = viewport.scrollTop;
  const first = steps.target();
  let frame = 0;
  let running = true;
  const stop = () => {
    running = false;
    if (frame !== 0) view?.cancelAnimationFrame(frame);
    frame = 0;
    for (const type of readerInputs) viewport.removeEventListener(type, interrupt);
  };
  const interrupt = () => {
    stop();
    steps.interrupted();
  };
  if (
    first === null ||
    !view ||
    typeof view.requestAnimationFrame !== 'function' ||
    (typeof view.matchMedia === 'function' &&
      view.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    Math.abs(first - from) < 1
  ) {
    running = false;
    steps.done();
    return { isRunning: () => false, cancel: stop, shift() {} };
  }
  // A browser animates a wheel or a drag over several frames, and each write of the glide would
  // cut it short: the reader's own input stops the glide before it moves the view.
  for (const type of readerInputs) viewport.addEventListener(type, interrupt, { passive: true });
  const duration = resolveGlideDuration(first - from);
  let start: number | null = null;
  const tick = (now: number) => {
    frame = 0;
    if (!running) return;
    start ??= now;
    const target = steps.target();
    const progress = (now - start) / duration;
    if (target === null || progress >= 1) {
      stop();
      steps.done();
      return;
    }
    if (!steps.step(from + (target - from) * easeGlide(progress))) {
      stop();
      return;
    }
    frame = view.requestAnimationFrame(tick);
  };
  frame = view.requestAnimationFrame(tick);
  return {
    isRunning: () => running,
    cancel: stop,
    shift(delta) {
      from += delta;
    },
  };
}
