// What the browser tests leave on the page's window, from an init script or `page.evaluate`, to
// read back later in the page. Each is absent until the test that uses it sets it.

declare global {
  interface Window {
    /** Composer heights measured while the transcript composer test types. */
    measuredHeights?: number[];
    /** Times of the code editor's key handling, in milliseconds. */
    labKeyTimes?: number[];
    /** The color field's pending eye dropper samples, oldest first. */
    labSamples?: Array<(hex: string) => void>;
    /** Storage keys the dock panel wrote, in order. */
    writes?: string[];
    /** The pointer the dock panel's separator was last pressed with. */
    pressedPointer?: number;
    /** Set by markup that ran a script, which the markup components must never allow. */
    unsafe?: boolean;
    /** The streamed answer's first heading, kept to compare with a later one. */
    firstHeading?: Element | null;
  }
}

export {};
