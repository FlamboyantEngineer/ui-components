// A complete stand-in for the Web Animations objects jsdom lacks, so tests that hand a component
// running or finished animations keep the browser's contract instead of asserting a partial object.

interface AnimationInit {
  playState?: AnimationPlayState;
  /** Settles when the animation ends (a rejection cancels it); defaults to already finished. */
  finished?: Promise<unknown>;
}

/** A running animation (or one in `playState`) whose end the test controls. */
export class AnimationStub extends EventTarget implements Animation {
  currentTime: CSSNumberish | null = null;
  effect: AnimationEffect | null = null;
  readonly finished: Promise<Animation>;
  id = '';
  oncancel: Animation['oncancel'] = null;
  onfinish: Animation['onfinish'] = null;
  onremove: Animation['onremove'] = null;
  readonly overallProgress: number | null = null;
  readonly pending = false;
  readonly playState: AnimationPlayState;
  playbackRate = 1;
  readonly ready: Promise<Animation>;
  readonly replaceState: AnimationReplaceState = 'active';
  startTime: CSSNumberish | null = null;
  timeline: AnimationTimeline | null = null;

  constructor({ playState = 'running', finished }: AnimationInit = {}) {
    super();
    this.playState = playState;
    this.finished = (finished ?? Promise.resolve()).then(() => this);
    this.ready = Promise.resolve(this);
  }

  cancel(): void {}

  commitStyles(): void {}

  finish(): void {}

  pause(): void {}

  persist(): void {}

  play(): void {}

  reverse(): void {}

  updatePlaybackRate(_playbackRate: number): void {}
}
