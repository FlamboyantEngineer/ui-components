// A promise a test settles from outside, so it can hold an async step open and finish it on cue.

/** A promise with its `resolve` and `reject`, called by the test when the step should end. */
export function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error | string) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** What {@link deferred} returns. */
export type Deferred<T = void> = ReturnType<typeof deferred<T>>;
